/**
 * Capa de persistencia local de ZeroShock iOS:
 * - IndexedDbStore sobre IndexedDB "zeroshock_db" (100% local y offline).
 * - MemoryStore con exactamente la misma interfaz asíncrona para tests unitarios en Node sin navegador.
 */

export const DB_NAME = "zeroshock_db";
export const DB_VERSION = 1;

export const STORES = Object.freeze({
  CATEGORIES: "categories",
  TRANSACTIONS: "transactions",
  MERCHANT_RULES: "merchant_rules",
  RECURRING_EXPENSES: "recurring_expenses",
  META: "meta"
});

function cloneData(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof structuredClone === "function") {
    return structuredClone(obj);
  }
  return JSON.parse(JSON.stringify(obj));
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request error"));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction error"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

/**
 * Implementación sobre IndexedDB del navegador (iOS Safari / PWA).
 */
export class IndexedDbStore {
  constructor(dbName = DB_NAME) {
    this.dbName = dbName;
    this._db = null;
    this._openPromise = null;
  }

  async open() {
    if (this._db) return this._db;
    if (this._openPromise) return this._openPromise;

    this._openPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("IndexedDB no está disponible en este entorno"));
        return;
      }
      const req = indexedDB.open(this.dbName, DB_VERSION);

      req.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains(STORES.CATEGORIES)) {
          db.createObjectStore(STORES.CATEGORIES, { keyPath: "id" });
        }

        if (!db.objectStoreNames.contains(STORES.TRANSACTIONS)) {
          const txStore = db.createObjectStore(STORES.TRANSACTIONS, {
            keyPath: "id",
            autoIncrement: true
          });
          txStore.createIndex("by_timestamp", "timestampMillis", { unique: false });
          txStore.createIndex("by_categoryId", "categoryId", { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.MERCHANT_RULES)) {
          const ruleStore = db.createObjectStore(STORES.MERCHANT_RULES, {
            keyPath: "id",
            autoIncrement: true
          });
          ruleStore.createIndex("by_pattern", "merchantPattern", { unique: true });
        }

        if (!db.objectStoreNames.contains(STORES.RECURRING_EXPENSES)) {
          db.createObjectStore(STORES.RECURRING_EXPENSES, {
            keyPath: "id",
            autoIncrement: true
          });
        }

        if (!db.objectStoreNames.contains(STORES.META)) {
          db.createObjectStore(STORES.META, { keyPath: "key" });
        }
      };

      req.onsuccess = () => {
        this._db = req.result;
        this._db.onversionchange = () => {
          this._db?.close();
          this._db = null;
          this._openPromise = null;
        };
        resolve(this._db);
      };

      req.onerror = () => {
        this._openPromise = null;
        reject(req.error ?? new Error("No se pudo abrir IndexedDB"));
      };
    });

    return this._openPromise;
  }

  close() {
    if (this._db) {
      this._db.close();
      this._db = null;
      this._openPromise = null;
    }
  }

  // --- Meta ---

  async getMeta(key) {
    const db = await this.open();
    const tx = db.transaction(STORES.META, "readonly");
    const rec = await requestToPromise(tx.objectStore(STORES.META).get(key));
    return rec ? rec.value : null;
  }

  async setMeta(key, value) {
    const db = await this.open();
    const tx = db.transaction(STORES.META, "readwrite");
    tx.objectStore(STORES.META).put({ key, value });
    await transactionDone(tx);
  }

  // --- Categories ---

  async getAllCategories() {
    const db = await this.open();
    const tx = db.transaction(STORES.CATEGORIES, "readonly");
    const list = await requestToPromise(tx.objectStore(STORES.CATEGORIES).getAll());
    return list.sort((a, b) => a.id - b.id);
  }

  async getCategoryById(id) {
    const db = await this.open();
    const tx = db.transaction(STORES.CATEGORIES, "readonly");
    const cat = await requestToPromise(tx.objectStore(STORES.CATEGORIES).get(id));
    return cat ?? null;
  }

  async putCategory(category) {
    const db = await this.open();
    const tx = db.transaction(STORES.CATEGORIES, "readwrite");
    tx.objectStore(STORES.CATEGORIES).put(cloneData(category));
    await transactionDone(tx);
    return category.id;
  }

  async putCategories(categories) {
    if (!categories.length) return;
    const db = await this.open();
    const tx = db.transaction(STORES.CATEGORIES, "readwrite");
    const store = tx.objectStore(STORES.CATEGORIES);
    for (const cat of categories) {
      store.put(cloneData(cat));
    }
    await transactionDone(tx);
  }

  async insertCategoryAutoId(categoryWithoutId) {
    const db = await this.open();
    const tx = db.transaction(STORES.CATEGORIES, "readwrite");
    const store = tx.objectStore(STORES.CATEGORIES);
    const existing = await requestToPromise(store.getAll());
    let maxId = 9;
    for (const cat of existing) {
      if (cat.id > maxId) maxId = cat.id;
    }
    const newCat = { ...cloneData(categoryWithoutId), id: maxId + 1 };
    store.put(newCat);
    await transactionDone(tx);
    return newCat;
  }

  async deleteCategoryAtomic(categoryId, targetCategoryId, fallbackOtherCategory) {
    const db = await this.open();
    const storeNames = [
      STORES.CATEGORIES,
      STORES.TRANSACTIONS,
      STORES.MERCHANT_RULES,
      STORES.RECURRING_EXPENSES
    ];
    const tx = db.transaction(storeNames, "readwrite");
    const catStore = tx.objectStore(STORES.CATEGORIES);
    const txStore = tx.objectStore(STORES.TRANSACTIONS);
    const ruleStore = tx.objectStore(STORES.MERCHANT_RULES);
    const recStore = tx.objectStore(STORES.RECURRING_EXPENSES);

    const otherExists = await requestToPromise(catStore.get(targetCategoryId));
    if (!otherExists && fallbackOtherCategory) {
      catStore.put(cloneData(fallbackOtherCategory));
    }

    const allTx = await requestToPromise(txStore.getAll());
    for (const item of allTx) {
      if (item.categoryId === categoryId) {
        txStore.put({ ...item, categoryId: targetCategoryId });
      }
    }

    const allRules = await requestToPromise(ruleStore.getAll());
    for (const rule of allRules) {
      if (rule.categoryId === categoryId) {
        ruleStore.put({ ...rule, categoryId: targetCategoryId });
      }
    }

    const allRec = await requestToPromise(recStore.getAll());
    for (const rec of allRec) {
      if (rec.categoryId === categoryId) {
        recStore.put({ ...rec, categoryId: targetCategoryId });
      }
    }

    catStore.delete(categoryId);
    await transactionDone(tx);
  }

  // --- Transactions ---

  async getAllTransactions() {
    const db = await this.open();
    const tx = db.transaction(STORES.TRANSACTIONS, "readonly");
    const list = await requestToPromise(tx.objectStore(STORES.TRANSACTIONS).getAll());
    return list.sort((a, b) => (b.timestampMillis - a.timestampMillis) || (b.id - a.id));
  }

  async getTransactionById(id) {
    const db = await this.open();
    const tx = db.transaction(STORES.TRANSACTIONS, "readonly");
    const item = await requestToPromise(tx.objectStore(STORES.TRANSACTIONS).get(id));
    return item ?? null;
  }

  async getTransactionsByDateRange(startMillis, endExclusiveMillis) {
    const db = await this.open();
    const tx = db.transaction(STORES.TRANSACTIONS, "readonly");
    const index = tx.objectStore(STORES.TRANSACTIONS).index("by_timestamp");
    const range = IDBKeyRange.bound(startMillis, endExclusiveMillis, false, true);
    const list = await requestToPromise(index.getAll(range));
    return list.sort((a, b) => (b.timestampMillis - a.timestampMillis) || (b.id - a.id));
  }

  async insertTransaction(transaction) {
    const db = await this.open();
    const tx = db.transaction(STORES.TRANSACTIONS, "readwrite");
    const data = cloneData(transaction);
    delete data.id;
    const id = await requestToPromise(tx.objectStore(STORES.TRANSACTIONS).add(data));
    await transactionDone(tx);
    return id;
  }

  async updateTransaction(transaction) {
    const db = await this.open();
    const tx = db.transaction(STORES.TRANSACTIONS, "readwrite");
    tx.objectStore(STORES.TRANSACTIONS).put(cloneData(transaction));
    await transactionDone(tx);
  }

  async deleteTransactionById(id) {
    const db = await this.open();
    const tx = db.transaction(STORES.TRANSACTIONS, "readwrite");
    tx.objectStore(STORES.TRANSACTIONS).delete(id);
    await transactionDone(tx);
  }

  // --- Merchant Rules ---

  async getAllMerchantRules() {
    const db = await this.open();
    const tx = db.transaction(STORES.MERCHANT_RULES, "readonly");
    const list = await requestToPromise(tx.objectStore(STORES.MERCHANT_RULES).getAll());
    return list.sort((a, b) => (b.updatedAtMillis ?? 0) - (a.updatedAtMillis ?? 0));
  }

  async findMerchantRuleByPattern(normalizedPattern) {
    const db = await this.open();
    const tx = db.transaction(STORES.MERCHANT_RULES, "readonly");
    const index = tx.objectStore(STORES.MERCHANT_RULES).index("by_pattern");
    const item = await requestToPromise(index.get(normalizedPattern));
    return item ?? null;
  }

  async upsertMerchantRule(rule) {
    const db = await this.open();
    const tx = db.transaction(STORES.MERCHANT_RULES, "readwrite");
    const store = tx.objectStore(STORES.MERCHANT_RULES);
    const index = store.index("by_pattern");
    const existing = await requestToPromise(index.get(rule.merchantPattern));
    let id;
    if (existing) {
      const updated = { ...cloneData(rule), id: existing.id };
      id = await requestToPromise(store.put(updated));
    } else {
      const data = cloneData(rule);
      delete data.id;
      id = await requestToPromise(store.add(data));
    }
    await transactionDone(tx);
    return id;
  }

  async deleteMerchantRuleById(id) {
    const db = await this.open();
    const tx = db.transaction(STORES.MERCHANT_RULES, "readwrite");
    tx.objectStore(STORES.MERCHANT_RULES).delete(id);
    await transactionDone(tx);
  }

  // --- Recurring Expenses ---

  async getAllRecurringExpenses() {
    const db = await this.open();
    const tx = db.transaction(STORES.RECURRING_EXPENSES, "readonly");
    const list = await requestToPromise(tx.objectStore(STORES.RECURRING_EXPENSES).getAll());
    return list.sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.id - b.id);
  }

  async getRecurringExpenseById(id) {
    const db = await this.open();
    const tx = db.transaction(STORES.RECURRING_EXPENSES, "readonly");
    const item = await requestToPromise(tx.objectStore(STORES.RECURRING_EXPENSES).get(id));
    return item ?? null;
  }

  async insertRecurringExpense(recurring) {
    const db = await this.open();
    const tx = db.transaction(STORES.RECURRING_EXPENSES, "readwrite");
    const data = cloneData(recurring);
    delete data.id;
    const id = await requestToPromise(tx.objectStore(STORES.RECURRING_EXPENSES).add(data));
    await transactionDone(tx);
    return id;
  }

  async updateRecurringExpense(recurring) {
    const db = await this.open();
    const tx = db.transaction(STORES.RECURRING_EXPENSES, "readwrite");
    tx.objectStore(STORES.RECURRING_EXPENSES).put(cloneData(recurring));
    await transactionDone(tx);
  }

  async deleteRecurringExpenseById(id) {
    const db = await this.open();
    const tx = db.transaction(STORES.RECURRING_EXPENSES, "readwrite");
    tx.objectStore(STORES.RECURRING_EXPENSES).delete(id);
    await transactionDone(tx);
  }

  // --- Atomic Full Replace (Backup Restore) ---

  async replaceAllDataAtomic({
    defaultCategories,
    otherCategory,
    categoriesToInsert,
    transactions,
    merchantRules,
    recurringExpenses,
    fallbackCategoryId
  }) {
    const db = await this.open();
    const storeNames = [
      STORES.CATEGORIES,
      STORES.TRANSACTIONS,
      STORES.MERCHANT_RULES,
      STORES.RECURRING_EXPENSES
    ];
    const tx = db.transaction(storeNames, "readwrite");
    const catStore = tx.objectStore(STORES.CATEGORIES);
    const txStore = tx.objectStore(STORES.TRANSACTIONS);
    const ruleStore = tx.objectStore(STORES.MERCHANT_RULES);
    const recStore = tx.objectStore(STORES.RECURRING_EXPENSES);

    const existingCats = await requestToPromise(catStore.getAll());
    if (existingCats.length === 0) {
      for (const def of defaultCategories) {
        catStore.put(cloneData(def));
      }
    }
    const existingIds = new Set(
      (existingCats.length === 0 ? defaultCategories : existingCats).map((c) => c.id)
    );
    if (!existingIds.has(otherCategory.id)) {
      catStore.put(cloneData(otherCategory));
      existingIds.add(otherCategory.id);
    }

    for (const cat of categoriesToInsert) {
      catStore.put(cloneData(cat));
      existingIds.add(cat.id);
    }

    const referencedIds = new Set();
    for (const item of transactions) referencedIds.add(item.categoryId);
    for (const rule of merchantRules) referencedIds.add(rule.categoryId);
    for (const rec of recurringExpenses) referencedIds.add(rec.categoryId);

    for (const def of defaultCategories) {
      if (referencedIds.has(def.id) && !existingIds.has(def.id)) {
        catStore.put(cloneData(def));
        existingIds.add(def.id);
      }
    }

    txStore.clear();
    ruleStore.clear();
    recStore.clear();

    for (const item of transactions) {
      const safe = cloneData(item);
      delete safe.id;
      if (!existingIds.has(safe.categoryId)) safe.categoryId = fallbackCategoryId;
      txStore.add(safe);
    }

    for (const rule of merchantRules) {
      const safe = cloneData(rule);
      delete safe.id;
      if (!existingIds.has(safe.categoryId)) safe.categoryId = fallbackCategoryId;
      ruleStore.add(safe);
    }

    for (const rec of recurringExpenses) {
      const safe = cloneData(rec);
      delete safe.id;
      if (!existingIds.has(safe.categoryId)) safe.categoryId = fallbackCategoryId;
      recStore.add(safe);
    }

    await transactionDone(tx);
  }
}

