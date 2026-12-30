/**
 * Lógica pura del gráfico Donut y porciones de gasto por categoría.
 * 100% aritmética entera (céntimos enteros seguros + BigInt interno), cero coma flotante.
 * Paridad exacta con DonutChartLogic.kt y DashboardViewModel.buildCategoryExpenseSlices.
 */

import { assertSafeCents, safeAddCents } from "./money.js";

export const TOTAL_PERMILLE = 1000;

/**
 * Calcula (numerator * scale) / denominator con redondeo half-up exclusivamente en aritmética entera BigInt.
 */
function safeScaledRatio(numerator, denominator, scale, roundHalfUp = true) {
  if (denominator <= 0 || numerator <= 0) return 0;
  const n = BigInt(numerator);
  const d = BigInt(denominator);
  const s = BigInt(scale);
  const prod = n * s;
  const result = roundHalfUp ? (prod + d / 2n) / d : prod / d;
  if (result < 0n) return 0;
  if (result > s) return Number(s);
  return Number(result);
}

function entriesFromMapOrObject(mapOrObj) {
  if (!mapOrObj) return [];
  if (mapOrObj instanceof Map) {
    return Array.from(mapOrObj.entries());
  }
  return Object.entries(mapOrObj).map(([k, v]) => [Number(k), v]);
}

function lookupCategory(categoryById, rawCategoryId) {
  if (!categoryById) return null;
  if (categoryById instanceof Map) {
    return categoryById.get(rawCategoryId) ?? null;
  }
  return categoryById[rawCategoryId] ?? null;
}

/**
 * Construye las porciones de gasto por categoría agrupando por `resolvedCategory.id`
 * (sin IDs duplicados incluso si varias categorías huérfanas caen en `fallbackCategory`).
 *
 * @param {Map<number, number> | Record<string, number>} expenseByCategoryCents
 * @param {number} totalExpenseCents
 * @param {Map<number, object> | Record<string, object>} categoryById
 * @param {object} fallbackCategory
 */
export function buildCategoryExpenseSlices(
  expenseByCategoryCents,
  totalExpenseCents,
  categoryById,
  fallbackCategory
) {
  assertSafeCents(totalExpenseCents, "totalExpenseCents");
  const entries = entriesFromMapOrObject(expenseByCategoryCents);
  if (totalExpenseCents <= 0 || entries.length === 0) return [];

  const mergedAmountsByCategoryId = new Map();
  const resolvedCategoryById = new Map();

  for (const [rawCategoryId, amountCents] of entries) {
    assertSafeCents(amountCents, "amountCents");
    if (amountCents <= 0) continue;
    const resolvedCategory = lookupCategory(categoryById, rawCategoryId) ?? fallbackCategory;
    if (!resolvedCategory) continue;
    const resolvedId = resolvedCategory.id;
    const prev = mergedAmountsByCategoryId.get(resolvedId) ?? 0;
    mergedAmountsByCategoryId.set(resolvedId, safeAddCents(prev, amountCents));
    if (!resolvedCategoryById.has(resolvedId)) {
      resolvedCategoryById.set(resolvedId, resolvedCategory);
    }
  }

  if (mergedAmountsByCategoryId.size === 0) return [];

  return Array.from(mergedAmountsByCategoryId.entries())
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0] - b[0];
    })
    .map(([resolvedId, amountCents]) => ({
      category: resolvedCategoryById.get(resolvedId),
      amountCents,
      percentageInt: safeScaledRatio(amountCents, totalExpenseCents, 100, true),
      permilleInt: safeScaledRatio(amountCents, totalExpenseCents, 1000, true)
    }));
}

/**
 * Convierte slices con gasto > 0 en segmentos contiguos cuya suma de `sweepPermille` es
 * exactamente `1000` (método de restos mayores / Hamilton en aritmética entera BigInt).
 */
