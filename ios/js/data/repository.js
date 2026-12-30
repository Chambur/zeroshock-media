/**
 * Repositorio principal de ZeroShock iOS: coordina almacenamiento local, preferencias,
 * categorización, recategorización retroactiva, movimientos recurrentes, CSV y Backup JSON v2.
 */

import {
  DEFAULT_CATEGORIES,
  ID_OTHER,
  OTHER_CATEGORY
} from "../domain/defaultCategories.js";
import {
  MAX_TRANSACTION_AMOUNT_CENTS,
  assertSafeCents,
  calculateAnnualSummary,
  calculateCumulativeBalanceUpTo,
  calculateMonthlySummary,
  monthBoundsMillis,
  yearBoundsMillis
} from "../domain/money.js";
import { isLearnableMerchant, normalizeMerchant } from "../domain/merchantNormalizer.js";
import { categorizeMerchant } from "../domain/categorizer.js";
import {
  MIN_DAY_OF_MONTH,
  MAX_DAY_OF_MONTH,
  buildTransactionFromRecurring,
  computeDueOccurrences,
  formatYearMonth,
  initialOccurrenceOnCreate,
  lastAppliedOnReactivate,
  normalizeLocalDate
} from "../domain/recurringScheduler.js";
import { parseAndValidateBackup, serializeBackupPayload } from "../domain/backupCodec.js";
import { serializeCsv } from "../domain/csvCodec.js";

export const DEFAULT_DUPLICATE_WINDOW_MILLIS = 120_000;

export const CategoryErrorReason = Object.freeze({
  EMPTY_NAME: "EMPTY_NAME",
  INVALID_NAME: "INVALID_NAME",
  DUPLICATE_NAME: "DUPLICATE_NAME",
  PROTECTED_OTHER: "PROTECTED_OTHER"
});

export class CategoryError extends Error {
  constructor(reason, message, categoryName = null) {
    super(message);
    this.name = "CategoryError";
    this.reason = reason;
    this.categoryName = categoryName;
  }
}

function validateTransactionInput(tx) {
  if (!tx || typeof tx !== "object") {
    throw new TypeError("Transacción inválida");
  }
  if (tx.type !== "EXPENSE" && tx.type !== "INCOME") {
    throw new RangeError(`Tipo de movimiento no válido: ${tx.type}`);
  }
  assertSafeCents(tx.amountCents, "amountCents");
  if (tx.amountCents < 1 || tx.amountCents > MAX_TRANSACTION_AMOUNT_CENTS) {
    throw new RangeError(`El importe está fuera de rango (1..${MAX_TRANSACTION_AMOUNT_CENTS}): ${tx.amountCents}`);
  }
  const cleanMerchant = typeof tx.merchant === "string" ? tx.merchant.trim() : "";
  if (cleanMerchant.length === 0) {
    throw new Error("El comercio no puede estar vacío");
  }
  if (typeof tx.timestampMillis !== "number" || !Number.isSafeInteger(tx.timestampMillis)) {
    throw new RangeError(`timestampMillis inválido: ${tx.timestampMillis}`);
  }
  const cleanNote = typeof tx.note === "string" && tx.note.trim().length > 0 ? tx.note.trim() : null;
  const cleanSource = typeof tx.sourcePackage === "string" && tx.sourcePackage.trim().length > 0
    ? tx.sourcePackage.trim()
    : null;

  return {
    type: tx.type,
    amountCents: tx.amountCents,
    merchant: cleanMerchant,
    categoryId: tx.categoryId,
    timestampMillis: tx.timestampMillis,
    note: cleanNote,
    isAutomatic: Boolean(tx.isAutomatic),
    sourcePackage: cleanSource
  };
}

export class ZeroShockRepository {
  constructor(store, preferences, options = {}) {
    this.store = store;
    this.preferences = preferences;
    this.clockMillis = options.clockMillis ?? (() => Date.now());
    this.utc = Boolean(options.utc);
    this.todayProvider = options.todayProvider ?? (() => normalizeLocalDate(new Date(this.clockMillis()), { utc: this.utc }));
    this._recurringChain = Promise.resolve();
  }

