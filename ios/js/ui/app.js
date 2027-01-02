/**
 * Punto de entrada y controlador principal de ZeroShock iOS PWA.
 * 100% local y offline (IndexedDB + localStorage + Service Worker).
 */

import { IndexedDbStore } from "../data/db.js";
import { PreferencesStore } from "../data/preferences.js";
import { ZeroShockRepository } from "../data/repository.js";
import {
  OTHER_CATEGORY,
  ID_OTHER
} from "../domain/defaultCategories.js";
import { applyPreset, DEFAULT_APPEARANCE } from "../domain/appearance.js";
import { BackupError, BackupErrorReason } from "../domain/backupCodec.js";
import {
  buildCategoryExpenseSlices,
  resolveSelectedSlice,
  toggleCategorySelection
} from "../domain/donutLogic.js";
import { formatCentsToEuros, resolveMonthRollover } from "../domain/money.js";
import { parseShortcutParams } from "../domain/shortcutParser.js";
import {
  buildCsvLabels,
  createTranslator,
  localizeCategoryName,
  localizeMerchant
} from "../i18n/i18n.js";
import {
  buildShortcutTemplateUrl,
  copyTextToClipboard,
  downloadTextFile,
  escapeHtml
} from "./dom.js";
import { iconSvg } from "./icons.js";
import { ThemeManager } from "./themeManager.js";
import {
  openConfirmDialog,
  openCreateCategoryDialog,
  openMonthYearPickerDialog,
  openQuickAmountDialog,
  openQuickCategoryDialog
} from "./dialogs.js";
import { openTransactionModal } from "./transactionModal.js";
import { renderDashboardView } from "./dashboardView.js";
import { renderChartsView } from "./chartsView.js";
import { renderSettingsView } from "./settingsView.js";
import { renderAppearanceView } from "./appearanceView.js";

const nowInit = new Date();
let lastObservedYear = nowInit.getFullYear();
let lastObservedMonth = nowInit.getMonth() + 1;
let isHandlingResume = false;

const store = new IndexedDbStore();
const preferences = new PreferencesStore();
const repository = new ZeroShockRepository(store, preferences);

const state = {
  activeTab: "home", // "home" | "charts" | "settings"
  subView: null, // null | "appearance"
  year: nowInit.getFullYear(),
  month: nowInit.getMonth() + 1,
  periodMode: "monthly", // "monthly" | "annual"
  selectedChartCategoryId: null,
  csvExportMonthKey: `${nowInit.getFullYear()}-${String(nowInit.getMonth() + 1).padStart(2, "0")}`,

  languagePref: preferences.getLanguage(),
  appearance: preferences.getAppearance(),
  balanceDisplayMode: preferences.getBalanceDisplayMode(),
  themeTokens: null,

  categories: [],
  categoryById: new Map(),
  allTransactions: [],
  periodTransactions: [],
  merchantRules: [],
  recurringExpenses: [],
  activeMonthsByYear: new Map(),
  monthlySummary: {
    totalIncomeCents: 0,
    totalExpenseCents: 0,
    netBalanceCents: 0,
    expenseByCategoryCents: new Map(),
    incomeByCategoryCents: new Map(),
    transactionCount: 0
  },
  annualSummary: {
    year: nowInit.getFullYear(),
    totalIncomeCents: 0,
    totalExpenseCents: 0,
    netBalanceCents: 0,
    expenseByCategoryCents: new Map(),
    incomeByCategoryCents: new Map(),
    monthlyBreakdown: [],
    transactionCount: 0
  },
  cumulativeBalanceCents: 0,
  categorySlices: []
};

let t = createTranslator(state.languagePref);
let toastTimer = null;

const themeManager = new ThemeManager((tokens) => {
  state.themeTokens = tokens;
  render();
});