/**
 * Implementación 100% en memoria con la misma interfaz asíncrona de IndexedDbStore.
 * Ideal para pruebas unitarias en Node 22 sin navegador ni dependencias externas.
 */
export class MemoryStore {
  constructor() {
    this._categories = new Map();
    this._transactions = new Map();
    this._merchantRules = new Map();
    this._recurringExpenses = new Map();
    this._meta = new Map();
    this._nextTxId = 1;
    this._nextRuleId = 1;
    this._nextRecId = 1;
  }

  async open() {
    return this;
  }

  close() {}

  async getMeta(key) {
    return this._meta.has(key) ? cloneData(this._meta.get(key)) : null;
  }

  async setMeta(key, value) {
    this._meta.set(key, cloneData(value));
  }

  // --- Categories ---

  async getAllCategories() {
    return Array.from(this._categories.values())
      .map(cloneData)
      .sort((a, b) => a.id - b.id);
  }

  async getCategoryById(id) {
    const cat = this._categories.get(id);
    return cat ? cloneData(cat) : null;
  }

  async putCategory(category) {
    this._categories.set(category.id, cloneData(category));
    return category.id;
  }

  async putCategories(categories) {
    for (const cat of categories) {
      this._categories.set(cat.id, cloneData(cat));
    }
  }

