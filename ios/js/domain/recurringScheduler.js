/**
 * Motor puro de programación de movimientos recurrentes mensuales (gastos e ingresos).
 * Paridad exacta con RecurringExpenseScheduler.kt de Android:
 * - Clamp automático de días 29-31 al último día del mes (p. ej. 28/29 feb, 30 abr).
 * - Anclaje a mediodía (12:00:00) para evitar saltos por horario de verano (DST).
 * - Reactivación sin backfill sorpresa.
 * - Soporta tanto "EXPENSE" como "INCOME" (ej. nómina día 1).
 */

export const MIN_DAY_OF_MONTH = 1;
export const MAX_DAY_OF_MONTH = 31;
export const DEFAULT_MAX_MONTHS_PER_PASS = 120;

const YEAR_MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;

/**
 * Normaliza un parámetro de fecha (`{ year, month, day }` o `Date`) a `{ year, month, day }`.
 */
export function normalizeLocalDate(dateInput, { utc = false } = {}) {
  if (dateInput instanceof Date) {
    return utc
      ? {
          year: dateInput.getUTCFullYear(),
          month: dateInput.getUTCMonth() + 1,
          day: dateInput.getUTCDate()
        }
      : {
          year: dateInput.getFullYear(),
          month: dateInput.getMonth() + 1,
          day: dateInput.getDate()
        };
  }
  if (
    dateInput &&
    Number.isInteger(dateInput.year) &&
    Number.isInteger(dateInput.month) &&
    Number.isInteger(dateInput.day)
  ) {
    return { year: dateInput.year, month: dateInput.month, day: dateInput.day };
  }
  throw new TypeError("Fecha inválida: se esperaba Date o { year, month, day }");
}

export function daysInMonth(year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Año/mes inválido: ${year}-${month}`);
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function scheduledDateForMonth(year, month, dayOfMonth) {
  const maxDay = daysInMonth(year, month);
  const clamped = Math.min(Math.max(Math.trunc(dayOfMonth), MIN_DAY_OF_MONTH), MAX_DAY_OF_MONTH, maxDay);
  return { year, month, day: clamped };
}

export function compareLocalDates(a, b) {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

export function compareYearMonths(a, b) {
  if (a.year !== b.year) return a.year - b.year;
  return a.month - b.month;
}

export function addMonths(ym, delta) {
  const totalMonths = ym.year * 12 + (ym.month - 1) + delta;
  const year = Math.floor(totalMonths / 12);
  const month = (totalMonths % 12 + 12) % 12 + 1;
  return { year, month };
}

export function formatYearMonth(yearOrYm, month) {
  const y = typeof yearOrYm === "object" && yearOrYm !== null ? yearOrYm.year : yearOrYm;
  const m = typeof yearOrYm === "object" && yearOrYm !== null ? yearOrYm.month : month;
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    throw new RangeError(`YearMonth inválido: ${y}-${m}`);
  }
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
}

export function parseYearMonth(raw) {
  if (typeof raw !== "string") return null;
  const match = YEAR_MONTH_REGEX.exec(raw.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }
  return { year, month };
}

export function toTimestampMillis(dateObj, { utc = false } = {}) {
  if (utc) {
    return Date.UTC(dateObj.year, dateObj.month - 1, dateObj.day, 12, 0, 0, 0);
  }
  return new Date(dateObj.year, dateObj.month - 1, dateObj.day, 12, 0, 0, 0).getTime();
}

/**
 * Calcula si al crear hoy una regla mensual con día `dayOfMonth` corresponde registrar
 * inmediatamente la ocurrencia del mes en curso (cuando `scheduledDate <= today`).
 * Devuelve `null` si el día de cobro de este mes aún es futuro.
 */
export function initialOccurrenceOnCreate(dayOfMonth, todayDate, options = {}) {
  const today = normalizeLocalDate(todayDate, options);
  const scheduledDate = scheduledDateForMonth(today.year, today.month, dayOfMonth);
  if (compareLocalDates(scheduledDate, today) > 0) {
    return null;
  }
  return {
    yearMonth: formatYearMonth(today.year, today.month),
    scheduledDate,
    timestampMillis: toTimestampMillis(scheduledDate, options)
  };
}

/**
 * Devuelve la lista cronológica de ocurrencias vencidas (`scheduledDate <= today`) pendientes
 * de aplicar para `rule`, acotada a `maxMonthsPerPass` meses por pasada.
 */
export function computeDueOccurrences(
  rule,
  todayDate,
  maxMonthsPerPass = DEFAULT_MAX_MONTHS_PER_PASS,
  options = {}
) {
  if (!rule || !rule.isActive || maxMonthsPerPass <= 0) {
    return [];
  }

  const today = normalizeLocalDate(todayDate, options);
  const currentYm = { year: today.year, month: today.month };
  const parsedLastApplied = parseYearMonth(rule.lastAppliedYearMonth);
  const parsedStart = parseYearMonth(rule.startYearMonth);

  let firstCandidateYm;
  if (parsedLastApplied !== null) {
    firstCandidateYm = addMonths(parsedLastApplied, 1);
  } else if (parsedStart !== null) {
    firstCandidateYm = parsedStart;
  } else {
    firstCandidateYm = currentYm;
  }

  if (compareYearMonths(firstCandidateYm, currentYm) > 0) {
    return [];
  }

  const due = [];
  let cursor = firstCandidateYm;
  let inspected = 0;

  while (compareYearMonths(cursor, currentYm) <= 0 && inspected < maxMonthsPerPass) {
    const scheduledDate = scheduledDateForMonth(cursor.year, cursor.month, rule.dayOfMonth);
    if (compareLocalDates(scheduledDate, today) <= 0) {
      due.push({
        yearMonth: formatYearMonth(cursor),
        scheduledDate,
        timestampMillis: toTimestampMillis(scheduledDate, options)
      });
    }
    cursor = addMonths(cursor, 1);
    inspected++;
  }

  return due;
}

/**
 * Construye una transacción generada a partir de una regla recurrente (gasto o ingreso).
 */
export function buildTransactionFromRecurring(rule, occurrence, resolvedCategoryId) {
  return {
    type: rule.type === "INCOME" ? "INCOME" : "EXPENSE",
    amountCents: rule.amountCents,
    merchant: rule.merchant,
    categoryId: resolvedCategoryId,
    timestampMillis: occurrence.timestampMillis,
    note: rule.note ?? null,
    isAutomatic: true,
    sourcePackage: null
  };
}

/**
 * Calcula el nuevo `lastAppliedYearMonth` al reactivar una regla pausada sin generar backfill sorpresa:
 * - Si ya se aplicó en el mes actual o posterior, lo conserva.
 * - Si el día de este mes es hoy o ya pasó, marca el mes actual como aplicado (próximo: mes siguiente).
 * - Si el día de este mes aún es futuro, marca el mes anterior para ejecutar normalmente este mes.
 */
export function lastAppliedOnReactivate(currentLastApplied, dayOfMonth, todayDate, options = {}) {
  const today = normalizeLocalDate(todayDate, options);
  const currentYm = { year: today.year, month: today.month };
  const parsedCurrent = parseYearMonth(currentLastApplied);

  if (parsedCurrent !== null && compareYearMonths(parsedCurrent, currentYm) >= 0) {
    return formatYearMonth(parsedCurrent);
  }

  const scheduledThisMonth = scheduledDateForMonth(today.year, today.month, dayOfMonth);
  const targetYm = compareLocalDates(scheduledThisMonth, today) <= 0
    ? currentYm
    : addMonths(currentYm, -1);

  return formatYearMonth(targetYm);
}