function showToast(message, variant = "default") {
  const root = document.getElementById("toast-root");
  if (!root || !message) return;
  if (toastTimer) clearTimeout(toastTimer);
  root.innerHTML = `<div class="toast is-${escapeHtml(variant)}">${escapeHtml(message)}</div>`;
  toastTimer = setTimeout(() => {
    root.innerHTML = "";
    toastTimer = null;
  }, 3400);
}

function showRecategorizedToast(count, merchantDisplay) {
  if (count === 1) {
    showToast(t("toast_recategorized_one", merchantDisplay));
  } else if (count > 1) {
    showToast(t("toast_recategorized_other", count, merchantDisplay));
  }
}

function updateDocumentLanguage() {
  t = createTranslator(state.languagePref);
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = t.lang;
  }
}

function buildActiveMonthsMap(allTransactions) {
  const map = new Map();
  for (const tx of allTransactions) {
    const d = new Date(tx.timestampMillis);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    let set = map.get(y);
    if (!set) {
      set = new Set();
      map.set(y, set);
    }
    set.add(m);
  }
  return map;
}

async function refreshData() {
  const [
    categories,
    allTransactions,
    merchantRules,
    recurringExpenses,
    monthlySummary,
    annualSummary
  ] = await Promise.all([
    repository.getAllCategories(),
    repository.getAllTransactions(),
    repository.getAllMerchantRules(),
    repository.getAllRecurringExpenses(),
    repository.getMonthlySummary(state.year, state.month),
    repository.getAnnualSummary(state.year)
  ]);

  const periodTransactions =
    state.periodMode === "monthly"
      ? await repository.getTransactionsForMonth(state.year, state.month)
      : await repository.getTransactionsForYear(state.year);

  const cumulativeBalanceCents =
    state.periodMode === "monthly"
      ? await repository.getCumulativeBalanceForMonth(state.year, state.month)
      : await repository.getCumulativeBalanceForYear(state.year);

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const fallbackOther = categoryById.get(ID_OTHER) ?? OTHER_CATEGORY;
  const activeSummary = state.periodMode === "monthly" ? monthlySummary : annualSummary;

  const categorySlices = buildCategoryExpenseSlices(
    activeSummary.expenseByCategoryCents,
    activeSummary.totalExpenseCents,
    categoryById,
    fallbackOther
  );

  // Limpia automáticamente la selección del Donut si la categoría quedó vacía
  if (
    state.selectedChartCategoryId !== null &&
    resolveSelectedSlice(categorySlices, state.selectedChartCategoryId) === null
  ) {
    state.selectedChartCategoryId = null;
  }

  state.categories = categories;
  state.categoryById = categoryById;
  state.allTransactions = allTransactions;
  state.periodTransactions = periodTransactions;
  state.merchantRules = merchantRules;
  state.recurringExpenses = recurringExpenses;
  state.activeMonthsByYear = buildActiveMonthsMap(allTransactions);
  state.monthlySummary = monthlySummary;
  state.annualSummary = annualSummary;
  state.cumulativeBalanceCents = cumulativeBalanceCents;
  state.categorySlices = categorySlices;
}

function renderBottomNav() {
  const tabs = [
    { id: "home", icon: "nav_home", label: t("nav_home") },
    { id: "charts", icon: "nav_charts", label: t("nav_charts") },
    { id: "settings", icon: "nav_settings", label: t("nav_settings") }
  ];

  return `
    <nav class="bottom-nav" aria-label="${escapeHtml(t("nav_aria_label"))}">
      ${tabs
        .map((tab) => {
          const isActive = state.activeTab === tab.id;
          return `
            <button
              type="button"
              class="bottom-nav-item ${isActive ? "is-active" : ""}"
              data-action="switch-tab"
              data-tab="${tab.id}"
              aria-current="${isActive ? "page" : "false"}"
            >
              <span class="bottom-nav-pill">${iconSvg(tab.icon, 22)}</span>
              <span class="bottom-nav-label">${escapeHtml(tab.label)}</span>
            </button>
          `;
        })
        .join("")}
    </nav>
  `;
}

