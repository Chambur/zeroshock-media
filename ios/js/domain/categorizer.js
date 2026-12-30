/**
 * Motor de categorización automática 100% local (paridad total con Categorizer.kt de Android).
 *
 * Orden de prioridad:
 * 1. Reglas aprendidas (MerchantRule): coincidencia exacta normalizada (más reciente gana),
 *    luego coincidencia por límites de palabra (patrón más largo y, en empate, updatedAtMillis desc).
 * 2. Diccionario de comercios españoles (word-boundary matching, ordenados de más largo a más corto).
 * 3. Fallback según tipo: ID_INCOME para "INCOME", ID_OTHER para "EXPENSE".
 */

import {
  ID_FOOD,
  ID_FUEL,
  ID_LEISURE,
  ID_HOUSING,
  ID_TRANSPORT,
  ID_HEALTH,
  ID_SHOPPING,
  ID_INCOME,
  ID_OTHER
} from "./defaultCategories.js";
import { normalizeMerchant } from "./merchantNormalizer.js";

function isAsciiAlphaNum(charCode) {
  return (
    (charCode >= 48 && charCode <= 57) || // 0-9
    (charCode >= 97 && charCode <= 122)   // a-z (texto ya en minúsculas y sin diacríticos)
  );
}

/**
 * Comprueba coincidencia por límites de palabra equivalente a `(?<![a-z0-9])pattern(?![a-z0-9])`
 * sin depender de regex lookbehind para máxima compatibilidad con todas las versiones de iOS Safari.
 */
export function matchesWholeWord(normalizedText, normalizedPattern) {
  if (!normalizedText || !normalizedPattern) return false;
  let searchFrom = 0;
  const patternLen = normalizedPattern.length;
  const textLen = normalizedText.length;

  while (searchFrom <= textLen - patternLen) {
    const idx = normalizedText.indexOf(normalizedPattern, searchFrom);
    if (idx === -1) return false;

    const beforeOk = idx === 0 || !isAsciiAlphaNum(normalizedText.charCodeAt(idx - 1));
    const afterIdx = idx + patternLen;
    const afterOk = afterIdx === textLen || !isAsciiAlphaNum(normalizedText.charCodeAt(afterIdx));

    if (beforeOk && afterOk) return true;
    searchFrom = idx + 1;
  }
  return false;
}

const RAW_DICTIONARY = [
  // Comida / Supermercado
  [ID_FOOD, [
    "uber eats", "burger king", "mcdonald's", "mcdonalds", "just eat",
    "mercadona", "lidl", "carrefour", "aldi", "dia", "alcampo",
    "hiperdino", "spar", "burger", "glovo", "consum", "eroski",
    "bonpreu", "kfc", "telepizza", "domino's", "dominos"
  ]],
  // Combustible
  [ID_FUEL, [
    "estacion de servicio", "repsol", "cepsa", "bp", "disa",
    "shell", "galp", "plenoil", "ballenoil", "moeve", "gasolinera", "e.s."
  ]],
  // Ocio
  [ID_LEISURE, [
    "prime video", "disney+", "netflix", "spotify", "cine", "steam",
    "bar", "restaurante", "cafeteria", "pub", "teatro", "concierto",
    "playstation", "xbox", "nintendo", "hbo"
  ]],
  // Vivienda / Alquiler
  [ID_HOUSING, [
    "alquiler", "hipoteca", "iberdrola", "endesa", "naturgy", "comunidad"
  ]],
  // Transporte ("uber eats" es más largo y se evalúa antes que "uber")
  [ID_TRANSPORT, [
    "renfe", "metro", "emt", "cabify", "uber", "taxi", "blablacar",
    "ouigo", "iryo", "aena", "parking"
  ]],
  // Salud
  [ID_HEALTH, [
    "farmacia", "clinica", "hospital", "dentista", "optica",
    "sanitas", "adeslas"
  ]],
  // Compras
  [ID_SHOPPING, [
    "el corte ingles", "leroy merlin", "pull&bear", "mediamarkt",
    "media markt", "amazon", "zara", "ikea", "decathlon", "primark",
    "bershka", "aliexpress"
  ]],
  // Nómina / Ingresos
  [ID_INCOME, [
    "nomina", "salario", "sueldo"
  ]]
];

const KEYWORD_DICTIONARY = Object.freeze(
  RAW_DICTIONARY
    .flatMap(([categoryId, keywords]) =>
      keywords.map((kw) => ({
        normalizedKeyword: normalizeMerchant(kw),
        categoryId
      }))
    )
    .sort((a, b) => b.normalizedKeyword.length - a.normalizedKeyword.length)
);

/**
 * Determina el ID de categoría para un comercio.
 * @param {string} merchant
 * @param {Array<{ merchantPattern: string, categoryId: number, updatedAtMillis?: number }>} [learnedRules]
 * @param {"EXPENSE" | "INCOME"} [type]
 * @returns {number}
 */
export function categorizeMerchant(merchant, learnedRules = [], type = "EXPENSE") {
  const normalizedMerchant = normalizeMerchant(merchant);

  if (normalizedMerchant.length > 0 && Array.isArray(learnedRules) && learnedRules.length > 0) {
    // 1a. Coincidencia exacta normalizada (gana la más reciente)
    let bestExact = null;
    for (const rule of learnedRules) {
      if (normalizeMerchant(rule.merchantPattern) === normalizedMerchant) {
        if (bestExact === null || (rule.updatedAtMillis ?? 0) > (bestExact.updatedAtMillis ?? 0)) {
          bestExact = rule;
        }
      }
    }
    if (bestExact !== null) {
      return bestExact.categoryId;
    }

    // 1b. Coincidencia por límites de palabra (patrón más largo y, en empate, updatedAtMillis desc)
    const normalizedRules = [];
    for (const rule of learnedRules) {
      const normalizedPattern = normalizeMerchant(rule.merchantPattern);
      if (normalizedPattern.length > 0) {
        normalizedRules.push({ normalizedPattern, rule });
      }
    }
    normalizedRules.sort((a, b) => {
      if (b.normalizedPattern.length !== a.normalizedPattern.length) {
        return b.normalizedPattern.length - a.normalizedPattern.length;
      }
      return (b.rule.updatedAtMillis ?? 0) - (a.rule.updatedAtMillis ?? 0);
    });

    for (const entry of normalizedRules) {
      if (matchesWholeWord(normalizedMerchant, entry.normalizedPattern)) {
        return entry.rule.categoryId;
      }
    }
  }

  // 2. Diccionario español ordenado de más largo a más corto
  if (normalizedMerchant.length > 0) {
    for (const entry of KEYWORD_DICTIONARY) {
      if (matchesWholeWord(normalizedMerchant, entry.normalizedKeyword)) {
        return entry.categoryId;
      }
    }
  }

  // 3. Fallback según tipo
  return type === "INCOME" ? ID_INCOME : ID_OTHER;
}

export const categorize = categorizeMerchant;