  async insertCategoryAutoId(categoryWithoutId) {
    let maxId = 9;
    for (const id of this._categories.keys()) {
      if (id > maxId) maxId = id;
    }
    const newCat = { ...cloneData(categoryWithoutId), id: maxId + 1 };
    this._categories.set(newCat.id, cloneData(newCat));
    return newCat;
  }

  async deleteCategoryAtomic(categoryId, targetCategoryId, fallbackOtherCategory) {
    if (!this._categories.has(targetCategoryId) && fallbackOtherCategory) {
      this._categories.set(targetCategoryId, cloneData(fallbackOtherCategory));
    }
    for (const [id, tx] of this._transactions.entries()) {
      if (tx.categoryId === categoryId) {
        this._transactions.set(id, { ...tx, categoryId: targetCategoryId });
      }
    }
    for (const [id, rule] of this._merchantRules.entries()) {
      if (rule.categoryId === categoryId) {
        this._merchantRules.set(id, { ...rule, categoryId: targetCategoryId });
      }
    }
    for (const [id, rec] of this._recurringExpenses.entries()) {
      if (rec.categoryId === categoryId) {
        this._recurringExpenses.set(id, { ...rec, categoryId: targetCategoryId });
      }
    }
    this._categories.delete(categoryId);
  }

  // --- Transactions ---