function render({ preserveScroll = false } = {}) {
  const appEl = document.getElementById("app");
  if (!appEl) return;

  const prevScroll = preserveScroll ? window.scrollY : 0;

  let contentHtml = "";
  let showNav = true;

  if (state.subView === "appearance") {
    contentHtml = renderAppearanceView(state, t);
    showNav = false;
  } else if (state.activeTab === "charts") {
    contentHtml = renderChartsView(state, t);
  } else if (state.activeTab === "settings") {
    contentHtml = renderSettingsView(state, t);
  } else {
    contentHtml = renderDashboardView(state, t);
  }

  appEl.classList.toggle("has-bottom-nav", showNav);
  appEl.innerHTML = `${contentHtml}${showNav ? renderBottomNav() : ""}`;

  if (preserveScroll) {
    window.scrollTo(0, prevScroll);
  }
}

function defaultTimestampForCurrentView() {
  const now = new Date();
  if (state.year === now.getFullYear() && state.month === now.getMonth() + 1) {
    return now.getTime();
  }
  const day = Math.min(now.getDate(), new Date(state.year, state.month, 0).getDate());
  return new Date(state.year, state.month - 1, day, 12, 0, 0, 0).getTime();
}

function findTransactionById(txId) {
  return (
    state.periodTransactions.find((tx) => tx.id === txId) ??
    state.allTransactions.find((tx) => tx.id === txId) ??
    null
  );
}

async function handleOpenAddModal(prefill = null) {
  const result = await openTransactionModal({
    repository,
    categories: state.categories,
    merchantRules: state.merchantRules,
    t,
    prefill,
    defaultTimestampMillis: prefill ? Date.now() : defaultTimestampForCurrentView()
  });

  if (!result) {
    await refreshData();
    render({ preserveScroll: true });
    return;
  }

  await refreshData();
  render({ preserveScroll: true });

  if (result.action === "recurring_created") {
    showToast(t("toast_recurring_created", result.recurring.dayOfMonth));
  } else if (result.action === "added") {
    if (result.recategorizedCount > 0) {
      showRecategorizedToast(
        result.recategorizedCount,
        localizeMerchant(result.transaction.merchant, t)
      );
    } else {
      showToast(t("toast_tx_added"));
    }
  }
}

async function handleEditTransaction(txId) {
  const tx = findTransactionById(txId);
  if (!tx) return;

  const result = await openTransactionModal({
    repository,
    categories: state.categories,
    merchantRules: state.merchantRules,
    t,
    transaction: tx
  });

  if (!result) {
    await refreshData();
    render({ preserveScroll: true });
    return;
  }

  await refreshData();
  render({ preserveScroll: true });

  if (result.action === "deleted") {
    showToast(t("toast_tx_deleted"));
  } else if (result.action === "updated") {
    if (result.recategorizedCount > 0) {
      showRecategorizedToast(
        result.recategorizedCount,
        localizeMerchant(result.transaction.merchant, t)
      );
    } else {
      showToast(t("toast_tx_updated"));
    }
  }
}

async function handleQuickCategory(txId) {
  const tx = findTransactionById(txId);
  if (!tx) return;

  const result = await openQuickCategoryDialog({
    transaction: tx,
    categories: state.categories,
    repository,
    t
  });

  if (!result) return;
  await refreshData();
  render({ preserveScroll: true });

  if (result.recategorizedCount > 0) {
    showRecategorizedToast(result.recategorizedCount, result.merchant);
  } else {
    showToast(t("toast_tx_updated"));
  }
}

async function handleQuickAmount(txId) {
  const tx = findTransactionById(txId);
  if (!tx) return;

  const newCents = await openQuickAmountDialog({ transaction: tx, t });
  if (newCents === null || newCents === tx.amountCents) return;

  await repository.updateTransaction({
    ...tx,
    amountCents: newCents
  });
  await refreshData();
  render({ preserveScroll: true });
  showToast(t("toast_tx_updated"));
}

