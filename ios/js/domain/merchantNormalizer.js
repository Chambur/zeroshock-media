/**
 * Normalizador unificado de nombres de comercio (idéntico a MerchantNormalizer.kt de Android).
 * Garantiza que "CANARY OIL", "Canary Oil", "canary  oil." o "*CANARY OIL*" se normalicen igual ("canary oil").
 */

export const UNKNOWN_MERCHANT = "Comercio desconocido";

const COMBINING_DIACRITICS_REGEX = /[\u0300-\u036f]+/g;
const MULTI_WHITESPACE_REGEX = /\s+/g;
const EDGE_TRIM_REGEX = /^[\s.,\-_*/:;#!?]+|[\s.,\-_*/:;#!?]+$/g;

/**
 * Normaliza un nombre de comercio aplicando:
 * 1. trim()
 * 2. Descomposición NFD y eliminación de diacríticos
 * 3. Minúsculas invariantes
 * 4. Colapso de espacios múltiples a un solo espacio
 * 5. Recorte de espacios y puntuación externa (. , - _ * / : ; # ! ?)
 */
export function normalizeMerchant(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (trimmed.length === 0) return "";
  return trimmed
    .normalize("NFD")
    .replace(COMBINING_DIACRITICS_REGEX, "")
    .toLowerCase()
    .replace(MULTI_WHITESPACE_REGEX, " ")
    .replace(EDGE_TRIM_REGEX, "");
}

const UNKNOWN_MERCHANT_NORMALIZED = normalizeMerchant(UNKNOWN_MERCHANT);

/**
 * Devuelve true si corresponde a un comercio aprendible (no vacío tras normalizar
 * y distinto de "Comercio desconocido").
 */
export function isLearnableMerchant(raw) {
  const normalized = normalizeMerchant(raw);
  return normalized.length > 0 && normalized !== UNKNOWN_MERCHANT_NORMALIZED;
}
