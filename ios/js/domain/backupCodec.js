/**
 * Codec de Backup JSON schemaVersion = 2, 100% compatible e intercambiable con
 * BackupModels.kt y BackupManager.kt de ZeroShock Android.
 *
 * - Acepta backups v1 y v2 (campos opcionales con defaults seguros).
 * - Valida íntegramente todos los datos antes de devolver el plan de restauración atómica.
 * - Remapea colisiones de IDs de categorías.
 * - Conserva intactos `enabledPackages` y `customApps` para round-trip Android -> iOS -> Android.
 */

import { DEFAULT_CATEGORIES, ID_OTHER } from "./defaultCategories.js";
import { MAX_TRANSACTION_AMOUNT_CENTS } from "./money.js";
import { normalizeMerchant } from "./merchantNormalizer.js";
import {
  MIN_DAY_OF_MONTH,
  MAX_DAY_OF_MONTH,
  parseYearMonth,
  formatYearMonth
} from "./recurringScheduler.js";
import { normalizeAppearanceConfig } from "./appearance.js";
import { normalizeBalanceDisplayMode } from "./balanceMode.js";

export const BACKUP_SCHEMA_VERSION = 2;
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB

export const BackupErrorReason = Object.freeze({
  EMPTY_JSON: "EMPTY_JSON",
  TOO_LARGE: "TOO_LARGE",
  INVALID_JSON_FORMAT: "INVALID_JSON_FORMAT",
  UNSUPPORTED_SCHEMA_VERSION: "UNSUPPORTED_SCHEMA_VERSION",
  INVALID_TRANSACTION_TYPE: "INVALID_TRANSACTION_TYPE",
  INVALID_TRANSACTION_AMOUNT: "INVALID_TRANSACTION_AMOUNT",
  INVALID_TRANSACTION_TIMESTAMP: "INVALID_TRANSACTION_TIMESTAMP",
  EMPTY_TRANSACTION_MERCHANT: "EMPTY_TRANSACTION_MERCHANT",
  INVALID_RECURRING_EXPENSE: "INVALID_RECURRING_EXPENSE"
});

export class BackupError extends Error {
  constructor(reason, message, detail = null) {
    super(message);
    this.name = "BackupError";
    this.reason = reason;
    this.detail = detail;
  }
}

function byteLengthUtf8(str) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str).byteLength;
  }
  return str.length * 2;
}

/**
 * Serializa un estado de ZeroShock al formato exacto de BackupPayload v2 de Android.
 */
export function serializeBackupPayload({
  exportedAtMillis = Date.now(),
  categories = DEFAULT_CATEGORIES,
  transactions = [],
  merchantRules = [],
  enabledPackages = [],
  customApps = {},
  recurringExpenses = [],
  themeCustomization = null,
  balanceDisplayMode = null
}) {
  const sortedPackages = Array.isArray(enabledPackages)
    ? [...new Set(enabledPackages.filter((p) => typeof p === "string" && p.trim().length > 0))].sort()
    : [];

  const sortedCustomApps = {};
  if (customApps && typeof customApps === "object" && !Array.isArray(customApps)) {
    for (const key of Object.keys(customApps).sort()) {
      const val = customApps[key];
      if (typeof val === "string") {
        sortedCustomApps[key] = val;
      }
    }
  }

  const normalizedTheme = themeCustomization ? normalizeAppearanceConfig(themeCustomization) : null;
  const normalizedBalanceMode = balanceDisplayMode ? normalizeBalanceDisplayMode(balanceDisplayMode) : null;

  const payload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAtMillis,
    categories: categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      iconName: cat.iconName,
      colorHex: cat.colorHex,
      isDefault: Boolean(cat.isDefault)
    })),
    transactions: transactions.map((tx) => ({
      type: tx.type,
      amountCents: tx.amountCents,
      merchant: tx.merchant,
      categoryId: tx.categoryId,
      timestampMillis: tx.timestampMillis,
      note: tx.note ?? null,
      isAutomatic: Boolean(tx.isAutomatic),
      sourcePackage: tx.sourcePackage ?? null
    })),
    merchantRules: merchantRules.map((rule) => ({
      merchantPattern: rule.merchantPattern,
      categoryId: rule.categoryId,
      updatedAtMillis: rule.updatedAtMillis ?? 0
    })),
    enabledPackages: sortedPackages,
    customApps: sortedCustomApps,
    recurringExpenses: recurringExpenses.map((rec) => ({
      type: rec.type ?? "EXPENSE",
      amountCents: rec.amountCents,
      merchant: rec.merchant,
      categoryId: rec.categoryId,
      dayOfMonth: rec.dayOfMonth,
      note: rec.note ?? null,
      isActive: rec.isActive !== false,
      startYearMonth: rec.startYearMonth,
      lastAppliedYearMonth: rec.lastAppliedYearMonth ?? null,
      createdAtMillis: rec.createdAtMillis ?? 0
    })),
    themeCustomization: normalizedTheme
      ? {
          themeMode: normalizedTheme.themeMode,
          accentColor: normalizedTheme.accentColor,
          heroCardStyle: normalizedTheme.heroCardStyle,
          heroTextTone: normalizedTheme.heroTextTone,
          appTextTone: normalizedTheme.appTextTone,
          expenseBarColorStyle: normalizedTheme.expenseBarColorStyle,
          cardSurfaceStyle: normalizedTheme.cardSurfaceStyle
        }
      : null,
    balanceDisplayMode: normalizedBalanceMode
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Parsea y valida íntegramente un backup JSON (v1 o v2) devolviendo un plan de restauración listo
 * para aplicar atómicamente. No realiza ningún efecto secundario.
 */