  /**
   * Serializa operaciones sobre reglas recurrentes para garantizar idempotencia ante llamadas concurrentes.
   */
  _withRecurringLock(fn) {
    const next = this._recurringChain.then(fn, fn);
    this._recurringChain = next.catch(() => {});
    return next;
  }

  /**
   * Inicializa la base de datos: garantiza las categorías base 1..9 y materializa
   * de forma idempotente cualquier movimiento recurrente vencido.
   */
  async init(today = this.todayProvider()) {
    await this.store.open();
    await this.ensureDefaultCategories();
    const generatedRecurring = await this.processDueRecurringExpenses(today);
    return { generatedRecurring };
  }

  // --- Categorías ---

  async ensureDefaultCategories() {
    const existing = await this.store.getAllCategories();
    if (existing.length === 0) {
      await this.store.putCategories(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
    }
  }

  async ensureOtherCategoryExists() {
    const other = await this.store.getCategoryById(ID_OTHER);
    if (!other) {
      await this.store.putCategory({ ...OTHER_CATEGORY });
    }
  }

  async getAllCategories() {
    await this.ensureDefaultCategories();
    return this.store.getAllCategories();
  }

  async getCategoryById(id) {
    return this.store.getCategoryById(id);
  }

  async resolveValidCategoryId(categoryId) {
    await this.ensureDefaultCategories();
    if (Number.isSafeInteger(categoryId)) {
      const found = await this.store.getCategoryById(categoryId);
      if (found) return found.id;
    }
    await this.ensureOtherCategoryExists();
    return ID_OTHER;
  }

  async createCustomCategory({ name, iconName = "category", colorHex = 0xFF607D8B }) {
    const cleanName = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
    if (cleanName.length === 0) {
      throw new CategoryError(
        CategoryErrorReason.EMPTY_NAME,
        "Introduce un nombre para la categoría"
      );
    }
    const normalizedCandidate = normalizeMerchant(cleanName);
    if (normalizedCandidate.length === 0) {
      throw new CategoryError(
        CategoryErrorReason.INVALID_NAME,
        "Introduce un nombre válido para la categoría"
      );
    }
    const cleanIcon = typeof iconName === "string" && iconName.trim().length > 0
      ? iconName.trim()
      : "category";
    const safeColor = Number.isSafeInteger(colorHex) ? colorHex : 0xFF607D8B;

    await this.ensureDefaultCategories();
    const existing = await this.store.getAllCategories();
    const duplicate = existing.some((c) => normalizeMerchant(c.name) === normalizedCandidate);
    if (duplicate) {
      throw new CategoryError(
        CategoryErrorReason.DUPLICATE_NAME,
        `Ya existe una categoría llamada «${cleanName}»`,
        cleanName
      );
    }

    return this.store.insertCategoryAutoId({
      name: cleanName,
      iconName: cleanIcon,
      colorHex: safeColor,
      isDefault: false
    });
  }

  async deleteCategory(categoryId) {
    if (categoryId === ID_OTHER) {
      throw new CategoryError(
        CategoryErrorReason.PROTECTED_OTHER,
        "La categoría «Otros» está protegida y no puede eliminarse"
      );
    }
    return this._withRecurringLock(async () => {
      await this.store.deleteCategoryAtomic(categoryId, ID_OTHER, { ...OTHER_CATEGORY });
    });
  }

  // --- Transacciones ---

  async getAllTransactions() {
    return this.store.getAllTransactions();
  }

  async getTransactionById(id) {
    return this.store.getTransactionById(id);
  }

  async getTransactionsForMonth(year, month) {
    const { startMillis, endExclusiveMillis } = monthBoundsMillis(year, month, { utc: this.utc });
    return this.store.getTransactionsByDateRange(startMillis, endExclusiveMillis);
  }

  async getTransactionsForYear(year) {
    const { startMillis, endExclusiveMillis } = yearBoundsMillis(year, { utc: this.utc });
    return this.store.getTransactionsByDateRange(startMillis, endExclusiveMillis);
  }

  async getMonthlySummary(year, month) {
    const txs = await this.getTransactionsForMonth(year, month);
    return calculateMonthlySummary(txs);
  }

  async getAnnualSummary(year) {
    const txs = await this.getTransactionsForYear(year);
    return calculateAnnualSummary(year, txs, { utc: this.utc });
  }

  async getCumulativeBalanceForMonth(year, month) {
    const { endExclusiveMillis } = monthBoundsMillis(year, month, { utc: this.utc });
    const all = await this.store.getAllTransactions();
    return calculateCumulativeBalanceUpTo(all, endExclusiveMillis);
  }

  async getCumulativeBalanceForYear(year) {
    const { endExclusiveMillis } = yearBoundsMillis(year, { utc: this.utc });
    const all = await this.store.getAllTransactions();
    return calculateCumulativeBalanceUpTo(all, endExclusiveMillis);
  }

  async addTransaction(txInput) {
    const validated = validateTransactionInput(txInput);
    const safeCategoryId = await this.resolveValidCategoryId(validated.categoryId);
    const id = await this.store.insertTransaction({
      ...validated,
      categoryId: safeCategoryId
    });
    return { ...validated, id, categoryId: safeCategoryId };
  }

  async updateTransaction(txInput) {
    if (!Number.isSafeInteger(txInput?.id)) {
      throw new RangeError("Se requiere un id válido para actualizar el movimiento");
    }
    const validated = validateTransactionInput(txInput);
    const safeCategoryId = await this.resolveValidCategoryId(validated.categoryId);
    const updated = { ...validated, id: txInput.id, categoryId: safeCategoryId };
    await this.store.updateTransaction(updated);
    return updated;
  }

  async deleteTransaction(id) {
    await this.store.deleteTransactionById(id);
  }

  /**
   * Comprueba si ya existe un movimiento con el mismo importe y tipo dentro de la ventana temporal
   * (por defecto 120 segundos) para proteger `autosave=1` de Atajos de Apple Pay frente a dobles disparos.
   */
  async isRecentDuplicate(
    amountCents,
    type,
    timestampMillis = this.clockMillis(),
    windowMillis = DEFAULT_DUPLICATE_WINDOW_MILLIS
  ) {
    assertSafeCents(amountCents, "amountCents");
    assertSafeCents(timestampMillis, "timestampMillis");
    if (!Number.isSafeInteger(windowMillis) || windowMillis < 0) {
      throw new RangeError(`windowMillis inválido: ${windowMillis}`);
    }
    const fromMillis = timestampMillis - windowMillis;
    const toExclusiveMillis = timestampMillis + windowMillis + 1;
    const nearby = await this.store.getTransactionsByDateRange(fromMillis, toExclusiveMillis);
    return nearby.some(
      (tx) => tx.amountCents === amountCents && tx.type === type
    );
  }

  // --- Reglas aprendidas y categorización ---

  async getAllMerchantRules() {
    return this.store.getAllMerchantRules();
  }

  async findMerchantRule(merchantPattern) {
    const normalized = normalizeMerchant(merchantPattern);
    if (normalized.length === 0) return null;
    return this.store.findMerchantRuleByPattern(normalized);
  }

  async saveMerchantRule(merchantPattern, categoryId, updatedAtMillis = this.clockMillis()) {
    const normalized = normalizeMerchant(merchantPattern);
    if (normalized.length === 0) {
      throw new Error("El patrón de comercio no puede estar vacío");
    }
    const safeCategoryId = await this.resolveValidCategoryId(categoryId);
    return this.store.upsertMerchantRule({
      merchantPattern: normalized,
      categoryId: safeCategoryId,
      updatedAtMillis
    });
  }

  /**
   * Guarda la regla aprendida y recategoriza retroactivamente todos los movimientos previos
   * del mismo `type` y comercio normalizado, devolviendo el número de movimientos actualizados.
   * Ignora comercios no aprendibles (como "Comercio desconocido") devolviendo 0.
   */
  async saveMerchantRuleAndRecategorizeExisting({
    merchantPattern,
    categoryId,
    type,
    updatedAtMillis = this.clockMillis(),
    excludeTransactionId = null
  }) {
    if (!isLearnableMerchant(merchantPattern)) {
      return 0;
    }
    const normalized = normalizeMerchant(merchantPattern);
    const safeCategoryId = await this.resolveValidCategoryId(categoryId);

    await this.store.upsertMerchantRule({
      merchantPattern: normalized,
      categoryId: safeCategoryId,
      updatedAtMillis
    });

    const allTransactions = await this.store.getAllTransactions();
    let updatedCount = 0;
    for (const tx of allTransactions) {
      if (excludeTransactionId !== null && tx.id === excludeTransactionId) continue;
      if (tx.type !== type) continue;
      if (tx.categoryId === safeCategoryId) continue;
      if (normalizeMerchant(tx.merchant) === normalized) {
        await this.store.updateTransaction({ ...tx, categoryId: safeCategoryId });
        updatedCount++;
      }
    }
    return updatedCount;
  }

  async deleteMerchantRule(id) {
    await this.store.deleteMerchantRuleById(id);
  }

  async categorize(merchant, type = "EXPENSE") {
    const rules = await this.store.getAllMerchantRules();
    const candidateId = categorizeMerchant(merchant, rules, type);
    return this.resolveValidCategoryId(candidateId);
  }

  // --- Movimientos recurrentes mensuales (gastos e ingresos) ---

  async getAllRecurringExpenses() {
    return this.store.getAllRecurringExpenses();
  }

  async createRecurringExpense({
    type = "EXPENSE",
    amountCents,
    merchant,
    categoryId,
    dayOfMonth,
    note = null,
    today = this.todayProvider(),
    createdAtMillis = this.clockMillis()
  }) {
    if (type !== "EXPENSE" && type !== "INCOME") {
      throw new RangeError(`Tipo de movimiento recurrente no válido: ${type}`);
    }
    assertSafeCents(amountCents, "amountCents");
    if (amountCents < 1 || amountCents > MAX_TRANSACTION_AMOUNT_CENTS) {
      throw new RangeError(`Importe fuera de rango: ${amountCents}`);
    }
    const cleanMerchant = typeof merchant === "string" ? merchant.trim() : "";
    if (cleanMerchant.length === 0) {
      throw new Error("El comercio del movimiento recurrente no puede estar vacío");
    }
    if (!Number.isInteger(dayOfMonth) || dayOfMonth < MIN_DAY_OF_MONTH || dayOfMonth > MAX_DAY_OF_MONTH) {
      throw new RangeError(`El día de cobro debe estar entre 1 y 31: ${dayOfMonth}`);
    }

    const cleanNote = typeof note === "string" && note.trim().length > 0 ? note.trim() : null;
    const todayLocal = normalizeLocalDate(today, { utc: this.utc });
    const startYearMonth = formatYearMonth(todayLocal.year, todayLocal.month);
    const initialOccurrence = initialOccurrenceOnCreate(dayOfMonth, todayLocal, { utc: this.utc });
    const initialLastApplied = initialOccurrence ? initialOccurrence.yearMonth : null;

    return this._withRecurringLock(async () => {
      const safeCategoryId = await this.resolveValidCategoryId(categoryId);
      const entity = {
        type,
        amountCents,
        merchant: cleanMerchant,
        categoryId: safeCategoryId,
        dayOfMonth,
        note: cleanNote,
        isActive: true,
        startYearMonth,
        lastAppliedYearMonth: initialLastApplied,
        createdAtMillis
      };
      const id = await this.store.insertRecurringExpense(entity);
      const created = { ...entity, id };

      if (initialOccurrence) {
        await this.store.insertTransaction(
          buildTransactionFromRecurring(created, initialOccurrence, safeCategoryId)
        );
      }
      return created;
    });
  }

  async processDueRecurringExpenses(today = this.todayProvider()) {
    const todayLocal = normalizeLocalDate(today, { utc: this.utc });
    return this._withRecurringLock(async () => {
      const allRules = await this.store.getAllRecurringExpenses();
      const activeRules = allRules.filter((r) => r.isActive);
      let generatedCount = 0;

      for (const rule of activeRules) {
        const dueOccurrences = computeDueOccurrences(rule, todayLocal, undefined, { utc: this.utc });
        if (dueOccurrences.length === 0) continue;

        const safeCategoryId = await this.resolveValidCategoryId(rule.categoryId);
        for (const occ of dueOccurrences) {
          await this.store.insertTransaction(
            buildTransactionFromRecurring(rule, occ, safeCategoryId)
          );
          generatedCount++;
        }

        const latestApplied = dueOccurrences[dueOccurrences.length - 1].yearMonth;
        await this.store.updateRecurringExpense({
          ...rule,
          lastAppliedYearMonth: latestApplied
        });
      }
      return generatedCount;
    });
  }

  async setRecurringExpenseActive(id, isActive, today = this.todayProvider()) {
    const todayLocal = normalizeLocalDate(today, { utc: this.utc });
    return this._withRecurringLock(async () => {
      const existing = await this.store.getRecurringExpenseById(id);
      if (!existing || existing.isActive === Boolean(isActive)) return existing;

      const nextLastApplied = isActive
        ? lastAppliedOnReactivate(existing.lastAppliedYearMonth, existing.dayOfMonth, todayLocal, { utc: this.utc })
        : existing.lastAppliedYearMonth;

      const updated = {
        ...existing,
        isActive: Boolean(isActive),
        lastAppliedYearMonth: nextLastApplied
      };
      await this.store.updateRecurringExpense(updated);
      return updated;
    });
  }

  async deleteRecurringExpense(id) {
    return this._withRecurringLock(async () => {
      await this.store.deleteRecurringExpenseById(id);
    });
  }

  // --- Backup JSON v2 & CSV ---

  async exportJsonBackup() {
    await this.ensureDefaultCategories();
    const [categories, transactions, merchantRules, recurringExpenses] = await Promise.all([
      this.store.getAllCategories(),
      this.store.getAllTransactions(),
      this.store.getAllMerchantRules(),
      this.store.getAllRecurringExpenses()
    ]);

    const androidMeta = this.preferences.getAndroidNotificationMeta();
    const appearance = this.preferences.getAppearance();
    const balanceDisplayMode = this.preferences.getBalanceDisplayMode();

    return serializeBackupPayload({
      exportedAtMillis: this.clockMillis(),
      categories: categories.length > 0 ? categories : DEFAULT_CATEGORIES,
      transactions,
      merchantRules,
      enabledPackages: androidMeta.enabledPackages,
      customApps: androidMeta.customApps,
      recurringExpenses,
      themeCustomization: appearance,
      balanceDisplayMode
    });
  }

  /**
   * Importa atómicamente un Backup JSON (v1 o v2 compatible con Android).
   * Si cualquier validación falla, lanza BackupError sin modificar ningún dato previo.
   */
  async importJsonBackup(rawText) {
    return this._withRecurringLock(async () => {
      await this.ensureDefaultCategories();
      const existingCategories = await this.store.getAllCategories();

      // Validación completa ANTES de mutar la BD o las preferencias
      const plan = parseAndValidateBackup(rawText, existingCategories, {
        clockMillis: this.clockMillis
      });

      await this.store.replaceAllDataAtomic({
        defaultCategories: DEFAULT_CATEGORIES,
        otherCategory: OTHER_CATEGORY,
        categoriesToInsert: plan.categoriesToInsert,
        transactions: plan.transactions,
        merchantRules: plan.merchantRules,
        recurringExpenses: plan.recurringExpenses,
        fallbackCategoryId: ID_OTHER
      });

      this.preferences.setAndroidNotificationMeta({
        enabledPackages: plan.enabledPackages,
        customApps: plan.customApps
      });

      if (plan.themeCustomization) {
        this.preferences.setAppearance(plan.themeCustomization);
      }
      if (plan.balanceDisplayMode) {
        this.preferences.setBalanceDisplayMode(plan.balanceDisplayMode);
      }

      return {
        transactionsImported: plan.transactions.length,
        rulesImported: plan.merchantRules.length,
        enabledAppsCount: plan.enabledPackages.length,
        recurringExpensesImported: plan.recurringExpenses.length
      };
    });
  }

  exportCsv(transactions, categories, options = {}) {
    const categoryNameById = new Map();
    const sourceCats = Array.isArray(categories) && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
    for (const cat of sourceCats) {
      categoryNameById.set(cat.id, cat.name);
    }
    return serializeCsv(transactions, categoryNameById, {
      utc: this.utc,
      ...options
    });
  }
}
