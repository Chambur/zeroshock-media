/**
 * Modal de Alta (+ Añadir) y Edición de Movimientos de ZeroShock iOS.
 * - Segmented Gasto / Ingreso
 * - Campo protagonista Importe (€) con inputmode="decimal"
 * - Comercio con auto-sugerencia en vivo vía Categorizer (reglas aprendidas + diccionario)
 * - Chips de categoría + botón "+ Nueva"
 * - Fecha local
 * - Bloque "Repetir cada mes" disponible para Gastos e Ingresos (stepper -/+, botón "Día X" -> cuadrícula 1..31, aviso días 29-31)
 * - Nota opcional
 * - Guardar y Eliminar (en modo edición, con ConfirmDialog)
 */

import { ID_INCOME, ID_OTHER, colorHexToCss } from "../domain/defaultCategories.js";
import { formatCentsPlain, formatCentsToEuros, parseEurosToCents } from "../domain/money.js";
import { categorizeMerchant } from "../domain/categorizer.js";
import { isLearnableMerchant } from "../domain/merchantNormalizer.js";
import { MAX_DAY_OF_MONTH, MIN_DAY_OF_MONTH } from "../domain/recurringScheduler.js";
import { localizeCategoryName, localizeMerchant } from "../i18n/i18n.js";
import {
  dateInputValueToTimestamp,
  escapeHtml,
  timestampToDateInputValue
} from "./dom.js";
import { iconSvg } from "./icons.js";
import {
  mountOverlay,
  openConfirmDialog,
  openCreateCategoryDialog,
  openDayOfMonthPickerDialog
} from "./dialogs.js";

/**
 * Abre el modal de añadir/editar movimiento.
 *
 * @param {object} opts
 * @param {object} opts.repository
 * @param {Array} opts.categories
 * @param {Array} opts.merchantRules
 * @param {Function} opts.t
 * @param {object|null} [opts.transaction] Transacción existente para modo edición
 * @param {object|null} [opts.prefill] Pre-relleno desde Atajo de iOS ({ type, amountCents, merchant, note, categoryId })
 * @param {number} [opts.defaultTimestampMillis] Fecha inicial para nuevos movimientos
 */