async function handlePeriodStep(delta) {
  if (state.periodMode === "annual") {
    state.year += delta;
  } else {
    let nextMonth = state.month + delta;
    let nextYear = state.year;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    state.year = nextYear;
    state.month = nextMonth;
  }
  await refreshData();
  render();
}

async function handleMonthPillClick() {
  if (state.periodMode === "annual") {
    // 1er clic desde anual vuelve directamente al resumen mensual
    state.periodMode = "monthly";
    await refreshData();
    render();
    return;
  }

  // 2.º clic estando en mensual abre MonthYearPickerDialog
  const picked = await openMonthYearPickerDialog({
    year: state.year,
    month: state.month,
    activeMonthsByYear: state.activeMonthsByYear,
    t
  });
  if (picked) {
    state.year = picked.year;
    state.month = picked.month;
    state.periodMode = "monthly";
    await refreshData();
    render();
  }
}

async function handleYearPillClick() {
  if (state.periodMode === "monthly") {
    state.periodMode = "annual";
    await refreshData();
    render();
    return;
  }

  const picked = await openMonthYearPickerDialog({
    year: state.year,
    month: state.month,
    activeMonthsByYear: state.activeMonthsByYear,
    t
  });
  if (picked) {
    state.year = picked.year;
    state.month = picked.month;
    state.periodMode = "monthly";
    await refreshData();
    render();
  }
}

async function handleExportCsv(scope) {
  let txs = [];
  let filename = "";

  if (scope === "month") {
    const [yStr, mStr] = (state.csvExportMonthKey || "").split("-");
    const y = Number.parseInt(yStr, 10) || state.year;
    const m = Number.parseInt(mStr, 10) || state.month;
    txs = await repository.getTransactionsForMonth(y, m);
    filename = `zeroshock_${y}-${String(m).padStart(2, "0")}.csv`;
  } else {
    txs = await repository.getAllTransactions();
    filename = `zeroshock_completo_${new Date().toISOString().slice(0, 10)}.csv`;
  }

  if (txs.length === 0) {
    showToast(t("toast_csv_empty"));
    return;
  }

  const localizedCategories = state.categories.map((cat) => ({
    ...cat,
    name: localizeCategoryName(cat, t)
  }));
  const csvContent = repository.exportCsv(txs, localizedCategories, {
    labels: buildCsvLabels(t)
  });
  downloadTextFile(filename, csvContent, "text/csv;charset=utf-8");
  showToast(t("toast_csv_exported", filename));
}

async function handleExportJson() {
  const jsonContent = await repository.exportJsonBackup();
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `zeroshock_backup_${datePart}.json`;
  downloadTextFile(filename, jsonContent, "application/json;charset=utf-8");
  showToast(t("toast_backup_exported"));
}

function mapBackupErrorMessage(err) {
  if (err instanceof BackupError) {
    switch (err.reason) {
      case BackupErrorReason.EMPTY_JSON:
        return t("err_backup_empty");
      case BackupErrorReason.TOO_LARGE:
        return t("err_backup_too_large");
      case BackupErrorReason.UNSUPPORTED_SCHEMA_VERSION:
        return t("err_backup_version");
      default:
        return t("err_backup_invalid");
    }
  }
  return t("err_backup_invalid");
}

async function handleImportJsonFile(fileInput) {
  const file = fileInput.files?.[0];
  fileInput.value = "";
  if (!file) return;

  const confirmed = await openConfirmDialog({
    title: t("backup_restore_confirm_title"),
    message: t("backup_restore_confirm_msg", file.name),
    confirmLabel: t("action_confirm"),
    destructive: true,
    t
  });
  if (!confirmed) return;

  try {
    const rawText = await file.text();
    const summary = await repository.importJsonBackup(rawText);
    state.appearance = preferences.getAppearance();
    state.balanceDisplayMode = preferences.getBalanceDisplayMode();
    state.themeTokens = themeManager.apply(state.appearance);
    await refreshData();
    render();
    showToast(
      t(
        "toast_backup_restored",
        summary.transactionsImported,
        summary.recurringExpensesImported
      )
    );
  } catch (err) {
    showToast(mapBackupErrorMessage(err), "error");
  }
}