export function buildDonutSegments(slices) {
  if (!Array.isArray(slices) || slices.length === 0) return [];
  const valid = slices.filter((s) => s && Number.isSafeInteger(s.amountCents) && s.amountCents > 0);
  if (valid.length === 0) return [];

  if (valid.length === 1) {
    return [
      {
        slice: valid[0],
        startPermille: 0,
        sweepPermille: TOTAL_PERMILLE,
        endPermille: TOTAL_PERMILLE
      }
    ];
  }

  const count = valid.length;
  const amounts = valid.map((s) => BigInt(s.amountCents));
  let total = 0n;
  for (const a of amounts) total += a;
  if (total <= 0n) return [];

  const totalPermilleBig = BigInt(TOTAL_PERMILLE);
  const spans = new Array(count).fill(0);
  const remainders = new Array(count).fill(0n);
  let assignedSum = 0;

  for (let i = 0; i < count; i++) {
    const numerator = amounts[i] * totalPermilleBig;
    const quotient = Number(numerator / total);
    spans[i] = quotient;
    remainders[i] = numerator % total;
    assignedSum += quotient;
  }

  // Distribuir las milésimas restantes a las categorías con mayor resto (método de Hamilton)
  const missing = TOTAL_PERMILLE - assignedSum;
  if (missing > 0) {
    const indices = Array.from({ length: count }, (_, idx) => idx);
    indices.sort((a, b) => {
      if (remainders[b] !== remainders[a]) {
        return remainders[b] > remainders[a] ? 1 : -1;
      }
      if (amounts[b] !== amounts[a]) {
        return amounts[b] > amounts[a] ? 1 : -1;
      }
      return a - b;
    });
    const limit = Math.min(missing, count);
    for (let k = 0; k < limit; k++) {
      spans[indices[k]] += 1;
    }
  }

  // Garantizar al menos 1 permille visible por cada categoría con gasto > 0 (si caben <= 1000)
  if (count <= TOTAL_PERMILLE) {
    for (let i = 0; i < count; i++) {
      if (spans[i] === 0) {
        let donorIndex = -1;
        let maxSpan = 1;
        for (let j = 0; j < count; j++) {
          if (spans[j] > maxSpan) {
            maxSpan = spans[j];
            donorIndex = j;
          }
        }
        if (donorIndex !== -1) {
          spans[i] = 1;
          spans[donorIndex] -= 1;
        }
      }
    }
  }

  const result = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const sweepPermille = i === count - 1
      ? Math.max(0, TOTAL_PERMILLE - cursor)
      : spans[i];
    result.push({
      slice: valid[i],
      startPermille: cursor,
      sweepPermille,
      endPermille: cursor + sweepPermille
    });
    cursor += sweepPermille;
  }

  return result;
}

/**
 * Alterna la selección de categoría: volver a tocar la seleccionada deselecciona (null).
 */
export function toggleCategorySelection(currentSelectedId, clickedCategoryId) {
  return currentSelectedId === clickedCategoryId ? null : clickedCategoryId;
}

/**
 * Devuelve la porción seleccionada si existe y tiene `amountCents > 0`; si no, `null`.
 */
export function resolveSelectedSlice(slices, selectedCategoryId) {
  if (selectedCategoryId === null || selectedCategoryId === undefined) return null;
  if (!Array.isArray(slices)) return null;
  return slices.find((s) => s.category && s.category.id === selectedCategoryId && s.amountCents > 0) ?? null;
}

/**
 * Localiza el índice del segmento que contiene `targetPermille` en [0, 999].
 */
export function findSliceIndexAtPermille(segments, targetPermille) {
  if (!Array.isArray(segments) || segments.length === 0) return null;
  if (!Number.isInteger(targetPermille) || targetPermille < 0 || targetPermille >= TOTAL_PERMILLE) {
    return null;
  }
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (targetPermille >= seg.startPermille && targetPermille < seg.endPermille) {
      return i;
    }
  }
  return null;
}
