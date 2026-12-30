/**
 * Parser puro para entradas de Atajos de iOS (Apple Pay / Wallet) vía query string o hash.
 * Ejemplo: ?add=1&amount=14.50&merchant=Mercadona&type=EXPENSE&note=Apple+Pay&autosave=1
 *          #add=1&amount=14,50&merchant=Repsol&autosave=0
 */

import { parseEurosToCents } from "./money.js";

export const MAX_MERCHANT_LENGTH = 120;
export const MAX_NOTE_LENGTH = 300;

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]+/g;

function sanitizeText(raw, maxLength) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(CONTROL_CHARS_REGEX, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function extractParamString(input) {
  if (typeof input !== "string") return "";
  const trimmed = input.trim();
  if (trimmed.length === 0) return "";

  // URL completa (http/https)
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.search && parsed.search.length > 1) {
        return parsed.search.slice(1);
      }
      if (parsed.hash && parsed.hash.length > 1) {
        return parsed.hash.replace(/^#\??/, "");
      }
      return "";
    } catch {
      return "";
    }
  }

  if (trimmed.startsWith("?")) {
    return trimmed.slice(1);
  }
  if (trimmed.startsWith("#")) {
    return trimmed.replace(/^#\??/, "");
  }

  // Fallback: extraer desde ? o # si viene una ruta relativa como ./index.html?add=1...
  const qIdx = trimmed.indexOf("?");
  if (qIdx !== -1) {
    const hashIdx = trimmed.indexOf("#", qIdx);
    return hashIdx === -1 ? trimmed.slice(qIdx + 1) : trimmed.slice(qIdx + 1, hashIdx);
  }
  const hIdx = trimmed.indexOf("#");
  if (hIdx !== -1) {
    return trimmed.slice(hIdx + 1).replace(/^\?/, "");
  }

  return trimmed;
}

function parseBoolFlag(raw) {
  if (typeof raw !== "string") return false;
  const v = raw.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "si";
}

function parseTransactionType(raw) {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { type: "EXPENSE", valid: true };
  }
  const upper = raw.trim().toUpperCase();
  if (upper === "EXPENSE" || upper === "GASTO") {
    return { type: "EXPENSE", valid: true };
  }
  if (upper === "INCOME" || upper === "INGRESO") {
    return { type: "INCOME", valid: true };
  }
  return { type: "EXPENSE", valid: false };
}

/**
 * Parsea parámetros de Atajos de iOS desde URL, `location.search` o `location.hash`.
 *
 * @param {string} urlOrSearchOrHash
 */
export function parseShortcutParams(urlOrSearchOrHash) {
  const paramStr = extractParamString(urlOrSearchOrHash);
  if (paramStr.length === 0) {
    return { isShortcut: false };
  }

  const params = new URLSearchParams(paramStr);
  const addFlag = params.get("add");
  if (!parseBoolFlag(addFlag)) {
    return { isShortcut: false };
  }

  const errors = [];
  const rawAmount = params.get("amount");
  const amountCents = rawAmount !== null ? parseEurosToCents(rawAmount) : null;
  if (rawAmount !== null && rawAmount.trim().length > 0 && amountCents === null) {
    errors.push("INVALID_AMOUNT");
  }

  const merchant = sanitizeText(params.get("merchant") ?? "", MAX_MERCHANT_LENGTH);
  const noteRaw = sanitizeText(params.get("note") ?? "", MAX_NOTE_LENGTH);
  const note = noteRaw.length > 0 ? noteRaw : null;

  const { type, valid: typeValid } = parseTransactionType(params.get("type"));
  if (!typeValid) {
    errors.push("INVALID_TYPE");
  }

  const autosave = parseBoolFlag(params.get("autosave"));

  // Para autosave exigimos importe válido y comercio no vacío; para pre-rellenar el modal basta con no tener errores fatales
  const canAutosave = autosave && amountCents !== null && merchant.length > 0 && typeValid;
  const valid = errors.length === 0 && (autosave ? canAutosave : true);
  if (autosave && amountCents === null && !errors.includes("INVALID_AMOUNT")) {
    errors.push("MISSING_AMOUNT");
  }
  if (autosave && merchant.length === 0) {
    errors.push("MISSING_MERCHANT");
  }

  return {
    isShortcut: true,
    valid,
    canAutosave,
    amountCents,
    merchant,
    type,
    note,
    autosave,
    errors
  };
}
