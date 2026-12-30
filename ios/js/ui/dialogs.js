/**
 * Diálogos interactivos reutilizables y gestor de pila de modales de ZeroShock iOS:
 * - ConfirmDialog
 * - CreateCategoryDialog
 * - QuickCategoryDialog (con recategorización retroactiva y + Nueva)
 * - QuickAmountDialog
 * - MonthYearPickerDialog (cuadrícula 12 meses con puntos de actividad + < YYYY >)
 * - DayOfMonthPickerDialog (cuadrícula rápida 1..31 para recurrentes)
 */

import {
  SELECTABLE_COLORS,
  SELECTABLE_ICONS,
  colorHexToCss
} from "../domain/defaultCategories.js";
import { formatCentsPlain, parseEurosToCents } from "../domain/money.js";
import { isLearnableMerchant } from "../domain/merchantNormalizer.js";
import { CategoryError, CategoryErrorReason } from "../data/repository.js";
import {
  formatShortMonthName,
  localizeCategoryName,
  localizeMerchant
} from "../i18n/i18n.js";
import { escapeHtml } from "./dom.js";
import { iconSvg } from "./icons.js";

const modalStack = [];

function getModalRoot() {
  return document.getElementById("modal-root");
}

function syncBodyScrollLock() {
  if (typeof document === "undefined" || !document.body) return;
  document.body.classList.toggle("modal-open", modalStack.length > 0);
}

/**
 * Monta una capa modal apilable (soporta diálogos anidados como + Nueva o Confirmación).
 */
export function mountOverlay({ html, sheet = false, onClose = null, closeOnBackdrop = true }) {
  const root = getModalRoot();
  if (!root) return { backdrop: null, close: () => {} };

  const backdrop = document.createElement("div");
  backdrop.className = `modal-backdrop ${sheet ? "is-sheet" : "is-dialog"}`;
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.innerHTML = html;

  let closed = false;
  const close = (result) => {
    if (closed) return;
    closed = true;
    const idx = modalStack.findIndex((entry) => entry.backdrop === backdrop);
    if (idx !== -1) modalStack.splice(idx, 1);
    document.removeEventListener("keydown", onKeyDown);
    backdrop.remove();
    syncBodyScrollLock();
    if (typeof onClose === "function") {
      onClose(result);
    }
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape" && modalStack.length > 0 && modalStack[modalStack.length - 1].backdrop === backdrop) {
      event.preventDefault();
      close(null);
    }
  };

  if (closeOnBackdrop) {
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) {
        close(null);
      }
    });
  }

  root.appendChild(backdrop);
  modalStack.push({ backdrop, close });
  document.addEventListener("keydown", onKeyDown);
  syncBodyScrollLock();

  return { backdrop, close };
}

export function closeAllModals() {
  while (modalStack.length > 0) {
    const top = modalStack[modalStack.length - 1];
    top.close(null);
  }
}

export function openConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
  t
}) {
  return new Promise((resolve) => {
    const { backdrop, close } = mountOverlay({
      sheet: false,
      onClose: (val) => resolve(Boolean(val)),
      html: `
        <div class="dialog-card">
          <h3 class="dialog-title">${escapeHtml(title)}</h3>
          <p class="dialog-message">${escapeHtml(message)}</p>
          <div class="dialog-actions">
            <button type="button" class="btn btn-ghost" data-dialog-cancel>
              ${escapeHtml(cancelLabel ?? t("action_cancel"))}
            </button>
            <button type="button" class="btn ${destructive ? "btn-danger" : "btn-primary"}" data-dialog-confirm>
              ${escapeHtml(confirmLabel ?? t("action_confirm"))}
            </button>
          </div>
        </div>
      `
    });
    if (!backdrop) {
      resolve(false);
      return;
    }
    backdrop.querySelector("[data-dialog-cancel]")?.addEventListener("click", () => close(false));
    backdrop.querySelector("[data-dialog-confirm]")?.addEventListener("click", () => close(true));
  });
}

