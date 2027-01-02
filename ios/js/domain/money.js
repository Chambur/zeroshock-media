/**
 * Motor monetario puro en céntimos enteros seguros (Number.isSafeInteger).
 * PROHIBIDO usar aritmética decimal / coma flotante para importes o balances.
 */

export const MAX_TRANSACTION_AMOUNT_CENTS = 10_000_000_000; // 100.000.000,00 €

const CURRENCY_PREFIX_REGEX = /^(?:EUR|€)[\s\u00A0]*/i;
const CURRENCY_SUFFIX_REGEX = /[\s\u00A0]*(?:EUR|€)$/i;
const DIGITS_ONLY_REGEX = /^[0-9]+$/;
const ALLOWED_AMOUNT_CHARS_REGEX = /^[0-9.,]+$/;

export function assertSafeCents(value, label = "cents") {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new RangeError(`${label} debe ser un entero seguro en céntimos: ${value}`);
  }
  return value;
}

export function safeAddCents(a, b) {
  assertSafeCents(a, "a");
  assertSafeCents(b, "b");
  const sum = a + b;
  if (!Number.isSafeInteger(sum)) {
    throw new RangeError(`Desbordamiento al sumar céntimos: ${a} + ${b}`);
  }
  return sum;
}

export function safeSubtractCents(a, b) {
  assertSafeCents(a, "a");
  assertSafeCents(b, "b");
  const diff = a - b;
  if (!Number.isSafeInteger(diff)) {
    throw new RangeError(`Desbordamiento al restar céntimos: ${a} - ${b}`);
  }
  return diff;
}

