/**
 * Serializador y deserializador CSV conforme a RFC 4180 (paridad 100% con CsvSerializer.kt).
 * - Delimitador ';' + BOM UTF-8 (\uFEFF) compatible con Excel y Google Sheets.
 * - Protección contra inyección de fórmulas (=, +, -, @, \t, \r -> prefijo ').
 * - Aritmética 100% entera en céntimos (sin coma flotante).
 * - Parseo retrocompatible ES ("Fecha"/"Tipo") y EN ("Date"/"Type").
 */

import { formatCentsPlain, parseEurosToCents } from "./money.js";

export const DEFAULT_CSV_DELIMITER = ";";
const UTF8_BOM = "\uFEFF";
const LINE_SEPARATOR = "\r\n";

const DEFAULT_HEADER = [
  "Fecha",
  "Tipo",
  "Importe (EUR)",
  "Importe (Centimos)",
  "Comercio",
  "Categoria",
  "Origen",
  "Nota"
];

function formatDateTimestamp(timestampMillis, { utc = false } = {}) {
  const d = new Date(timestampMillis);
  const pad2 = (n) => String(n).padStart(2, "0");
  const year = String(utc ? d.getUTCFullYear() : d.getFullYear()).padStart(4, "0");
  const month = pad2((utc ? d.getUTCMonth() : d.getMonth()) + 1);
  const day = pad2(utc ? d.getUTCDate() : d.getDate());
  const hours = pad2(utc ? d.getUTCHours() : d.getHours());
  const minutes = pad2(utc ? d.getUTCMinutes() : d.getMinutes());
  const seconds = pad2(utc ? d.getUTCSeconds() : d.getSeconds());
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export function sanitizeSpreadsheetText(value) {
  if (typeof value !== "string" || value.length === 0) return "";
  const first = value[0];
  if (
    first === "=" ||
    first === "+" ||
    first === "-" ||
    first === "@" ||
    first === "\t" ||
    first === "\r"
  ) {
    return `'${value}`;
  }
  return value;
}

function escapeField(field, delimiter) {
  const str = String(field ?? "");
  const needsQuotes =
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r");
  if (!needsQuotes) return str;
  return `"${str.replace(/"/g, '""')}"`;
}

function lookupCategoryName(categoryNameById, categoryId, fallbackName) {
  if (!categoryNameById) return fallbackName;
  if (categoryNameById instanceof Map) {
    return categoryNameById.get(categoryId) ?? fallbackName;
  }
  return categoryNameById[categoryId] ?? fallbackName;
}

/**
 * Serializa una lista de transacciones a CSV RFC 4180 con BOM UTF-8 y delimitador ';'.
 */
export function serializeCsv(transactions, categoryNameById, options = {}) {
  const {
    delimiter = DEFAULT_CSV_DELIMITER,
    includeUtf8Bom = true,
    utc = false,
    labels = {}
  } = options;

  const header = labels.header ?? DEFAULT_HEADER;
  const expenseLabel = labels.expense ?? "GASTO";
  const incomeLabel = labels.income ?? "INGRESO";
  const automaticLabel = labels.automatic ?? "AUTOMATICO";
  const manualLabel = labels.manual ?? "MANUAL";
  const fallbackCategoryName = labels.otherCategory ?? "Otros";

  const lines = [];
  lines.push(header.map((h) => escapeField(h, delimiter)).join(delimiter));

  for (const tx of transactions) {
    const formattedDate = formatDateTimestamp(tx.timestampMillis, { utc });
    const isExpense = tx.type === "EXPENSE";
    const typeLabel = isExpense ? expenseLabel : incomeLabel;
    const absCents = Math.abs(tx.amountCents);
    const signedCents = isExpense ? -absCents : absCents;
    const formattedEuros = formatCentsPlain(signedCents);
    const categoryName = lookupCategoryName(categoryNameById, tx.categoryId, fallbackCategoryName);
    const originLabel = tx.isAutomatic ? automaticLabel : manualLabel;
    const noteText = tx.note ?? "";

    const fields = [
      formattedDate,
      typeLabel,
      formattedEuros,
      String(signedCents),
      sanitizeSpreadsheetText(tx.merchant ?? ""),
      sanitizeSpreadsheetText(categoryName),
      originLabel,
      sanitizeSpreadsheetText(noteText)
    ];
    lines.push(fields.map((f) => escapeField(f, delimiter)).join(delimiter));
  }

  return `${includeUtf8Bom ? UTF8_BOM : ""}${lines.join(LINE_SEPARATOR)}${LINE_SEPARATOR}`;
}

function parseRfc4180Records(content, delimiter) {
  const records = [];
  let currentRow = [];
  let currentField = "";
  let inQuotes = false;
  let i = 0;

  while (i < content.length) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < content.length && content[i + 1] === '"') {
          currentField += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\r") {
      if (i + 1 < content.length && content[i + 1] === "\n") {
        i++;
      }
      currentRow.push(currentField);
      currentField = "";
      records.push(currentRow);
      currentRow = [];
    } else if (ch === "\n") {
      currentRow.push(currentField);
      currentField = "";
      records.push(currentRow);
      currentRow = [];
    } else {
      currentField += ch;
    }
    i++;
  }

  if (inQuotes) {
    throw new Error("CSV malformado: comillas sin cerrar");
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    records.push(currentRow);
  }

  return records;
}

