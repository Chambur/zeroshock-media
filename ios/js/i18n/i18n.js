/**
 * Motor i18n 100% offline para ZeroShock iOS (ES / EN / Sistema).
 * - Traduce categorías base 1..9 solo en UI sin mutar IndexedDB.
 * - Traduce comercio desconocido (UNKNOWN_MERCHANT).
 * - Formateadores de fecha/meses dinámicos con Intl.DateTimeFormat.
 */

import { ES_STRINGS } from "./es.js";
import { EN_STRINGS } from "./en.js";
import { UNKNOWN_MERCHANT, normalizeMerchant } from "../domain/merchantNormalizer.js";

const DICTIONARIES = Object.freeze({
  es: ES_STRINGS,
  en: EN_STRINGS
});

const UNKNOWN_NORMALIZED = normalizeMerchant(UNKNOWN_MERCHANT);

export function resolveLocale(langPref = "system") {
  const pref = typeof langPref === "string" ? langPref.trim().toLowerCase() : "system";
  if (pref === "es" || pref === "en") {
    return pref;
  }
  const navLang =
    typeof navigator !== "undefined" && typeof navigator.language === "string"
      ? navigator.language.toLowerCase()
      : "es";
  return navLang.startsWith("en") ? "en" : "es";
}

export function localeTag(langPref = "system") {
  return resolveLocale(langPref) === "en" ? "en-US" : "es-ES";
}

export function createTranslator(langPref = "system") {
  const lang = resolveLocale(langPref);
  const dict = DICTIONARIES[lang] ?? ES_STRINGS;

  const t = (key, ...args) => {
    const template = dict[key] ?? ES_STRINGS[key] ?? key;
    if (args.length === 0) return template;
    return template.replace(/\{(\d+)\}/g, (match, indexStr) => {
      const idx = Number.parseInt(indexStr, 10);
      return idx >= 0 && idx < args.length ? String(args[idx]) : match;
    });
  };

  t.lang = lang;
  t.locale = localeTag(lang);
  return t;
}

/**
 * Traduce el nombre de categorías base (isDefault && id 1..9) únicamente en UI,
 * manteniendo intactos los nombres/IDs en IndexedDB.
 */
export function localizeCategoryName(category, t) {
  if (!category) return t("cat_default_9");
  if (category.isDefault && Number.isInteger(category.id) && category.id >= 1 && category.id <= 9) {
    return t(`cat_default_${category.id}`);
  }
  return category.name || t("cat_default_9");
}

/**
 * Traduce "Comercio desconocido" en UI sin mutar el registro guardado.
 */
export function localizeMerchant(merchant, t) {
  if (typeof merchant !== "string" || merchant.trim().length === 0) {
    return t("unknown_merchant");
  }
  if (normalizeMerchant(merchant) === UNKNOWN_NORMALIZED) {
    return t("unknown_merchant");
  }
  return merchant;
}

function capitalize(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function formatFullMonthName(year, month, locale = "es-ES") {
  const d = new Date(year, month - 1, 15, 12, 0, 0);
  const raw = new Intl.DateTimeFormat(locale, { month: "long" }).format(d);
  return capitalize(raw);
}

export function formatMonthOnly(year, month, locale = "es-ES") {
  return formatFullMonthName(year, month, locale);
}

export function formatShortMonthName(year, month, locale = "es-ES") {
  const d = new Date(year, month - 1, 15, 12, 0, 0);
  const raw = new Intl.DateTimeFormat(locale, { month: "short" }).format(d).replace(/\.$/, "");
  return capitalize(raw);
}

export function formatMonthYear(year, month, locale = "es-ES") {
  const monthName = formatFullMonthName(year, month, locale);
  return `${monthName} ${year}`;
}

export function formatShortDate(timestampMillis, locale = "es-ES") {
  const d = new Date(timestampMillis);
  const raw = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short"
  }).format(d);
  return raw;
}

export function formatDayGroupHeader(timestampMillis, t, nowDate = new Date()) {
  const txDate = new Date(timestampMillis);
  const txKey = `${txDate.getFullYear()}-${txDate.getMonth()}-${txDate.getDate()}`;
  const todayKey = `${nowDate.getFullYear()}-${nowDate.getMonth()}-${nowDate.getDate()}`;
  if (txKey === todayKey) {
    return t("date_today");
  }
  const yesterday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  if (txKey === yesterdayKey) {
    return t("date_yesterday");
  }
  const raw = new Intl.DateTimeFormat(t.locale ?? "es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short"
  }).format(txDate);
  return capitalize(raw);
}

export function buildCsvLabels(t) {
  return {
    header: [
      t("csv_col_date"),
      t("csv_col_type"),
      t("csv_col_amount_eur"),
      t("csv_col_amount_cents"),
      t("csv_col_merchant"),
      t("csv_col_category"),
      t("csv_col_origin"),
      t("csv_col_note")
    ],
    expense: t("csv_type_expense"),
    income: t("csv_type_income"),
    automatic: t("csv_origin_auto"),
    manual: t("csv_origin_manual"),
    otherCategory: t("cat_default_9")
  };
}