function isValidThousandsGrouping(value, separator) {
  const groups = value.split(separator);
  if (groups.length < 2) return false;
  const first = groups[0];
  if (first.length === 0 || first.length > 3 || !DIGITS_ONLY_REGEX.test(first) || first[0] === "0") {
    return false;
  }
  for (let i = 1; i < groups.length; i++) {
    if (groups[i].length !== 3 || !DIGITS_ONLY_REGEX.test(groups[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Convierte una cadena de euros en céntimos enteros usando únicamente aritmética entera (sin parseFloat).
 * Soporta: "14,50", "14.50", "1.234,50", "1,234.50", "14,50 €", "EUR 14,50", "14", "14,5".
 * Rechaza: negativos, 0, NaN, 3 decimales tras coma, espacios intercalados o valores > MAX_TRANSACTION_AMOUNT_CENTS.
 *
 * @param {string} raw
 * @param {{ allowZero?: boolean, maxCents?: number }} [options]
 * @returns {number | null}
 */
export function parseEurosToCents(raw, options = {}) {
  if (typeof raw !== "string") return null;
  const { allowZero = false, maxCents = MAX_TRANSACTION_AMOUNT_CENTS } = options;

  const trimmed = raw.replace(/^[\s\u00A0]+|[\s\u00A0]+$/g, "");
  if (trimmed.length === 0) return null;

  const hasPrefixCurrency = CURRENCY_PREFIX_REGEX.test(trimmed);
  const hasSuffixCurrency = CURRENCY_SUFFIX_REGEX.test(trimmed);
  if (hasPrefixCurrency && hasSuffixCurrency) return null;

  let cleaned = trimmed;
  if (hasPrefixCurrency) {
    cleaned = cleaned.replace(CURRENCY_PREFIX_REGEX, "");
  } else if (hasSuffixCurrency) {
    cleaned = cleaned.replace(CURRENCY_SUFFIX_REGEX, "");
  }

  if (cleaned.length === 0 || cleaned.startsWith("-") || cleaned.startsWith("+")) {
    return null;
  }

  if (!ALLOWED_AMOUNT_CHARS_REGEX.test(cleaned)) {
    return null;
  }

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  let integerPartRaw = "";
  let decimalPartRaw = "";

  if (lastComma === -1 && lastDot === -1) {
    integerPartRaw = cleaned;
    decimalPartRaw = "";
  } else if (lastComma !== -1 && lastDot !== -1) {
    const decimalIndex = Math.max(lastComma, lastDot);
    const decimalSep = cleaned[decimalIndex];
    const thousandsSep = decimalSep === "," ? "." : ",";
    const intPart = cleaned.slice(0, decimalIndex);
    const decPart = cleaned.slice(decimalIndex + 1);
    if (decPart.length < 1 || decPart.length > 2) return null;
    if (intPart.includes(decimalSep) || decPart.includes(thousandsSep)) return null;
    if (!isValidThousandsGrouping(intPart, thousandsSep)) return null;
    integerPartRaw = intPart.split(thousandsSep).join("");
    decimalPartRaw = decPart;
  } else {
    const sep = lastComma !== -1 ? "," : ".";
    const parts = cleaned.split(sep);
    if (parts.some((p) => p.length === 0)) return null;

    if (parts.length > 2) {
      if (!isValidThousandsGrouping(cleaned, sep)) return null;
      integerPartRaw = parts.join("");
      decimalPartRaw = "";
    } else {
      const left = parts[0];
      const right = parts[1];
      if (right.length >= 1 && right.length <= 2) {
        integerPartRaw = left;
        decimalPartRaw = right;
      } else if (sep === "." && right.length === 3 && left.length >= 1 && left.length <= 3 && left[0] !== "0") {
        integerPartRaw = left + right;
        decimalPartRaw = "";
      } else {
        return null;
      }
    }
  }

  if (integerPartRaw.length === 0 || !DIGITS_ONLY_REGEX.test(integerPartRaw)) return null;
  if (decimalPartRaw.length > 2 || (decimalPartRaw.length > 0 && !DIGITS_ONLY_REGEX.test(decimalPartRaw))) {
    return null;
  }

  // Cálculo 100% entero vía BigInt para evitar cualquier pérdida de precisión o desbordamiento
  const eurosBig = BigInt(integerPartRaw);
  let centsBig = 0n;
  if (decimalPartRaw.length === 1) {
    centsBig = BigInt(decimalPartRaw) * 10n;
  } else if (decimalPartRaw.length === 2) {
    centsBig = BigInt(decimalPartRaw);
  }

  const totalBig = eurosBig * 100n + centsBig;
  if (!allowZero && totalBig <= 0n) return null;
  if (allowZero && totalBig < 0n) return null;
  if (totalBig > BigInt(Number.MAX_SAFE_INTEGER)) return null;

  const totalCents = Number(totalBig);
  if (!Number.isSafeInteger(totalCents)) return null;
  if (maxCents !== null && totalCents > maxCents) return null;
  return totalCents;
}

function formatWithThousandsSeparator(nonNegativeIntString) {
  if (nonNegativeIntString.length <= 3) return nonNegativeIntString;
  const firstGroupLen = nonNegativeIntString.length % 3;
  const parts = [];
  let cursor = 0;
  if (firstGroupLen > 0) {
    parts.push(nonNegativeIntString.slice(0, firstGroupLen));
    cursor = firstGroupLen;
  }
  while (cursor < nonNegativeIntString.length) {
    parts.push(nonNegativeIntString.slice(cursor, cursor + 3));
    cursor += 3;
  }
  return parts.join(".");
}

/**
 * Formatea céntimos enteros en formato europeo uniforme:
 * 1450 -> "14,50 €", -1450 -> "-14,50 €", 123450 -> "1.234,50 €".
 */
export function formatCentsToEuros(cents) {
  assertSafeCents(cents, "cents");
  const isNegative = cents < 0;
  const absBig = isNegative ? -BigInt(cents) : BigInt(cents);
  const eurosPart = (absBig / 100n).toString();
  const centsPart = (absBig % 100n).toString().padStart(2, "0");
  const formattedEuros = formatWithThousandsSeparator(eurosPart);
  return `${isNegative ? "-" : ""}${formattedEuros},${centsPart} €`;
}

/**
 * Formatea céntimos enteros sin símbolo de moneda ni separador de miles (p. ej. para inputs o CSV).
 */
export function formatCentsPlain(cents) {
  assertSafeCents(cents, "cents");
  const isNegative = cents < 0;
  const absBig = isNegative ? -BigInt(cents) : BigInt(cents);
  const eurosPart = (absBig / 100n).toString();
  const centsPart = (absBig % 100n).toString().padStart(2, "0");
  return `${isNegative ? "-" : ""}${eurosPart},${centsPart}`;
}

function validateTxAmount(tx) {
  assertSafeCents(tx.amountCents, "amountCents");
  if (tx.amountCents < 0) {
    throw new RangeError(`El importe de la transacción no puede ser negativo: ${tx.amountCents}`);
  }
}

export function calculateNetBalanceCents(transactions) {
  let totalIncome = 0;
  let totalExpense = 0;
  for (const tx of transactions) {
    validateTxAmount(tx);
    if (tx.type === "INCOME") {
      totalIncome = safeAddCents(totalIncome, tx.amountCents);
    } else if (tx.type === "EXPENSE") {
      totalExpense = safeAddCents(totalExpense, tx.amountCents);
    } else {
      throw new Error(`Tipo de transacción no válido: ${tx.type}`);
    }
  }
  return safeSubtractCents(totalIncome, totalExpense);
}

export function calculateCumulativeBalanceUpTo(transactions, endExclusiveMillis) {
  assertSafeCents(endExclusiveMillis, "endExclusiveMillis");
  let totalIncome = 0;
  let totalExpense = 0;
  for (const tx of transactions) {
    validateTxAmount(tx);
    if (tx.timestampMillis >= endExclusiveMillis) continue;
    if (tx.type === "INCOME") {
      totalIncome = safeAddCents(totalIncome, tx.amountCents);
    } else if (tx.type === "EXPENSE") {
      totalExpense = safeAddCents(totalExpense, tx.amountCents);
    } else {
      throw new Error(`Tipo de transacción no válido: ${tx.type}`);
    }
  }
  return safeSubtractCents(totalIncome, totalExpense);
}

export function calculateMonthlySummary(transactions) {
  let totalIncomeCents = 0;
  let totalExpenseCents = 0;
  const expenseByCategoryCents = new Map();
  const incomeByCategoryCents = new Map();

  for (const tx of transactions) {
    validateTxAmount(tx);
    if (tx.type === "INCOME") {
      totalIncomeCents = safeAddCents(totalIncomeCents, tx.amountCents);
      const prev = incomeByCategoryCents.get(tx.categoryId) ?? 0;
      incomeByCategoryCents.set(tx.categoryId, safeAddCents(prev, tx.amountCents));
    } else if (tx.type === "EXPENSE") {
      totalExpenseCents = safeAddCents(totalExpenseCents, tx.amountCents);
      const prev = expenseByCategoryCents.get(tx.categoryId) ?? 0;
      expenseByCategoryCents.set(tx.categoryId, safeAddCents(prev, tx.amountCents));
    } else {
      throw new Error(`Tipo de transacción no válido: ${tx.type}`);
    }
  }

  return {
    totalIncomeCents,
    totalExpenseCents,
    netBalanceCents: safeSubtractCents(totalIncomeCents, totalExpenseCents),
    expenseByCategoryCents,
    incomeByCategoryCents,
    transactionCount: transactions.length
  };
}

export function calculateAnnualSummary(year, transactions, { utc = false } = {}) {
  assertSafeCents(year, "year");
  let totalIncomeCents = 0;
  let totalExpenseCents = 0;
  const expenseByCategoryCents = new Map();
  const incomeByCategoryCents = new Map();
  const monthlyIncome = new Array(12).fill(0);
  const monthlyExpense = new Array(12).fill(0);
  const monthlyCounts = new Array(12).fill(0);
  let filteredCount = 0;

  for (const tx of transactions) {
    validateTxAmount(tx);
    const date = new Date(tx.timestampMillis);
    const txYear = utc ? date.getUTCFullYear() : date.getFullYear();
    if (txYear !== year) continue;

    const monthIndex = utc ? date.getUTCMonth() : date.getMonth();
    monthlyCounts[monthIndex] += 1;
    filteredCount += 1;

    if (tx.type === "INCOME") {
      totalIncomeCents = safeAddCents(totalIncomeCents, tx.amountCents);
      monthlyIncome[monthIndex] = safeAddCents(monthlyIncome[monthIndex], tx.amountCents);
      const prev = incomeByCategoryCents.get(tx.categoryId) ?? 0;
      incomeByCategoryCents.set(tx.categoryId, safeAddCents(prev, tx.amountCents));
    } else if (tx.type === "EXPENSE") {
      totalExpenseCents = safeAddCents(totalExpenseCents, tx.amountCents);
      monthlyExpense[monthIndex] = safeAddCents(monthlyExpense[monthIndex], tx.amountCents);
      const prev = expenseByCategoryCents.get(tx.categoryId) ?? 0;
      expenseByCategoryCents.set(tx.categoryId, safeAddCents(prev, tx.amountCents));
    } else {
      throw new Error(`Tipo de transacción no válido: ${tx.type}`);
    }
  }

  const monthlyBreakdown = [];
  for (let i = 0; i < 12; i++) {
    monthlyBreakdown.push({
      month: i + 1,
      totalIncomeCents: monthlyIncome[i],
      totalExpenseCents: monthlyExpense[i],
      netBalanceCents: safeSubtractCents(monthlyIncome[i], monthlyExpense[i]),
      transactionCount: monthlyCounts[i]
    });
  }

  return {
    year,
    totalIncomeCents,
    totalExpenseCents,
    netBalanceCents: safeSubtractCents(totalIncomeCents, totalExpenseCents),
    expenseByCategoryCents,
    incomeByCategoryCents,
    monthlyBreakdown,
    transactionCount: filteredCount
  };
}

/**
 * Devuelve { startMillis, endExclusiveMillis } para [year, month] (month 1..12).
 * Por defecto en hora local del dispositivo; `utc: true` para tests deterministas.
 */
export function monthBoundsMillis(year, month, { utc = false } = {}) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Año o mes no válido: ${year}-${month}`);
  }
  if (utc) {
    const startMillis = Date.UTC(year, month - 1, 1, 0, 0, 0, 0);
    const endExclusiveMillis = Date.UTC(year, month, 1, 0, 0, 0, 0);
    return { startMillis, endExclusiveMillis };
  }
  const startMillis = new Date(year, month - 1, 1, 0, 0, 0, 0).getTime();
  const endExclusiveMillis = new Date(year, month, 1, 0, 0, 0, 0).getTime();
  return { startMillis, endExclusiveMillis };
}

/**
 * Devuelve { startMillis, endExclusiveMillis } para el año completo.
 */
export function yearBoundsMillis(year, { utc = false } = {}) {
  if (!Number.isInteger(year)) {
    throw new RangeError(`Año no válido: ${year}`);
  }
  if (utc) {
    const startMillis = Date.UTC(year, 0, 1, 0, 0, 0, 0);
    const endExclusiveMillis = Date.UTC(year + 1, 0, 1, 0, 0, 0, 0);
    return { startMillis, endExclusiveMillis };
  }
  const startMillis = new Date(year, 0, 1, 0, 0, 0, 0).getTime();
  const endExclusiveMillis = new Date(year + 1, 0, 1, 0, 0, 0, 0).getTime();
  return { startMillis, endExclusiveMillis };
}

/**
 * Resuelve el salto automático de mes al volver la PWA a primer plano tras cruzar de mes.
 * Solo avanza el mes seleccionado si el usuario estaba viendo el mes actual anterior;
 * si estaba consultando un mes pasado a propósito, respeta su selección.
 */
export function resolveMonthRollover({
  selectedYear,
  selectedMonth,
  lastObservedYear,
  lastObservedMonth,
  nowYear,
  nowMonth
}) {
  const calendarChanged = nowYear !== lastObservedYear || nowMonth !== lastObservedMonth;
  if (!calendarChanged) {
    return {
      selectedYear,
      selectedMonth,
      lastObservedYear,
      lastObservedMonth,
      didAdvanceSelectedMonth: false
    };
  }
  const wasViewingCurrentMonth =
    selectedYear === lastObservedYear && selectedMonth === lastObservedMonth;
  return {
    selectedYear: wasViewingCurrentMonth ? nowYear : selectedYear,
    selectedMonth: wasViewingCurrentMonth ? nowMonth : selectedMonth,
    lastObservedYear: nowYear,
    lastObservedMonth: nowMonth,
    didAdvanceSelectedMonth: wasViewingCurrentMonth
  };
}