async function handleShortcutEntryIfPresent() {
  if (typeof window === "undefined" || !window.location) return;
  const parsed = parseShortcutParams(window.location.href);
  if (!parsed.isShortcut) return;

  // Limpia los parámetros inmediatamente para evitar duplicados al recargar
  try {
    const cleanUrl = `${window.location.pathname}`;
    window.history.replaceState(null, "", cleanUrl);
  } catch {
    // Ignorar en entornos sin history API
  }

  if (parsed.autosave && parsed.canAutosave) {
    const nowMillis = Date.now();
    const isDup = await repository.isRecentDuplicate(
      parsed.amountCents,
      parsed.type,
      nowMillis
    );
    if (isDup) {
      showToast(t("toast_shortcut_duplicate"));
      return;
    }

    const categoryId = await repository.categorize(parsed.merchant, parsed.type);
    await repository.addTransaction({
      type: parsed.type,
      amountCents: parsed.amountCents,
      merchant: parsed.merchant,
      categoryId,
      timestampMillis: nowMillis,
      note: parsed.note,
      isAutomatic: true,
      sourcePackage: "ios.shortcut"
    });

    const today = new Date(nowMillis);
    state.year = today.getFullYear();
    state.month = today.getMonth() + 1;
    state.periodMode = "monthly";
    state.activeTab = "home";
    state.subView = null;

    await refreshData();
    render();
    showToast(
      t(
        "toast_shortcut_autosaved",
        parsed.merchant,
        formatCentsToEuros(parsed.amountCents)
      )
    );
    return;
  }

  if (parsed.errors.length > 0) {
    showToast(t("toast_shortcut_invalid"), "error");
  }

  const suggestedCatId =
    parsed.merchant.length > 0
      ? await repository.categorize(parsed.merchant, parsed.type)
      : undefined;

  await handleOpenAddModal({
    type: parsed.type,
    amountCents: parsed.amountCents,
    merchant: parsed.merchant,
    note: parsed.note,
    categoryId: suggestedCatId,
    fromShortcut: true
  });
}

