/**
 * Vista "Inicio" (Dashboard) de ZeroShock iOS — Paridad 1-a-1 con ZeroShock Android v1.7.
 */

import { BalanceDisplayMode } from "../domain/balanceMode.js";
import { colorHexToCss, OTHER_CATEGORY } from "../domain/defaultCategories.js";
import { formatCentsToEuros } from "../domain/money.js";
import {
  formatDayGroupHeader,
  formatFullMonthName,
  formatMonthYear,
  formatShortDate,
  localizeCategoryName,
  localizeMerchant
} from "../i18n/i18n.js";
import { escapeHtml, formatSignedCentsToEuros } from "./dom.js";
import { iconSvg, z0MarkSvg } from "./icons.js";
import { renderUnifiedPeriodSelectorBar } from "./periodSelector.js";

/**
 * Renderiza una fila de movimiento interactiva compartida entre Inicio y Gráficos (Detalles):
 * - Clic en icono -> QuickCategoryDialog (recategorización retroactiva)
 * - Clic en cuerpo de fila -> Modal editar/eliminar movimiento
 * - Clic en píldora de importe -> QuickAmountDialog
 */
export function renderTransactionRow(tx, categoryById, t, { showDate = false } = {}) {
  const cat = categoryById.get(tx.categoryId) ?? OTHER_CATEGORY;
  const catColor = colorHexToCss(cat.colorHex);
  const catName = localizeCategoryName(cat, t);
  const merchantDisplay = localizeMerchant(tx.merchant, t);
  const isIncome = tx.type === "INCOME";
  const amountPrefix = isIncome ? "+" : "−";
  const amountText = `${amountPrefix}${formatCentsToEuros(tx.amountCents)}`;

  let originBadge = "";
  if (tx.sourcePackage === "ios.shortcut") {
    originBadge = `<span class="tx-badge is-shortcut">${escapeHtml(t("badge_shortcut"))}</span>`;
  } else if (tx.isAutomatic && !tx.sourcePackage) {
    originBadge = `<span class="tx-badge is-fixed">${escapeHtml(t("badge_fixed"))}</span>`;
  } else if (tx.isAutomatic && tx.sourcePackage) {
    originBadge = `<span class="tx-badge is-auto">${escapeHtml(t("badge_auto"))}</span>`;
  }

  const metaParts = [escapeHtml(catName)];
  if (showDate) {
    metaParts.push(escapeHtml(formatShortDate(tx.timestampMillis, t.locale)));
  }
  if (tx.note) {
    metaParts.push(escapeHtml(tx.note));
  }

  return `
    <div class="tx-row" data-tx-row="${tx.id}">
      <button
        type="button"
        class="tx-cat-btn"
        data-action="quick-category"
        data-tx-id="${tx.id}"
        style="background:${catColor}20;color:${catColor}"
        aria-label="${escapeHtml(t("a11y_quick_category"))}"
      >
        ${iconSvg(cat.iconName, 20)}
      </button>

      <button
        type="button"
        class="tx-main-btn"
        data-action="edit-tx"
        data-tx-id="${tx.id}"
      >
        <div class="tx-title-line">
          <span class="tx-merchant">${escapeHtml(merchantDisplay)}</span>
          ${originBadge}
        </div>
        <div class="tx-meta-line">${metaParts.join(" · ")}</div>
      </button>

      <button
        type="button"
        class="tx-amount-pill tnum ${isIncome ? "is-income" : "is-expense"}"
        data-action="quick-amount"
        data-tx-id="${tx.id}"
        aria-label="${escapeHtml(t("a11y_quick_amount"))}"
      >
        ${escapeHtml(amountText)}
      </button>
    </div>
  `;
}

function groupTransactionsByDay(transactions, t) {
  const groups = [];
  const map = new Map();
  const now = new Date();

  for (const tx of transactions) {
    const d = new Date(tx.timestampMillis);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let group = map.get(key);
    if (!group) {
      group = {
        key,
        label: formatDayGroupHeader(tx.timestampMillis, t, now),
        items: []
      };
      map.set(key, group);
      groups.push(group);
    }
    group.items.push(tx);
  }
  return groups;
}