/**
 * Deserializa un CSV generado por ZeroShock (Android o iOS, cabeceras ES o EN).
 */
export function parseCsv(csvContent, options = {}) {
  const { delimiter = DEFAULT_CSV_DELIMITER } = options;
  if (typeof csvContent !== "string") return [];
  const cleanContent = csvContent.startsWith(UTF8_BOM) ? csvContent.slice(1) : csvContent;
  if (cleanContent.trim().length === 0) return [];

  const records = parseRfc4180Records(cleanContent, delimiter);
  if (records.length === 0) return [];

  const header = records[0];
  const firstCol = (header[0] ?? "").trim().toLowerCase();
  const secondCol = (header[1] ?? "").trim().toLowerCase();
  const validHeader =
    header.length >= 8 &&
    ((firstCol === "fecha" && secondCol === "tipo") ||
      (firstCol === "date" && secondCol === "type"));

  if (!validHeader) {
    throw new Error("Cabecera CSV no válida");
  }

  const rows = [];
  for (let index = 1; index < records.length; index++) {
    const record = records[index];
    if (record.length === 1 && record[0].trim().length === 0) continue;
    if (record.length < 8) {
      throw new Error(`Fila CSV #${index} incompleta: esperadas 8 columnas, encontradas ${record.length}`);
    }

    const dateFormatted = record[0].trim();
    const rawType = record[1].trim().toUpperCase();
    let type;
    if (rawType === "GASTO" || rawType === "EXPENSE") {
      type = "EXPENSE";
    } else if (rawType === "INGRESO" || rawType === "INCOME") {
      type = "INCOME";
    } else {
      throw new Error(`Tipo CSV no válido en fila #${index}: ${record[1]}`);
    }

    const rawCentsCol = record[3].trim();
    let amountCents = null;
    if (/^[+-]?\d+$/.test(rawCentsCol)) {
      const parsedInt = Number.parseInt(rawCentsCol, 10);
      if (Number.isSafeInteger(parsedInt)) {
        amountCents = Math.abs(parsedInt);
      }
    }
    if (amountCents === null) {
      const eurRaw = record[2].trim().replace(/^[+-]/, "");
      amountCents = parseEurosToCents(eurRaw);
      if (amountCents === null) {
        throw new Error(`Importe CSV no válido en fila #${index}: ${record[2]}`);
      }
    }
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
      throw new Error(`El importe en fila #${index} debe ser mayor que 0 céntimos`);
    }

    const merchant = record[4];
    const categoryName = record[5];
    const originRaw = record[6].trim().toUpperCase();
    const isAutomatic = originRaw === "AUTOMATICO" || originRaw === "AUTOMATIC";
    const note = record[7];

    rows.push({
      dateFormatted,
      type,
      amountCents,
      merchant,
      categoryName,
      isAutomatic,
      note
    });
  }

  return rows;
}