function bindAppEvents() {
  const appEl = document.getElementById("app");
  if (!appEl) return;

  appEl.addEventListener("click", async (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
    if (!target) return;
    const action = target.getAttribute("data-action");

    switch (action) {
      case "switch-tab": {
        const nextTab = target.getAttribute("data-tab");
        if (nextTab && nextTab !== state.activeTab) {
          state.activeTab = nextTab;
          state.subView = null;
          render();
          window.scrollTo(0, 0);
        }
        break;
      }

      case "open-add":
        await handleOpenAddModal(null);
        break;

      case "period-prev":
        await handlePeriodStep(-1);
        break;

      case "period-next":
        await handlePeriodStep(1);
        break;

      case "period-month-pill":
        await handleMonthPillClick();
        break;

      case "period-year-pill":
        await handleYearPillClick();
        break;

      case "jump-month": {
        const m = Number.parseInt(target.getAttribute("data-month") || "", 10);
        if (m >= 1 && m <= 12) {
          state.month = m;
          state.periodMode = "monthly";
          await refreshData();
          render();
          window.scrollTo(0, 0);
        }
        break;
      }

      case "edit-tx": {
        const txId = Number.parseInt(target.getAttribute("data-tx-id") || "", 10);
        if (Number.isSafeInteger(txId)) await handleEditTransaction(txId);
        break;
      }

      case "quick-category": {
        const txId = Number.parseInt(target.getAttribute("data-tx-id") || "", 10);
        if (Number.isSafeInteger(txId)) await handleQuickCategory(txId);
        break;
      }

      case "quick-amount": {
        const txId = Number.parseInt(target.getAttribute("data-tx-id") || "", 10);
        if (Number.isSafeInteger(txId)) await handleQuickAmount(txId);
        break;
      }

      case "donut-slice": {
        const catId = Number.parseInt(target.getAttribute("data-cat-id") || "", 10);
        if (Number.isSafeInteger(catId)) {
          state.selectedChartCategoryId = toggleCategorySelection(
            state.selectedChartCategoryId,
            catId
          );
          render({ preserveScroll: true });
        }
        break;
      }

      case "donut-clear":
        if (state.selectedChartCategoryId !== null) {
          state.selectedChartCategoryId = null;
          render({ preserveScroll: true });
        }
        break;

      case "set-language": {
        const lang = target.getAttribute("data-lang");
        if (lang && lang !== state.languagePref) {
          state.languagePref = preferences.setLanguage(lang);
          updateDocumentLanguage();
          render({ preserveScroll: true });
        }
        break;
      }

      case "open-appearance":
        state.subView = "appearance";
        render();
        window.scrollTo(0, 0);
        break;

      case "close-appearance":
        state.subView = null;
        render();
        window.scrollTo(0, 0);
        break;

      case "apply-preset": {
        const presetId = target.getAttribute("data-preset-id");
        if (presetId) {
          state.appearance = preferences.setAppearance(
            applyPreset(state.appearance, presetId)
          );
          state.themeTokens = themeManager.apply(state.appearance);
          render({ preserveScroll: true });
        }
        break;
      }

      case "set-appearance": {
        const field = target.getAttribute("data-field");
        const value = target.getAttribute("data-value");
        if (field && value && Object.prototype.hasOwnProperty.call(DEFAULT_APPEARANCE, field)) {
          state.appearance = preferences.setAppearance({
            ...state.appearance,
            [field]: value
          });
          state.themeTokens = themeManager.apply(state.appearance);
          render({ preserveScroll: true });
        }
        break;
      }

      case "reset-appearance":
        state.appearance = preferences.resetAppearance();
        state.themeTokens = themeManager.apply(state.appearance);
        render({ preserveScroll: true });
        showToast(t("toast_appearance_reset"));
        break;

      case "set-balance-mode": {
        const mode = target.getAttribute("data-mode");
        if (mode && mode !== state.balanceDisplayMode) {
          state.balanceDisplayMode = preferences.setBalanceDisplayMode(mode);
          render({ preserveScroll: true });
        }
        break;
      }

      case "delete-recurring": {
        const recId = Number.parseInt(target.getAttribute("data-recurring-id") || "", 10);
        const rec = state.recurringExpenses.find((r) => r.id === recId);
        if (!rec) break;
        const confirmed = await openConfirmDialog({
          title: t("recurring_delete_confirm_title"),
          message: t("recurring_delete_confirm_msg", localizeMerchant(rec.merchant, t)),
          confirmLabel: t("action_delete"),
          destructive: true,
          t
        });
        if (confirmed) {
          await repository.deleteRecurringExpense(recId);
          await refreshData();
          render({ preserveScroll: true });
          showToast(t("toast_recurring_deleted"));
        }
        break;
      }

      case "copy-shortcut-url": {
        const url = buildShortcutTemplateUrl();
        const ok = await copyTextToClipboard(url);
        showToast(ok ? t("action_copied") : t("action_copy_failed"), ok ? "default" : "error");
        break;
      }

      case "export-csv-month":
        await handleExportCsv("month");
        break;

      case "export-csv-all":
        await handleExportCsv("all");
        break;

      case "export-json":
        await handleExportJson();
        break;

      case "settings-add-category": {
        const created = await openCreateCategoryDialog({ repository, t });
        if (created) {
          await refreshData();
          render({ preserveScroll: true });
          showToast(t("toast_cat_created", created.name));
        }
        break;
      }

      case "delete-category": {
        const catId = Number.parseInt(target.getAttribute("data-cat-id") || "", 10);
        const cat = state.categories.find((c) => c.id === catId);
        if (!cat || cat.id === ID_OTHER) break;
        const confirmed = await openConfirmDialog({
          title: t("cat_delete_confirm_title"),
          message: t("cat_delete_confirm_msg", localizeCategoryName(cat, t)),
          confirmLabel: t("action_delete"),
          destructive: true,
          t
        });
        if (confirmed) {
          await repository.deleteCategory(catId);
          await refreshData();
          render({ preserveScroll: true });
          showToast(t("toast_cat_deleted"));
        }
        break;
      }

      default:
        break;
    }
  });

  // Accesibilidad por teclado en segmentos SVG del Donut
  appEl.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const slice = event.target instanceof Element ? event.target.closest('[data-action="donut-slice"]') : null;
    if (!slice) return;
    event.preventDefault();
    const catId = Number.parseInt(slice.getAttribute("data-cat-id") || "", 10);
    if (Number.isSafeInteger(catId)) {
      state.selectedChartCategoryId = toggleCategorySelection(
        state.selectedChartCategoryId,
        catId
      );
      render({ preserveScroll: true });
    }
  });

  appEl.addEventListener("change", async (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const action = target.getAttribute("data-action");

    if (action === "toggle-recurring") {
      const recId = Number.parseInt(target.getAttribute("data-recurring-id") || "", 10);
      if (Number.isSafeInteger(recId)) {
        await repository.setRecurringExpenseActive(recId, Boolean(target.checked));
        await refreshData();
        render({ preserveScroll: true });
      }
    } else if (action === "csv-month-select") {
      state.csvExportMonthKey = target.value;
    } else if (action === "import-json-file") {
      await handleImportJsonFile(target);
    }
  });
}