export function openCreateCategoryDialog({ repository, t }) {
  return new Promise((resolve) => {
    let selectedIcon = SELECTABLE_ICONS[0];
    let selectedColor = SELECTABLE_COLORS[4]; // Azul por defecto

    const renderIconButtons = () =>
      SELECTABLE_ICONS.map(
        (icon) => `
          <button
            type="button"
            class="icon-pick-btn ${icon === selectedIcon ? "is-selected" : ""}"
            data-pick-icon="${escapeHtml(icon)}"
            aria-label="${escapeHtml(icon)}"
            aria-pressed="${icon === selectedIcon ? "true" : "false"}"
          >
            ${iconSvg(icon, 20)}
          </button>
        `
      ).join("");

    const renderColorButtons = () =>
      SELECTABLE_COLORS.map((colorHex) => {
        const css = colorHexToCss(colorHex);
        const isSelected = colorHex === selectedColor;
        return `
          <button
            type="button"
            class="color-dot-btn ${isSelected ? "is-selected" : ""}"
            data-pick-color="${colorHex}"
            style="background:${css}"
            aria-label="${css}"
            aria-pressed="${isSelected ? "true" : "false"}"
          >
            ${isSelected ? iconSvg("check", 14) : ""}
          </button>
        `;
      }).join("");

    const { backdrop, close } = mountOverlay({
      sheet: true,
      onClose: (val) => resolve(val ?? null),
      html: `
        <div class="sheet-card">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="sheet-title">${escapeHtml(t("create_cat_title"))}</h3>
            <button type="button" class="icon-btn" data-close aria-label="${escapeHtml(t("action_close"))}">
              ${iconSvg("close", 20)}
            </button>
          </div>
          <div class="sheet-body">
            <div class="form-group">
              <label class="form-label" for="new-cat-name">${escapeHtml(t("create_cat_name"))}</label>
              <input
                id="new-cat-name"
                type="text"
                class="text-input"
                maxlength="40"
                autocomplete="off"
                placeholder="${escapeHtml(t("create_cat_name_placeholder"))}"
              >
              <p class="form-error" data-cat-error hidden></p>
            </div>

            <div class="form-group">
              <span class="form-label">${escapeHtml(t("create_cat_icon"))}</span>
              <div class="icon-pick-grid" data-icon-grid>${renderIconButtons()}</div>
            </div>

            <div class="form-group">
              <span class="form-label">${escapeHtml(t("create_cat_color"))}</span>
              <div class="color-dot-grid" data-color-grid>${renderColorButtons()}</div>
            </div>
          </div>
          <div class="sheet-footer">
            <button type="button" class="btn btn-ghost" data-close>${escapeHtml(t("action_cancel"))}</button>
            <button type="button" class="btn btn-primary" data-submit-cat>${escapeHtml(t("action_create"))}</button>
          </div>
        </div>
      `
    });

    if (!backdrop) {
      resolve(null);
      return;
    }

    const nameInput = backdrop.querySelector("#new-cat-name");
    const errEl = backdrop.querySelector("[data-cat-error]");
    const iconGrid = backdrop.querySelector("[data-icon-grid]");
    const colorGrid = backdrop.querySelector("[data-color-grid]");

    const showError = (msg) => {
      if (!errEl) return;
      errEl.textContent = msg;
      errEl.hidden = !msg;
    };

    backdrop.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => close(null));
    });

    iconGrid?.addEventListener("click", (event) => {
      const btn = event.target instanceof Element ? event.target.closest("[data-pick-icon]") : null;
      if (!btn) return;
      selectedIcon = btn.getAttribute("data-pick-icon") || SELECTABLE_ICONS[0];
      iconGrid.innerHTML = renderIconButtons();
    });

    colorGrid?.addEventListener("click", (event) => {
      const btn = event.target instanceof Element ? event.target.closest("[data-pick-color]") : null;
      if (!btn) return;
      selectedColor = Number.parseInt(btn.getAttribute("data-pick-color") || "", 10);
      colorGrid.innerHTML = renderColorButtons();
    });

    const submit = async () => {
      showError("");
      try {
        const created = await repository.createCustomCategory({
          name: nameInput?.value ?? "",
          iconName: selectedIcon,
          colorHex: selectedColor
        });
        close(created);
      } catch (err) {
        if (err instanceof CategoryError) {
          if (err.reason === CategoryErrorReason.EMPTY_NAME) {
            showError(t("err_cat_empty"));
          } else if (err.reason === CategoryErrorReason.INVALID_NAME) {
            showError(t("err_cat_invalid"));
          } else if (err.reason === CategoryErrorReason.DUPLICATE_NAME) {
            showError(t("err_cat_duplicate", err.categoryName ?? nameInput?.value ?? ""));
          } else {
            showError(err.message);
          }
        } else {
          showError(t("err_cat_invalid"));
        }
      }
    };

    backdrop.querySelector("[data-submit-cat]")?.addEventListener("click", submit);
    nameInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    });
    setTimeout(() => nameInput?.focus(), 60);
  });
}