export function openTransactionModal({
  repository,
  categories,
  merchantRules = [],
  t,
  transaction = null,
  prefill = null,
  defaultTimestampMillis = Date.now()
}) {
  return new Promise((resolve) => {
    const isEdit = Boolean(transaction);
    let currentCats = [...categories];

    let type = isEdit
      ? transaction.type
      : (prefill?.type === "INCOME" ? "INCOME" : "EXPENSE");

    const initialAmountStr = isEdit
      ? formatCentsPlain(transaction.amountCents)
      : (Number.isSafeInteger(prefill?.amountCents) && prefill.amountCents > 0
          ? formatCentsPlain(prefill.amountCents)
          : "");

    const initialMerchant = isEdit
      ? transaction.merchant
      : (prefill?.merchant ?? "");

    const initialNote = isEdit
      ? (transaction.note ?? "")
      : (prefill?.note ?? "");

    const initialTimestamp = isEdit ? transaction.timestampMillis : defaultTimestampMillis;
    const initialDateValue = timestampToDateInputValue(initialTimestamp);
    const initialDay = Math.min(MAX_DAY_OF_MONTH, Math.max(MIN_DAY_OF_MONTH, new Date(initialTimestamp).getDate()));

    let selectedCategoryId = isEdit
      ? transaction.categoryId
      : (Number.isSafeInteger(prefill?.categoryId)
          ? prefill.categoryId
          : categorizeMerchant(initialMerchant, merchantRules, type));

    let userPickedCategoryManually = isEdit;
    let isAutoSuggested = !isEdit && initialMerchant.trim().length > 0;
    let repeatMonthly = false;
    let dayOfMonth = initialDay;

    const resolveSafeCatId = (catId) => {
      if (currentCats.some((c) => c.id === catId)) return catId;
      return type === "INCOME"
        ? (currentCats.find((c) => c.id === ID_INCOME)?.id ?? ID_OTHER)
        : ID_OTHER;
    };
    selectedCategoryId = resolveSafeCatId(selectedCategoryId);

    const renderCategoryChips = () => {
      const chips = currentCats.map((cat) => {
        const css = colorHexToCss(cat.colorHex);
        const isSelected = cat.id === selectedCategoryId;
        return `
          <button
            type="button"
            class="cat-chip ${isSelected ? "is-selected" : ""}"
            data-cat-id="${cat.id}"
            style="${isSelected ? `--chip-color:${css};border-color:${css};background:${css}1F` : `--chip-color:${css}`}"
            aria-pressed="${isSelected ? "true" : "false"}"
          >
            <span class="cat-chip-icon" style="color:${css}">${iconSvg(cat.iconName, 16)}</span>
            <span>${escapeHtml(localizeCategoryName(cat, t))}</span>
          </button>
        `;
      });
      chips.push(`
        <button type="button" class="cat-chip cat-chip-new" data-add-category>
          ${escapeHtml(t("action_new_category"))}
        </button>
      `);
      return chips.join("");
    };

    const renderRecurringBody = () => {
      if (isEdit) return "";
      const isIncome = type === "INCOME";
      const descText = isIncome ? t("recurring_toggle_desc_income") : t("recurring_toggle_desc_expense");
      const dayLabel = isIncome ? t("recurring_day_label_income") : t("recurring_day_label_expense");
      return `
        <div class="recurring-card ${repeatMonthly ? "is-expanded" : ""}">
          <div class="recurring-toggle-row">
            <div class="recurring-toggle-info">
              <div class="recurring-toggle-title">
                ${iconSvg("repeat", 18)}
                <span>${escapeHtml(t("recurring_toggle_title"))}</span>
              </div>
              <p class="recurring-toggle-desc">${escapeHtml(descText)}</p>
            </div>
            <label class="ios-switch">
              <input type="checkbox" id="tx-repeat-toggle" ${repeatMonthly ? "checked" : ""}>
              <span class="ios-switch-track"></span>
            </label>
          </div>
          ${
            repeatMonthly
              ? `
                <div class="recurring-day-controls">
                  <span class="recurring-day-label">${escapeHtml(dayLabel)}</span>
                  <div class="day-stepper">
                    <button type="button" class="stepper-btn" data-day-dec aria-label="-">
                      ${iconSvg("minus", 16)}
                    </button>
                    <button type="button" class="day-pill-btn tnum" data-day-pick>
                      ${escapeHtml(t("recurring_day_button", dayOfMonth))}
                    </button>
                    <button type="button" class="stepper-btn" data-day-inc aria-label="+">
                      ${iconSvg("plus", 16)}
                    </button>
                  </div>
                </div>
                ${
                  dayOfMonth >= 29
                    ? `<p class="recurring-note">${escapeHtml(t("recurring_short_month_note"))}</p>`
                    : ""
                }
              `
              : ""
          }
        </div>
      `;
    };

    const { backdrop, close } = mountOverlay({
      sheet: true,
      onClose: (val) => resolve(val ?? null),
      html: `
        <div class="sheet-card tx-modal-sheet">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="sheet-title">${escapeHtml(isEdit ? t("tx_modal_edit_title") : t("tx_modal_add_title"))}</h3>
            <button type="button" class="icon-btn" data-close aria-label="${escapeHtml(t("action_close"))}">
              ${iconSvg("close", 20)}
            </button>
          </div>

          <form class="sheet-body tx-form" id="tx-form" novalidate>
            <div class="segmented-control" role="tablist">
              <button
                type="button"
                class="segmented-btn ${type === "EXPENSE" ? "is-active is-expense" : ""}"
                data-type="EXPENSE"
                aria-pressed="${type === "EXPENSE" ? "true" : "false"}"
              >
                ${escapeHtml(t("label_expense"))}
              </button>
              <button
                type="button"
                class="segmented-btn ${type === "INCOME" ? "is-active is-income" : ""}"
                data-type="INCOME"
                aria-pressed="${type === "INCOME" ? "true" : "false"}"
              >
                ${escapeHtml(t("label_income_singular"))}
              </button>
            </div>

            <div class="form-group amount-hero-group">
              <label class="form-label" for="tx-amount">${escapeHtml(t("field_amount"))}</label>
              <div class="amount-input-wrap">
                <input
                  id="tx-amount"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  class="amount-input tnum"
                  value="${escapeHtml(initialAmountStr)}"
                  placeholder="${escapeHtml(t("field_amount_placeholder"))}"
                >
                <span class="amount-currency">€</span>
              </div>
              <p class="form-error" data-err-amount hidden></p>
            </div>

            <div class="form-group">
              <label class="form-label" for="tx-merchant">${escapeHtml(t("field_merchant"))}</label>
              <input
                id="tx-merchant"
                type="text"
                class="text-input"
                maxlength="120"
                autocomplete="off"
                value="${escapeHtml(initialMerchant)}"
                placeholder="${escapeHtml(
                  type === "INCOME"
                    ? t("field_merchant_placeholder_income")
                    : t("field_merchant_placeholder_expense")
                )}"
              >
              <p class="form-error" data-err-merchant hidden></p>
            </div>

            <div class="form-group">
              <div class="form-label-row">
                <span class="form-label">${escapeHtml(t("field_category"))}</span>
                <span class="suggested-pill" data-suggested-badge ${isAutoSuggested ? "" : "hidden"}>
                  ${iconSvg("sparkles", 12)}
                  <span>${escapeHtml(t("field_category_suggested"))}</span>
                </span>
              </div>
              <div class="cat-chips-wrap" data-cat-chips>
                ${renderCategoryChips()}
              </div>
            </div>

            <div class="form-group" data-date-group>
              <label class="form-label" for="tx-date">${escapeHtml(t("field_date"))}</label>
              <input
                id="tx-date"
                type="date"
                class="text-input tnum"
                value="${escapeHtml(initialDateValue)}"
              >
              <p class="form-error" data-err-date hidden></p>
            </div>

            <div data-recurring-slot>
              ${renderRecurringBody()}
            </div>

            <div class="form-group">
              <label class="form-label" for="tx-note">${escapeHtml(t("field_note"))}</label>
              <input
                id="tx-note"
                type="text"
                class="text-input"
                maxlength="300"
                autocomplete="off"
                value="${escapeHtml(initialNote)}"
                placeholder="${escapeHtml(t("field_note_placeholder"))}"
              >
            </div>
          </form>

          <div class="sheet-footer ${isEdit ? "has-delete" : ""}">
            ${
              isEdit
                ? `
                  <button type="button" class="btn btn-danger-outline" data-delete-tx>
                    ${iconSvg("trash", 17)}
                    <span>${escapeHtml(t("action_delete"))}</span>
                  </button>
                `
                : ""
            }
            <button type="button" class="btn btn-primary btn-grow" data-save-tx>
              ${escapeHtml(t("action_save"))}
            </button>
          </div>
        </div>
      `
    });

    if (!backdrop) {
      resolve(null);
      return;
    }

    const amountInput = backdrop.querySelector("#tx-amount");
    const merchantInput = backdrop.querySelector("#tx-merchant");
    const dateInput = backdrop.querySelector("#tx-date");
    const dateGroup = backdrop.querySelector("[data-date-group]");
    const noteInput = backdrop.querySelector("#tx-note");
    const catChipsWrap = backdrop.querySelector("[data-cat-chips]");
    const suggestedBadge = backdrop.querySelector("[data-suggested-badge]");
    const recurringSlot = backdrop.querySelector("[data-recurring-slot]");
    const errAmount = backdrop.querySelector("[data-err-amount]");
    const errMerchant = backdrop.querySelector("[data-err-merchant]");
    const errDate = backdrop.querySelector("[data-err-date]");

    const updateSuggestedBadge = () => {
      if (suggestedBadge) suggestedBadge.hidden = !isAutoSuggested;
    };

    const refreshCatChips = () => {
      if (catChipsWrap) catChipsWrap.innerHTML = renderCategoryChips();
      updateSuggestedBadge();
    };

    const syncDateGroupVisibility = () => {
      if (dateGroup) dateGroup.hidden = !isEdit && repeatMonthly;
    };

    const refreshRecurringSlot = () => {
      if (!recurringSlot) return;
      recurringSlot.innerHTML = renderRecurringBody();
      syncDateGroupVisibility();
      bindRecurringEvents();
    };

    const bindRecurringEvents = () => {
      const toggle = recurringSlot?.querySelector("#tx-repeat-toggle");
      toggle?.addEventListener("change", () => {
        repeatMonthly = Boolean(toggle.checked);
        refreshRecurringSlot();
      });
      recurringSlot?.querySelector("[data-day-dec]")?.addEventListener("click", () => {
        dayOfMonth = dayOfMonth <= MIN_DAY_OF_MONTH ? MAX_DAY_OF_MONTH : dayOfMonth - 1;
        refreshRecurringSlot();
      });
      recurringSlot?.querySelector("[data-day-inc]")?.addEventListener("click", () => {
        dayOfMonth = dayOfMonth >= MAX_DAY_OF_MONTH ? MIN_DAY_OF_MONTH : dayOfMonth + 1;
        refreshRecurringSlot();
      });
      recurringSlot?.querySelector("[data-day-pick]")?.addEventListener("click", async () => {
        const picked = await openDayOfMonthPickerDialog({ dayOfMonth, t });
        if (picked !== null) {
          dayOfMonth = picked;
          refreshRecurringSlot();
        }
      });
    };

    bindRecurringEvents();
    syncDateGroupVisibility();

    // Type switcher
    backdrop.querySelectorAll("[data-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextType = btn.getAttribute("data-type");
        if (nextType !== "EXPENSE" && nextType !== "INCOME") return;
        type = nextType;
        backdrop.querySelectorAll("[data-type]").forEach((b) => {
          const bType = b.getAttribute("data-type");
          const active = bType === type;
          b.classList.toggle("is-active", active);
          b.classList.toggle("is-expense", active && bType === "EXPENSE");
          b.classList.toggle("is-income", active && bType === "INCOME");
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        if (merchantInput) {
          merchantInput.placeholder =
            type === "INCOME"
              ? t("field_merchant_placeholder_income")
              : t("field_merchant_placeholder_expense");
        }
        if (!userPickedCategoryManually) {
          const suggested = categorizeMerchant(merchantInput?.value ?? "", merchantRules, type);
          selectedCategoryId = resolveSafeCatId(suggested);
          isAutoSuggested = (merchantInput?.value ?? "").trim().length > 0;
          refreshCatChips();
        }
        refreshRecurringSlot();
      });
    });

    // Merchant auto-categorization while typing
    merchantInput?.addEventListener("input", () => {
      if (errMerchant) errMerchant.hidden = true;
      if (!userPickedCategoryManually) {
        const raw = merchantInput.value.trim();
        const suggested = categorizeMerchant(raw, merchantRules, type);
        selectedCategoryId = resolveSafeCatId(suggested);
        isAutoSuggested = raw.length > 0;
        refreshCatChips();
      }
    });

    amountInput?.addEventListener("input", () => {
      if (errAmount) errAmount.hidden = true;
    });

    dateInput?.addEventListener("change", () => {
      if (errDate) errDate.hidden = true;
    });

    // Category chips delegation
    catChipsWrap?.addEventListener("click", async (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const newBtn = target.closest("[data-add-category]");
      if (newBtn) {
        const created = await openCreateCategoryDialog({ repository, t });
        if (created) {
          currentCats = await repository.getAllCategories();
          selectedCategoryId = created.id;
          userPickedCategoryManually = true;
          isAutoSuggested = false;
          refreshCatChips();
        }
        return;
      }
      const chip = target.closest("[data-cat-id]");
      if (chip) {
        const id = Number.parseInt(chip.getAttribute("data-cat-id") || "", 10);
        if (Number.isSafeInteger(id)) {
          selectedCategoryId = id;
          userPickedCategoryManually = true;
          isAutoSuggested = false;
          refreshCatChips();
        }
      }
    });

    backdrop.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => close(null));
    });

    // Delete in edit mode
    backdrop.querySelector("[data-delete-tx]")?.addEventListener("click", async () => {
      if (!isEdit) return;
      const ok = await openConfirmDialog({
        title: t("tx_delete_confirm_title"),
        message: t(
          "tx_delete_confirm_msg",
          localizeMerchant(transaction.merchant, t),
          formatCentsToEuros(transaction.amountCents)
        ),
        confirmLabel: t("action_delete"),
        destructive: true,
        t
      });
      if (ok) {
        await repository.deleteTransaction(transaction.id);
        close({ action: "deleted", transactionId: transaction.id });
      }
    });

    // Save
    const handleSave = async () => {
      const amountCents = parseEurosToCents(amountInput?.value ?? "");
      const merchant = (merchantInput?.value ?? "").trim();
      const note = (noteInput?.value ?? "").trim() || null;

      let valid = true;
      if (amountCents === null) {
        if (errAmount) {
          errAmount.textContent = t("err_invalid_amount");
          errAmount.hidden = false;
        }
        valid = false;
      }
      if (merchant.length === 0) {
        if (errMerchant) {
          errMerchant.textContent = t("err_empty_merchant");
          errMerchant.hidden = false;
        }
        valid = false;
      }

      let timestampMillis = initialTimestamp;
      if (isEdit || !repeatMonthly) {
        const parsedTs = dateInputValueToTimestamp(
          dateInput?.value ?? "",
          isEdit ? transaction.timestampMillis : null
        );
        if (parsedTs === null) {
          if (errDate) {
            errDate.textContent = t("err_invalid_date");
            errDate.hidden = false;
          }
          valid = false;
        } else {
          timestampMillis = parsedTs;
        }
      }

      if (!valid) return;

      if (!isEdit && repeatMonthly) {
        const createdRec = await repository.createRecurringExpense({
          type,
          amountCents,
          merchant,
          categoryId: selectedCategoryId,
          dayOfMonth,
          note
        });
        if (userPickedCategoryManually && isLearnableMerchant(merchant)) {
          await repository.saveMerchantRule(merchant, selectedCategoryId);
        }
        close({ action: "recurring_created", recurring: createdRec });
        return;
      }

      if (isEdit) {
        const categoryChanged = selectedCategoryId !== transaction.categoryId;
        const updated = await repository.updateTransaction({
          ...transaction,
          type,
          amountCents,
          merchant,
          categoryId: selectedCategoryId,
          timestampMillis,
          note
        });
        let recategorizedCount = 0;
        if (categoryChanged && isLearnableMerchant(merchant)) {
          recategorizedCount = await repository.saveMerchantRuleAndRecategorizeExisting({
            merchantPattern: merchant,
            categoryId: selectedCategoryId,
            type,
            excludeTransactionId: updated.id
          });
        }
        close({ action: "updated", transaction: updated, recategorizedCount });
        return;
      }

      const added = await repository.addTransaction({
        type,
        amountCents,
        merchant,
        categoryId: selectedCategoryId,
        timestampMillis,
        note,
        isAutomatic: Boolean(prefill?.fromShortcut),
        sourcePackage: prefill?.fromShortcut ? "ios.shortcut" : null
      });

      let recategorizedCount = 0;
      if (userPickedCategoryManually && isLearnableMerchant(merchant)) {
        recategorizedCount = await repository.saveMerchantRuleAndRecategorizeExisting({
          merchantPattern: merchant,
          categoryId: selectedCategoryId,
          type,
          excludeTransactionId: added.id
        });
      }

      close({ action: "added", transaction: added, recategorizedCount });
    };

    backdrop.querySelector("[data-save-tx]")?.addEventListener("click", handleSave);
    backdrop.querySelector("#tx-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      handleSave();
    });

    if (!isEdit && !initialAmountStr) {
      setTimeout(() => amountInput?.focus(), 80);
    }
  });
}