async function registerServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("./sw.js");
  } catch {
    // Puede fallar en file:// o contextos no seguros; la app sigue funcionando 100% local
  }
}

async function bootstrap() {
  updateDocumentLanguage();
  state.themeTokens = themeManager.apply(state.appearance);
  bindAppEvents();

  const { generatedRecurring } = await repository.init();
  await refreshData();
  render();

  if (generatedRecurring === 1) {
    showToast(t("toast_recurring_generated_one"));
  } else if (generatedRecurring > 1) {
    showToast(t("toast_recurring_generated_other", generatedRecurring));
  }

  const handleAppResumed = async () => {
    if (isHandlingResume) return;
    isHandlingResume = true;
    try {
      const now = new Date();
      const oldMonthKey = `${lastObservedYear}-${String(lastObservedMonth).padStart(2, "0")}`;
      const rollover = resolveMonthRollover({
        selectedYear: state.year,
        selectedMonth: state.month,
        lastObservedYear,
        lastObservedMonth,
        nowYear: now.getFullYear(),
        nowMonth: now.getMonth() + 1
      });
      lastObservedYear = rollover.lastObservedYear;
      lastObservedMonth = rollover.lastObservedMonth;

      if (rollover.didAdvanceSelectedMonth) {
        state.year = rollover.selectedYear;
        state.month = rollover.selectedMonth;
        state.selectedChartCategoryId = null;
        if (state.csvExportMonthKey === oldMonthKey) {
          state.csvExportMonthKey = `${state.year}-${String(state.month).padStart(2, "0")}`;
        }
      }

      const generated = await repository.processDueRecurringExpenses(now);
      if (rollover.didAdvanceSelectedMonth || generated > 0) {
        await refreshData();
        render({ preserveScroll: !rollover.didAdvanceSelectedMonth });
        if (generated > 0) {
          showToast(
            generated === 1
              ? t("toast_recurring_generated_one")
              : t("toast_recurring_generated_other", generated)
          );
        }
      }
    } finally {
      isHandlingResume = false;
    }
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      handleAppResumed();
    }
  });
  window.addEventListener("pageshow", () => {
    handleAppResumed();
  });

  registerServiceWorker();
  await handleShortcutEntryIfPresent();
}

bootstrap();