export function openQuickCategoryDialog({ transaction, categories, repository, t }) {
  return new Promise((resolve) => {
    const learnable = isLearnableMerchant(transaction.merchant);
    const displayMerchant = localizeMerchant(transaction.merchant, t);
    let currentCats = [...categories];
    let rememberRule = learnable;

    const renderCategoryList = () =>
      currentCats
        .map((cat) => {
          const css = colorHexToCss(cat.colorHex);
          const isCurrent = cat.id === transaction.categoryId;
          return `
            <button
              type="button"
              class="quick-cat-item ${isCurrent ? "is-selected" : ""}"
              data-select-cat="${cat.id}"
            >
              <span class="cat-badge" style="background:${css}22;color:${css}">
                ${iconSvg(cat.iconName, 18)}
              </span>
              <span class="quick-cat-name">${escapeHtml(localizeCategoryName(cat, t))}</span>
              ${isCurrent ? `<span class="quick-cat-check">${iconSvg("check", 18)}</span>` : ""}
            </button>
          `;
        })
        .join("");

    const { backdrop, close } = mountOverlay({
      sheet: true,
      onClose: (val) => resolve(val ?? null),
      html: `
        <div class="sheet-card">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div>
              <h3 class="sheet-title">${escapeHtml(t("quick_cat_title"))}</h3>
              <p class="sheet-subtitle">${escapeHtml(displayMerchant)}</p>
            </div>
            <button type="button" class="icon-btn" data-close aria-label="${escapeHtml(t("action_close"))}">
              ${iconSvg("close", 20)}
            </button>
          </div>
          <div class="sheet-body">
            ${
              learnable
                ? `
                  <label class="checkbox-row">
                    <input type="checkbox" id="quick-cat-remember" checked>
                    <span>${escapeHtml(t("quick_cat_remember", displayMerchant))}</span>
                  </label>
                `
                : ""
            }
            <div class="quick-cat-list" data-cat-list>
              ${renderCategoryList()}
            </div>
          </div>
          <div class="sheet-footer">
            <button type="button" class="btn btn-secondary" data-new-cat>
              ${escapeHtml(t("action_new_category"))}
            </button>
            <button type="button" class="btn btn-ghost" data-close>
              ${escapeHtml(t("action_cancel"))}
            </button>
          </div>
        </div>
      `
    });

    if (!backdrop) {
      resolve(null);
      return;
    }

    const rememberCb = backdrop.querySelector("#quick-cat-remember");
    rememberCb?.addEventListener("change", () => {
      rememberRule = Boolean(rememberCb.checked);
    });

    backdrop.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => close(null));
    });

    const applySelection = async (categoryId) => {
      await repository.updateTransaction({
        ...transaction,
        categoryId
      });
      let recategorizedCount = 0;
      if (rememberRule && learnable) {
        recategorizedCount = await repository.saveMerchantRuleAndRecategorizeExisting({
          merchantPattern: transaction.merchant,
          categoryId,
          type: transaction.type,
          excludeTransactionId: transaction.id
        });
      }
      close({ categoryId, recategorizedCount, merchant: displayMerchant });
    };

    const catList = backdrop.querySelector("[data-cat-list]");
    catList?.addEventListener("click", (event) => {
      const btn = event.target instanceof Element ? event.target.closest("[data-select-cat]") : null;
      if (!btn) return;
      const catId = Number.parseInt(btn.getAttribute("data-select-cat") || "", 10);
      if (Number.isSafeInteger(catId)) {
        applySelection(catId);
      }
    });

    backdrop.querySelector("[data-new-cat]")?.addEventListener("click", async () => {
      const created = await openCreateCategoryDialog({ repository, t });
      if (created) {
        currentCats = await repository.getAllCategories();
        await applySelection(created.id);
      }
    });
  });
}

export function openQuickAmountDialog({ transaction, t }) {
  return new Promise((resolve) => {
    const displayMerchant = localizeMerchant(transaction.merchant, t);
    const initialValue = formatCentsPlain(transaction.amountCents);

    const { backdrop, close } = mountOverlay({
      sheet: false,
      onClose: (val) => resolve(val ?? null),
      html: `
        <div class="dialog-card">
          <h3 class="dialog-title">${escapeHtml(t("quick_amount_title"))}</h3>
          <p class="dialog-subtitle">${escapeHtml(displayMerchant)}</p>
          <div class="amount-input-wrap is-compact">
            <input
              id="quick-amount-input"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              class="amount-input tnum"
              value="${escapeHtml(initialValue)}"
              placeholder="${escapeHtml(t("field_amount_placeholder"))}"
            >
            <span class="amount-currency">€</span>
          </div>
          <p class="form-error" data-amount-error hidden></p>
          <div class="dialog-actions">
            <button type="button" class="btn btn-ghost" data-close>${escapeHtml(t("action_cancel"))}</button>
            <button type="button" class="btn btn-primary" data-save>${escapeHtml(t("action_save"))}</button>
          </div>
        </div>
      `
    });

    if (!backdrop) {
      resolve(null);
      return;
    }

    const input = backdrop.querySelector("#quick-amount-input");
    const errEl = backdrop.querySelector("[data-amount-error]");

    const submit = () => {
      const cents = parseEurosToCents(input?.value ?? "");
      if (cents === null) {
        if (errEl) {
          errEl.textContent = t("err_invalid_amount");
          errEl.hidden = false;
        }
        return;
      }
      close(cents);
    };

    backdrop.querySelector("[data-close]")?.addEventListener("click", () => close(null));
    backdrop.querySelector("[data-save]")?.addEventListener("click", submit);
    input?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    });
    setTimeout(() => {
      input?.focus();
      input?.select();
    }, 60);
  });
}