export function parseAndValidateBackup(rawJson, existingCategories = [], { clockMillis = () => Date.now() } = {}) {
  if (typeof rawJson !== "string" || rawJson.trim().length === 0) {
    throw new BackupError(
      BackupErrorReason.EMPTY_JSON,
      "El archivo JSON de copia de seguridad está vacío"
    );
  }

  if (byteLengthUtf8(rawJson) > MAX_BACKUP_BYTES) {
    throw new BackupError(
      BackupErrorReason.TOO_LARGE,
      "El archivo de copia de seguridad supera el límite permitido de 10 MB"
    );
  }

  let payload;
  try {
    payload = JSON.parse(rawJson);
  } catch (err) {
    throw new BackupError(
      BackupErrorReason.INVALID_JSON_FORMAT,
      `El archivo JSON no tiene un formato válido: ${err.message}`,
      err.message
    );
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new BackupError(
      BackupErrorReason.INVALID_JSON_FORMAT,
      "La raíz del backup JSON debe ser un objeto"
    );
  }

  const schemaVersion = payload.schemaVersion ?? BACKUP_SCHEMA_VERSION;
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1 || schemaVersion > BACKUP_SCHEMA_VERSION) {
    throw new BackupError(
      BackupErrorReason.UNSUPPORTED_SCHEMA_VERSION,
      `Versión de copia de seguridad no soportada: ${payload.schemaVersion}`,
      String(payload.schemaVersion)
    );
  }

  const rawCategories = Array.isArray(payload.categories) ? payload.categories : [];
  const rawTransactions = Array.isArray(payload.transactions) ? payload.transactions : [];
  const rawMerchantRules = Array.isArray(payload.merchantRules) ? payload.merchantRules : [];
  const rawRecurring = Array.isArray(payload.recurringExpenses) ? payload.recurringExpenses : [];

  if (
    (payload.categories !== undefined && !Array.isArray(payload.categories)) ||
    (payload.transactions !== undefined && !Array.isArray(payload.transactions)) ||
    (payload.merchantRules !== undefined && !Array.isArray(payload.merchantRules)) ||
    (payload.recurringExpenses !== undefined && !Array.isArray(payload.recurringExpenses))
  ) {
    throw new BackupError(
      BackupErrorReason.INVALID_JSON_FORMAT,
      "Las colecciones del backup JSON deben ser listas válidas"
    );
  }

  // --- Remapeo de categorías (paridad exacta con BackupManager.kt) ---
  const defaultById = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
  const defaultByName = new Map(DEFAULT_CATEGORIES.map((c) => [c.name, c]));
  const existingById = new Map(existingCategories.map((c) => [c.id, c]));
  const existingByName = new Map(existingCategories.map((c) => [c.name.trim(), c]));

  const remappedCategoryIds = new Map();
  const categoriesToInsert = [];
  const scheduledInsertIds = new Set();
  const usedIds = new Set([...defaultById.keys(), ...existingCategories.map((c) => c.id)]);
  const createdByName = new Map();

  const nextFreeId = () => {
    let maxId = ID_OTHER;
    for (const id of usedIds) {
      if (id > maxId) maxId = id;
    }
    const assigned = maxId + 1;
    usedIds.add(assigned);
    return assigned;
  };

  const scheduleInsertIfMissing = (category) => {
    if (!existingById.has(category.id) && !scheduledInsertIds.has(category.id)) {
      scheduledInsertIds.add(category.id);
      categoriesToInsert.push(category);
    }
  };

  for (const cat of rawCategories) {
    if (!cat || typeof cat !== "object") continue;
    const catId = cat.id;
    const cleanName = typeof cat.name === "string" ? cat.name.trim() : "";
    if (!Number.isSafeInteger(catId) || catId <= 0 || cleanName.length === 0) continue;

    const existingSameName = existingByName.get(cleanName);
    if (existingSameName) {
      remappedCategoryIds.set(catId, existingSameName.id);
      continue;
    }

    const defaultMatch = defaultByName.get(cleanName);
    if (defaultMatch) {
      let targetCategory;
      if (!existingById.has(defaultMatch.id)) {
        targetCategory = { ...defaultMatch };
      } else {
        targetCategory = { ...defaultMatch, id: nextFreeId(), isDefault: false };
      }
      scheduleInsertIfMissing(targetCategory);
      createdByName.set(cleanName, targetCategory.id);
      remappedCategoryIds.set(catId, targetCategory.id);
      continue;
    }

    const alreadyCreatedId = createdByName.get(cleanName);
    if (alreadyCreatedId !== undefined) {
      remappedCategoryIds.set(catId, alreadyCreatedId);
      continue;
    }

    let assignedId;
    if (!usedIds.has(catId)) {
      assignedId = catId;
      usedIds.add(assignedId);
    } else {
      assignedId = nextFreeId();
    }

    const cleanIcon = typeof cat.iconName === "string" && cat.iconName.trim().length > 0
      ? cat.iconName.trim()
      : "category";
    const safeColorHex = Number.isSafeInteger(cat.colorHex) ? cat.colorHex : 0xFF607D8B;

    createdByName.set(cleanName, assignedId);
    remappedCategoryIds.set(catId, assignedId);
    scheduleInsertIfMissing({
      id: assignedId,
      name: cleanName,
      iconName: cleanIcon,
      colorHex: safeColorHex,
      isDefault: false
    });
  }

  const validTargetCategoryIds = new Set([
    ...defaultById.keys(),
    ...remappedCategoryIds.values()
  ]);

  const resolveTargetCategoryId = (rawCategoryId) => {
    const mapped = remappedCategoryIds.get(rawCategoryId);
    if (mapped !== undefined) return mapped;
    if (!validTargetCategoryIds.has(rawCategoryId)) return ID_OTHER;
    if (existingById.has(rawCategoryId)) return rawCategoryId;
    const defaultCat = defaultById.get(rawCategoryId);
    if (!defaultCat) return ID_OTHER;
    const existingSameName = existingByName.get(defaultCat.name);
    if (existingSameName) return existingSameName.id;
    const createdSameName = createdByName.get(defaultCat.name);
    if (createdSameName !== undefined) return createdSameName;
    scheduleInsertIfMissing({ ...defaultCat });
    createdByName.set(defaultCat.name, defaultCat.id);
    return defaultCat.id;
  };

  // --- Validación de transacciones ---
  const restoredTransactions = rawTransactions.map((rawTx, idx) => {
    if (!rawTx || typeof rawTx !== "object") {
      throw new BackupError(
        BackupErrorReason.INVALID_JSON_FORMAT,
        `Movimiento inválido en índice ${idx}`
      );
    }
    const rawType = typeof rawTx.type === "string" ? rawTx.type.trim().toUpperCase() : "";
    if (rawType !== "EXPENSE" && rawType !== "INCOME") {
      throw new BackupError(
        BackupErrorReason.INVALID_TRANSACTION_TYPE,
        `Tipo de movimiento no válido en índice ${idx}: ${rawTx.type}`,
        String(rawTx.type)
      );
    }
    if (
      typeof rawTx.amountCents !== "number" ||
      !Number.isSafeInteger(rawTx.amountCents) ||
      rawTx.amountCents < 1 ||
      rawTx.amountCents > MAX_TRANSACTION_AMOUNT_CENTS
    ) {
      throw new BackupError(
        BackupErrorReason.INVALID_TRANSACTION_AMOUNT,
        `Importe fuera de rango en movimiento #${idx}: ${rawTx.amountCents}`,
        String(rawTx.amountCents)
      );
    }
    const cleanMerchant = typeof rawTx.merchant === "string" ? rawTx.merchant.trim() : "";
    if (cleanMerchant.length === 0) {
      throw new BackupError(
        BackupErrorReason.EMPTY_TRANSACTION_MERCHANT,
        `Comercio vacío en movimiento #${idx}`
      );
    }
    if (typeof rawTx.timestampMillis !== "number" || !Number.isSafeInteger(rawTx.timestampMillis)) {
      throw new BackupError(
        BackupErrorReason.INVALID_TRANSACTION_TIMESTAMP,
        `Fecha inválida en movimiento #${idx}: ${rawTx.timestampMillis}`,
        String(rawTx.timestampMillis)
      );
    }

    const safeCategoryId = resolveTargetCategoryId(rawTx.categoryId);
    const cleanNote = typeof rawTx.note === "string" && rawTx.note.trim().length > 0
      ? rawTx.note.trim()
      : null;
    const cleanSourcePackage = typeof rawTx.sourcePackage === "string" && rawTx.sourcePackage.trim().length > 0
      ? rawTx.sourcePackage.trim()
      : null;

    return {
      type: rawType,
      amountCents: rawTx.amountCents,
      merchant: cleanMerchant,
      categoryId: safeCategoryId,
      timestampMillis: rawTx.timestampMillis,
      note: cleanNote,
      isAutomatic: Boolean(rawTx.isAutomatic),
      sourcePackage: cleanSourcePackage
    };
  });

  // --- Normalización y deduplicación de reglas aprendidas ---
  const dedupedRules = new Map();
  for (const rawRule of rawMerchantRules) {
    if (!rawRule || typeof rawRule !== "object") continue;
    const normalized = normalizeMerchant(rawRule.merchantPattern ?? "");
    if (normalized.length === 0) continue;
    const safeCategoryId = resolveTargetCategoryId(rawRule.categoryId);
    const updatedAtMillis = Number.isSafeInteger(rawRule.updatedAtMillis) ? rawRule.updatedAtMillis : 0;
    const existing = dedupedRules.get(normalized);
    if (!existing || updatedAtMillis >= existing.updatedAtMillis) {
      dedupedRules.set(normalized, {
        merchantPattern: normalized,
        categoryId: safeCategoryId,
        updatedAtMillis
      });
    }
  }
  const restoredRules = Array.from(dedupedRules.values());

  // --- Validación de gastos/ingresos recurrentes ---
  const restoredRecurring = rawRecurring.map((rawRec, idx) => {
    if (!rawRec || typeof rawRec !== "object") {
      throw new BackupError(
        BackupErrorReason.INVALID_RECURRING_EXPENSE,
        `Movimiento recurrente inválido en índice ${idx}`
      );
    }
    const rawType = typeof rawRec.type === "string"
      ? rawRec.type.trim().toUpperCase()
      : "EXPENSE";
    if (rawType !== "EXPENSE" && rawType !== "INCOME") {
      throw new BackupError(
        BackupErrorReason.INVALID_RECURRING_EXPENSE,
        `Tipo de movimiento recurrente no válido en índice ${idx}: ${rawRec.type}`,
        String(rawRec.type)
      );
    }
    if (
      typeof rawRec.amountCents !== "number" ||
      !Number.isSafeInteger(rawRec.amountCents) ||
      rawRec.amountCents < 1 ||
      rawRec.amountCents > MAX_TRANSACTION_AMOUNT_CENTS
    ) {
      throw new BackupError(
        BackupErrorReason.INVALID_RECURRING_EXPENSE,
        `Importe de movimiento recurrente fuera de rango en índice ${idx}: ${rawRec.amountCents}`,
        String(rawRec.amountCents)
      );
    }
    const cleanMerchant = typeof rawRec.merchant === "string" ? rawRec.merchant.trim() : "";
    if (cleanMerchant.length === 0) {
      throw new BackupError(
        BackupErrorReason.INVALID_RECURRING_EXPENSE,
        `Comercio vacío en movimiento recurrente #${idx}`
      );
    }
    if (
      typeof rawRec.dayOfMonth !== "number" ||
      !Number.isInteger(rawRec.dayOfMonth) ||
      rawRec.dayOfMonth < MIN_DAY_OF_MONTH ||
      rawRec.dayOfMonth > MAX_DAY_OF_MONTH
    ) {
      throw new BackupError(
        BackupErrorReason.INVALID_RECURRING_EXPENSE,
        `Día de cobro inválido en movimiento recurrente #${idx}: ${rawRec.dayOfMonth}`,
        String(rawRec.dayOfMonth)
      );
    }

    const parsedStart = parseYearMonth(rawRec.startYearMonth);
    if (!parsedStart) {
      throw new BackupError(
        BackupErrorReason.INVALID_RECURRING_EXPENSE,
        `startYearMonth inválido en movimiento recurrente #${idx}: ${rawRec.startYearMonth}`,
        String(rawRec.startYearMonth)
      );
    }

    let formattedLastApplied = null;
    if (rawRec.lastAppliedYearMonth !== null && rawRec.lastAppliedYearMonth !== undefined) {
      const parsedLast = parseYearMonth(rawRec.lastAppliedYearMonth);
      if (!parsedLast) {
        throw new BackupError(
          BackupErrorReason.INVALID_RECURRING_EXPENSE,
          `lastAppliedYearMonth inválido en movimiento recurrente #${idx}: ${rawRec.lastAppliedYearMonth}`,
          String(rawRec.lastAppliedYearMonth)
        );
      }
      formattedLastApplied = formatYearMonth(parsedLast);
    }

    const safeCategoryId = resolveTargetCategoryId(rawRec.categoryId);
    const cleanNote = typeof rawRec.note === "string" && rawRec.note.trim().length > 0
      ? rawRec.note.trim()
      : null;
    const createdAtMillis = Number.isSafeInteger(rawRec.createdAtMillis) && rawRec.createdAtMillis > 0
      ? rawRec.createdAtMillis
      : clockMillis();

    return {
      type: rawType,
      amountCents: rawRec.amountCents,
      merchant: cleanMerchant,
      categoryId: safeCategoryId,
      dayOfMonth: rawRec.dayOfMonth,
      note: cleanNote,
      isActive: rawRec.isActive !== false,
      startYearMonth: formatYearMonth(parsedStart),
      lastAppliedYearMonth: formattedLastApplied,
      createdAtMillis
    };
  });

  // --- Conservación de metadatos de Android (enabledPackages & customApps) ---
  const enabledPackages = Array.isArray(payload.enabledPackages)
    ? [...new Set(payload.enabledPackages.filter((p) => typeof p === "string" && p.trim().length > 0).map((p) => p.trim()))].sort()
    : [];

  const customApps = {};
  if (payload.customApps && typeof payload.customApps === "object" && !Array.isArray(payload.customApps)) {
    for (const [pkg, label] of Object.entries(payload.customApps)) {
      if (typeof pkg === "string" && pkg.trim().length > 0 && typeof label === "string") {
        customApps[pkg.trim()] = label.trim();
      }
    }
  }

  const themeCustomization = payload.themeCustomization && typeof payload.themeCustomization === "object"
    ? normalizeAppearanceConfig(payload.themeCustomization)
    : null;

  const balanceDisplayMode = typeof payload.balanceDisplayMode === "string" && payload.balanceDisplayMode.trim().length > 0
    ? normalizeBalanceDisplayMode(payload.balanceDisplayMode)
    : null;

  return {
    schemaVersion,
    exportedAtMillis: Number.isSafeInteger(payload.exportedAtMillis) ? payload.exportedAtMillis : 0,
    categoriesToInsert,
    transactions: restoredTransactions,
    merchantRules: restoredRules,
    recurringExpenses: restoredRecurring,
    enabledPackages,
    customApps,
    themeCustomization,
    balanceDisplayMode
  };
}