  async getAllTransactions() {
    return Array.from(this._transactions.values())
      .map(cloneData)
      .sort((a, b) => (b.timestampMillis - a.timestampMillis) || (b.id - a.id));
  }

  async getTransactionById(id) {
    const tx = this._transactions.get(id);
    return tx ? cloneData(tx) : null;
  }

  async getTransactionsByDateRange(startMillis, endExclusiveMillis) {
    return Array.from(this._transactions.values())
      .filter((tx) => tx.timestampMillis >= startMillis && tx.timestampMillis < endExclusiveMillis)
      .map(cloneData)
      .sort((a, b) => (b.timestampMillis - a.timestampMillis) || (b.id - a.id));
  }

  async insertTransaction(transaction) {
    const id = this._nextTxId++;
    const saved = { ...cloneData(transaction), id };
    this._transactions.set(id, saved);
    return id;
  }

  async updateTransaction(transaction) {
    if (!this._transactions.has(transaction.id)) return;
    this._transactions.set(transaction.id, cloneData(transaction));
  }

  async deleteTransactionById(id) {
    this._transactions.delete(id);
  }

  // --- Merchant Rules ---

  async getAllMerchantRules() {
    return Array.from(this._merchantRules.values())
      .map(cloneData)
      .sort((a, b) => (b.updatedAtMillis ?? 0) - (a.updatedAtMillis ?? 0));
  }