export function openMonthYearPickerDialog({ year, month, activeMonthsByYear, t }) {
  return new Promise((resolve) => {
    let viewYear = year;

    const renderGrid = () => {
      const activeSet = activeMonthsByYear.get(viewYear) ?? new Set();
      const cells = [];
      for (let m = 1; m <= 12; m++) {
        const isCurrent = viewYear === year && m === month;
        const hasActivity = activeSet.has(m);
        cells.push(`
          <button
            type="button"
            class="month-cell ${isCurrent ? "is-selected" : ""}"
            data-pick-month="${m}"
          >
            <span class="month-cell-label">${escapeHtml(formatShortMonthName(viewYear, m, t.locale))}</span>
            <span class="month-cell-dot ${hasActivity ? "is-active" : ""}" aria-hidden="true"></span>
          </button>
        `);
      }
      return cells.join("");
    };

    const { backdrop, close } = mountOverlay({
      sheet: false,
      onClose: (val) => resolve(val ?? null),
      html: `
        <div class="dialog-card picker-dialog">
          <div class="picker-year-header">
            <button type="button" class="icon-btn" data-year-prev aria-label="${escapeHtml(t("period_prev_year"))}">
              ${iconSvg("chevron_left", 22)}
            </button>
            <span class="picker-year-label tnum" data-year-label>${escapeHtml(String(viewYear))}</span>
            <button type="button" class="icon-btn" data-year-next aria-label="${escapeHtml(t("period_next_year"))}">
              ${iconSvg("chevron_right", 22)}
            </button>
          </div>
          <div class="month-grid" data-month-grid>
            ${renderGrid()}
          </div>
          <div class="picker-legend">
            <span class="month-cell-dot is-active"></span>
            <span>${escapeHtml(t("period_has_activity"))}</span>
          </div>
        </div>
      `
    });

    if (!backdrop) {
      resolve(null);
      return;
    }

    const yearLabel = backdrop.querySelector("[data-year-label]");
    const grid = backdrop.querySelector("[data-month-grid]");

    const rerender = () => {
      if (yearLabel) yearLabel.textContent = String(viewYear);
      if (grid) grid.innerHTML = renderGrid();
    };

    backdrop.querySelector("[data-year-prev]")?.addEventListener("click", () => {
      viewYear -= 1;
      rerender();
    });
    backdrop.querySelector("[data-year-next]")?.addEventListener("click", () => {
      viewYear += 1;
      rerender();
    });
    grid?.addEventListener("click", (event) => {
      const btn = event.target instanceof Element ? event.target.closest("[data-pick-month]") : null;
      if (!btn) return;
      const pickedMonth = Number.parseInt(btn.getAttribute("data-pick-month") || "", 10);
      if (pickedMonth >= 1 && pickedMonth <= 12) {
        close({ year: viewYear, month: pickedMonth });
      }
    });
  });
}

export function openDayOfMonthPickerDialog({ dayOfMonth, t }) {
  return new Promise((resolve) => {
    const cells = [];
    for (let d = 1; d <= 31; d++) {
      cells.push(`
        <button
          type="button"
          class="day-cell tnum ${d === dayOfMonth ? "is-selected" : ""}"
          data-pick-day="${d}"
        >
          ${d}
        </button>
      `);
    }

    const { backdrop, close } = mountOverlay({
      sheet: false,
      onClose: (val) => resolve(val ?? null),
      html: `
        <div class="dialog-card picker-dialog">
          <h3 class="dialog-title">${escapeHtml(t("recurring_day_picker_title"))}</h3>
          <div class="day-grid" data-day-grid>
            ${cells.join("")}
          </div>
          <div class="dialog-actions">
            <button type="button" class="btn btn-ghost" data-close>${escapeHtml(t("action_cancel"))}</button>
          </div>
        </div>
      `
    });

    if (!backdrop) {
      resolve(null);
      return;
    }

    backdrop.querySelector("[data-close]")?.addEventListener("click", () => close(null));
    backdrop.querySelector("[data-day-grid]")?.addEventListener("click", (event) => {
      const btn = event.target instanceof Element ? event.target.closest("[data-pick-day]") : null;
      if (!btn) return;
      const picked = Number.parseInt(btn.getAttribute("data-pick-day") || "", 10);
      if (picked >= 1 && picked <= 31) {
        close(picked);
      }
    });
  });
}