export function renderDashboardView(state, t) {
  const {
    year,
    month,
    periodMode,
    balanceDisplayMode,
    monthlySummary,
    annualSummary,
    cumulativeBalanceCents,
    periodTransactions,
    categorySlices,
    categoryById,
    themeTokens
  } = state;

  const isMonthly = periodMode === "monthly";
  const summary = isMonthly ? monthlySummary : annualSummary;
  const isCumulative = balanceDisplayMode === BalanceDisplayMode.CUMULATIVE_BANK;

  const heroTitle = isCumulative
    ? (isMonthly
        ? t("hero_balance_cumulative_month")
        : t("hero_balance_cumulative_year", year))
    : (isMonthly
        ? t("hero_balance_monthly")
        : t("hero_balance_annual", year));

  const heroMainAmountCents = isCumulative ? cumulativeBalanceCents : summary.netBalanceCents;
  const heroSubLine = isCumulative
    ? (isMonthly
        ? t("hero_sub_month_balance", formatSignedCentsToEuros(summary.netBalanceCents))
        : t("hero_sub_year_balance", year, formatSignedCentsToEuros(summary.netBalanceCents)))
    : "";

  const categoryBarsHtml =
    categorySlices.length > 0
      ? `
        <section class="card">
          <div class="section-header">
            <h2 class="section-title">${escapeHtml(t("section_expenses_by_category"))}</h2>
          </div>
          <div class="cat-bars-list">
            ${categorySlices
              .map((slice) => {
                const cat = slice.category;
                const catColor = colorHexToCss(cat.colorHex);
                const barColor = themeTokens.expenseBarOverride ?? catColor;
                const widthPct = Math.max(2, Math.min(100, Math.round(slice.permilleInt / 10)));
                return `
                  <div class="cat-bar-item">
                    <div class="cat-bar-top">
                      <div class="cat-bar-label">
                        <span class="cat-bar-dot" style="background:${catColor}"></span>
                        <span class="cat-bar-name">${escapeHtml(localizeCategoryName(cat, t))}</span>
                      </div>
                      <div class="cat-bar-values tnum">
                        <span class="cat-bar-pct">${slice.percentageInt}%</span>
                        <span class="cat-bar-amount">${escapeHtml(formatCentsToEuros(slice.amountCents))}</span>
                      </div>
                    </div>
                    <div class="cat-bar-track">
                      <div class="cat-bar-fill" style="width:${widthPct}%;background:${barColor}"></div>
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </section>
      `
      : "";

  let bottomSectionHtml = "";
  if (isMonthly) {
    if (periodTransactions.length === 0) {
      bottomSectionHtml = `
        <section class="card empty-card">
          <div class="empty-icon">${iconSvg("account_balance_wallet", 30)}</div>
          <h3 class="empty-title">${escapeHtml(t("empty_month_title", formatMonthYear(year, month, t.locale)))}</h3>
          <p class="empty-desc">${escapeHtml(t("empty_month_desc"))}</p>
          <button type="button" class="btn btn-primary" data-action="open-add">
            ${iconSvg("plus", 18)}
            <span>${escapeHtml(t("action_add_tx"))}</span>
          </button>
        </section>
      `;
    } else {
      const dayGroups = groupTransactionsByDay(periodTransactions, t);
      const txCountLabel =
        periodTransactions.length === 1
          ? t("tx_count_one")
          : t("tx_count_other", periodTransactions.length);

      bottomSectionHtml = `
        <section class="tx-section">
          <div class="section-header-outside">
            <h2 class="section-title">${escapeHtml(t("section_transactions"))}</h2>
            <span class="section-count tnum">${escapeHtml(txCountLabel)}</span>
          </div>
          ${dayGroups
            .map(
              (group) => `
                <div class="day-group">
                  <div class="day-group-header">${escapeHtml(group.label)}</div>
                  <div class="card tx-group-card">
                    ${group.items.map((tx) => renderTransactionRow(tx, categoryById, t)).join("")}
                  </div>
                </div>
              `
            )
            .join("")}
        </section>
      `;
    }
  } else {
    const breakdown = annualSummary?.monthlyBreakdown ?? [];
    if ((annualSummary?.transactionCount ?? 0) === 0) {
      bottomSectionHtml = `
        <section class="card empty-card">
          <div class="empty-icon">${iconSvg("calendar", 30)}</div>
          <h3 class="empty-title">${escapeHtml(t("empty_year_title", year))}</h3>
          <p class="empty-desc">${escapeHtml(t("empty_year_desc"))}</p>
          <button type="button" class="btn btn-primary" data-action="open-add">
            ${iconSvg("plus", 18)}
            <span>${escapeHtml(t("action_add_tx"))}</span>
          </button>
        </section>
      `;
    } else {
      bottomSectionHtml = `
        <section class="tx-section">
          <div class="section-header-outside">
            <h2 class="section-title">${escapeHtml(t("section_monthly_breakdown", year))}</h2>
          </div>
          <div class="card annual-months-card">
            ${breakdown
              .map((m) => {
                const mName = formatFullMonthName(year, m.month, t.locale);
                const hasActivity = m.transactionCount > 0;
                const countText = !hasActivity
                  ? t("month_no_activity")
                  : (m.transactionCount === 1
                      ? t("tx_count_one")
                      : t("tx_count_other", m.transactionCount));
                const netClass = m.netBalanceCents >= 0 ? "is-income" : "is-expense";
                return `
                  <button
                    type="button"
                    class="annual-month-row ${hasActivity ? "" : "is-empty"}"
                    data-action="jump-month"
                    data-month="${m.month}"
                  >
                    <div class="annual-month-left">
                      <span class="annual-month-name">${escapeHtml(mName)}</span>
                      <span class="annual-month-meta">
                        ${
                          hasActivity
                            ? `<span class="tnum text-income">+${escapeHtml(formatCentsToEuros(m.totalIncomeCents))}</span> · <span class="tnum text-expense">−${escapeHtml(formatCentsToEuros(m.totalExpenseCents))}</span>`
                            : escapeHtml(countText)
                        }
                      </span>
                    </div>
                    <div class="annual-month-right">
                      <span class="annual-month-net tnum ${hasActivity ? netClass : ""}">
                        ${hasActivity ? escapeHtml(formatSignedCentsToEuros(m.netBalanceCents)) : "—"}
                      </span>
                      <span class="annual-month-chevron">${iconSvg("chevron_right", 18)}</span>
                    </div>
                  </button>
                `;
              })
              .join("")}
          </div>
        </section>
      `;
    }
  }

  return `
    <header class="top-bar">
      <div class="brand-lockup">
        <span class="brand-mark">${z0MarkSvg(22)}</span>
        <span class="brand-name">${escapeHtml(t("app_name"))}</span>
      </div>
      <button type="button" class="add-pill-btn" data-action="open-add">
        ${iconSvg("plus", 18)}
        <span>${escapeHtml(t("action_add"))}</span>
      </button>
    </header>

    <main class="view-content">
      ${renderUnifiedPeriodSelectorBar({ year, month, periodMode }, t)}

      <section class="hero-card">
        <div class="hero-orb hero-orb-1" aria-hidden="true"></div>
        <div class="hero-orb hero-orb-2" aria-hidden="true"></div>
        <div class="hero-content">
          <div class="hero-label">${escapeHtml(heroTitle)}</div>
          <div class="hero-amount tnum">${escapeHtml(formatSignedCentsToEuros(heroMainAmountCents))}</div>
          ${heroSubLine ? `<div class="hero-subline tnum">${escapeHtml(heroSubLine)}</div>` : ""}
        </div>
      </section>

      <section class="summary-pair">
        <div class="card mini-stat-card">
          <div class="mini-stat-head">
            <span class="mini-stat-icon is-income">${iconSvg("trending_up", 16)}</span>
            <span class="mini-stat-label">${escapeHtml(t("label_income"))}</span>
          </div>
          <div class="mini-stat-value tnum text-income">
            +${escapeHtml(formatCentsToEuros(summary.totalIncomeCents))}
          </div>
        </div>

        <div class="card mini-stat-card">
          <div class="mini-stat-head">
            <span class="mini-stat-icon is-expense">${iconSvg("trending_down", 16)}</span>
            <span class="mini-stat-label">${escapeHtml(t("label_expenses"))}</span>
          </div>
          <div class="mini-stat-value tnum text-expense">
            −${escapeHtml(formatCentsToEuros(summary.totalExpenseCents))}
          </div>
        </div>
      </section>

      ${categoryBarsHtml}
      ${bottomSectionHtml}
    </main>
  `;
}