  async findMerchantRuleByPattern(normalizedPattern) {
    for (const rule of this._merchantRules.values()) {
      if (rule.merchantPattern === normalizedPattern) {
        return cloneData(rule);
      }
    }
    return null;
  }

  async upsertMerchantRule(rule) {
    for (const [id, existing] of this._merchantRules.entries()) {
      if (existing.merchantPattern === rule.merchantPattern) {
        this._merchantRules.set(id, { ...cloneData(rule), id });
        return id;
      }
    }
    const id = this._nextRuleId++;
    this._merchantRules.set(id, { ...cloneData(rule), id });
    return id;
  }

  async deleteMerchantRuleById(id) {
    this._merchantRules.delete(id);
  }

  // --- Recurring Expenses ---

  async getAllRecurringExpenses() {
    return Array.from(this._recurringExpenses.values())
      .map(cloneData)
      .sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.id - b.id);
  }

  async getRecurringExpenseById(id) {
    const rec = this._recurringExpenses.get(id);
    return rec ? cloneData(rec) : null;
  }

  async insertRecurringExpense(recurring) {
    const id = this._nextRecId++;
    this._recurringExpenses.set(id, { ...cloneData(recurring), id });
    return id;
  }

  async updateRecurringExpense(recurring) {
    if (!this._recurringExpenses.has(recurring.id)) return;
    this._recurringExpenses.set(recurring.id, cloneData(recurring));
  }

  async deleteRecurringExpenseById(id) {
    this._recurringExpenses.delete(id);
  }

  // --- Atomic Full Replace ---

  async replaceAllDataAtomic({
    defaultCategories,
    otherCategory,
    categoriesToInsert,
    transactions,
    merchantRules,
    recurringExpenses,
    fallbackCategoryId
  }) {
    if (this._categories.size === 0) {
      for (const def of defaultCategories) {
        this._categories.set(def.id, cloneData(def));
      }
    }
    if (!this._categories.has(otherCategory.id)) {
      this._categories.set(otherCategory.id, cloneData(otherCategory));
    }
    for (const cat of categoriesToInsert) {
      this._categories.set(cat.id, cloneData(cat));
    }

    const referencedIds = new Set();
    for (const item of transactions) referencedIds.add(item.categoryId);
    for (const rule of merchantRules) referencedIds.add(rule.categoryId);
    for (const rec of recurringExpenses) referencedIds.add(rec.categoryId);

    for (const def of defaultCategories) {
      if (referencedIds.has(def.id) && !this._categories.has(def.id)) {
        this._categories.set(def.id, cloneData(def));
      }
    }

    this._transactions.clear();
    this._merchantRules.clear();
    this._recurringExpenses.clear();

    for (const item of transactions) {
      const id = this._nextTxId++;
      const safe = cloneData(item);
      if (!this._categories.has(safe.categoryId)) safe.categoryId = fallbackCategoryId;
      this._transactions.set(id, { ...safe, id });
    }

    for (const rule of merchantRules) {
      const id = this._nextRuleId++;
      const safe = cloneData(rule);
      if (!this._categories.has(safe.categoryId)) safe.categoryId = fallbackCategoryId;
      this._merchantRules.set(id, { ...safe, id });
    }

    for (const rec of recurringExpenses) {
      const id = this._nextRecId++;
      const safe = cloneData(rec);
      if (!this._categories.has(safe.categoryId)) safe.categoryId = fallbackCategoryId;
      this._recurringExpenses.set(id, { ...safe, id });
    }
  }
}
