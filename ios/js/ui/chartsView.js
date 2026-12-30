/**
 * Vista "Gráficos" de ZeroShock iOS:
 * - Selector único persistente (< [Mes ▾] [Año] >)
 * - Gráfico Donut SVG interactivo exacto en permilles enteros (buildDonutSegments)
 * - Fila horizontal scrollable de chips compactos de categoría
 * - Sección "Detalles" editable en vivo (fila -> modal, icono -> categoría rápida, importe -> edición rápida)
 */

import { colorHexToCss, OTHER_CATEGORY } from "../domain/defaultCategories.js";
import { buildDonutSegments, resolveSelectedSlice } from "../domain/donutLogic.js";
import { formatCentsToEuros } from "../domain/money.js";
import { localizeCategoryName } from "../i18n/i18n.js";
import { escapeHtml } from "./dom.js";
import { iconSvg } from "./icons.js";
import { renderUnifiedPeriodSelectorBar } from "./periodSelector.js";
import { renderTransactionRow } from "./dashboardView.js";

function renderDonutSvg(segments, selectedCategoryId, totalExpenseCents, selectedSlice, t) {
  const size = 220;
  const cx = 110;
  const cy = 110;
  const r = 76;

  const rings = segments
    .map((seg) => {
      const cat = seg.slice.category;
      const color = colorHexToCss(cat.colorHex);
      const isSelected = selectedCategoryId === cat.id;
      const isDimmed = selectedCategoryId !== null && !isSelected;
      const strokeWidth = isSelected ? 32 : 26;

      if (segments.length === 1) {
        return `
          <circle
            class="donut-arc ${isSelected ? "is-selected" : ""}"
            cx="${cx}"
            cy="${cy}"
            r="${r}"
            fill="none"
            stroke="${color}"
            stroke-width="${strokeWidth}"
            data-action="donut-slice"
            data-cat-id="${cat.id}"
            tabindex="0"
            role="button"
            aria-label="${escapeHtml(localizeCategoryName(cat, t))} ${seg.slice.percentageInt}%"
          />
        `;
      }

      const gap = seg.sweepPermille > 12 ? 4 : 0;
      const visibleSweep = Math.max(1, seg.sweepPermille - gap);
      const rest = 1000 - visibleSweep;
      const offset = -(seg.startPermille + (gap > 0 ? 2 : 0));

      return `
        <circle
          class="donut-arc ${isSelected ? "is-selected" : ""} ${isDimmed ? "is-dimmed" : ""}"
          cx="${cx}"
          cy="${cy}"
          r="${r}"
          fill="none"
          stroke="${color}"
          stroke-width="${strokeWidth}"
          pathLength="1000"
          stroke-dasharray="${visibleSweep} ${rest}"
          stroke-dashoffset="${offset}"
          stroke-linecap="butt"
          data-action="donut-slice"
          data-cat-id="${cat.id}"
          tabindex="0"
          role="button"
          aria-label="${escapeHtml(localizeCategoryName(cat, t))} ${seg.slice.percentageInt}%"
        />
      `;
    })
    .join("");

  const centerTitle = selectedSlice
    ? localizeCategoryName(selectedSlice.category, t)
    : t("charts_total_expenses");
  const centerAmount = selectedSlice
    ? formatCentsToEuros(selectedSlice.amountCents)
    : formatCentsToEuros(totalExpenseCents);
  const centerPct = selectedSlice ? `${selectedSlice.percentageInt}%` : "";

  return `
    <div class="donut-stage">
      <svg class="donut-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${escapeHtml(t("nav_charts"))}">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--zs-container-high)" stroke-width="26" />
        <g transform="rotate(-90 ${cx} ${cy})">
          ${rings}
        </g>
      </svg>

      <button
        type="button"
        class="donut-center-btn"
        data-action="donut-clear"
        aria-label="${escapeHtml(selectedSlice ? t("charts_clear_filter") : t("charts_total_expenses"))}"
      >
        <span class="donut-center-label">${escapeHtml(centerTitle)}</span>
        <span class="donut-center-amount tnum">${escapeHtml(centerAmount)}</span>
        ${centerPct ? `<span class="donut-center-pct tnum">${escapeHtml(centerPct)}</span>` : ""}
      </button>
    </div>
  `;
}

export function renderChartsView(state, t) {
  const {
    year,
    month,
    periodMode,
    monthlySummary,
    annualSummary,
    periodTransactions,
    categorySlices,
    categoryById,
    selectedChartCategoryId
  } = state;

  const isMonthly = periodMode === "monthly";
  const summary = isMonthly ? monthlySummary : annualSummary;
  const totalExpenseCents = summary.totalExpenseCents;
  const segments = buildDonutSegments(categorySlices);
  const selectedSlice = resolveSelectedSlice(categorySlices, selectedChartCategoryId);
  const activeCatId = selectedSlice ? selectedSlice.category.id : null;

  const expenseTransactions = periodTransactions.filter((tx) => {
    if (tx.type !== "EXPENSE") return false;
    if (activeCatId === null) return true;
    const resolvedCat = categoryById.get(tx.categoryId) ?? OTHER_CATEGORY;
    return resolvedCat.id === activeCatId;
  });

  let bodyHtml = "";
  if (segments.length === 0) {
    bodyHtml = `
      <section class="card empty-card">
        <div class="empty-icon">${iconSvg("nav_charts", 30)}</div>
        <h3 class="empty-title">${escapeHtml(t("charts_no_expenses_title"))}</h3>
        <p class="empty-desc">${escapeHtml(t("charts_no_expenses_desc"))}</p>
        <button type="button" class="btn btn-primary" data-action="open-add">
          ${iconSvg("plus", 18)}
          <span>${escapeHtml(t("action_add_tx"))}</span>
        </button>
      </section>
    `;
  } else {
    const chipsHtml = categorySlices
      .map((slice) => {
        const cat = slice.category;
        const css = colorHexToCss(cat.colorHex);
        const isSelected = activeCatId === cat.id;
        return `
          <button
            type="button"
            class="chart-cat-chip ${isSelected ? "is-selected" : ""}"
            data-action="donut-slice"
            data-cat-id="${cat.id}"
            style="${isSelected ? `border-color:${css};background:${css}1F` : ""}"
            aria-pressed="${isSelected ? "true" : "false"}"
          >
            <span class="chart-chip-dot" style="background:${css}"></span>
            <span class="chart-chip-name">${escapeHtml(localizeCategoryName(cat, t))}</span>
            <span class="chart-chip-pct tnum">${slice.percentageInt}%</span>
          </button>
        `;
      })
      .join("");

    const countLabel =
      expenseTransactions.length === 1
        ? t("tx_count_one")
        : t("tx_count_other", expenseTransactions.length);

    const filterPillHtml = selectedSlice
      ? (() => {
          const css = colorHexToCss(selectedSlice.category.colorHex);
          return `
            <button
              type="button"
              class="filter-active-pill"
              data-action="donut-clear"
              aria-label="${escapeHtml(t("charts_clear_filter"))}"
            >
              <span class="chart-chip-dot" style="background:${css}"></span>
              <span>${escapeHtml(localizeCategoryName(selectedSlice.category, t))}</span>
              <span class="filter-clear-x">${iconSvg("close", 14)}</span>
            </button>
          `;
        })()
      : "";

    bodyHtml = `
      <section class="card donut-card">
        ${renderDonutSvg(segments, activeCatId, totalExpenseCents, selectedSlice, t)}
        ${
          !selectedSlice
            ? `<p class="donut-hint">${escapeHtml(t("charts_tap_slice_hint"))}</p>`
            : ""
        }
        <div class="chart-chips-scroller" role="list">
          ${chipsHtml}
        </div>
      </section>

      <section class="details-section">
        <div class="section-header-outside">
          <div class="details-header-left">
            <h2 class="section-title">${escapeHtml(t("charts_details_title"))}</h2>
            ${filterPillHtml}
          </div>
          <span class="section-count tnum">${escapeHtml(countLabel)}</span>
        </div>

        <div class="card tx-group-card">
          ${expenseTransactions
            .map((tx) => renderTransactionRow(tx, categoryById, t, { showDate: true }))
            .join("")}
        </div>
      </section>
    `;
  }

  return `
    <header class="top-bar">
      <h1 class="top-bar-title">${escapeHtml(t("nav_charts"))}</h1>
      <button type="button" class="add-pill-btn" data-action="open-add">
        ${iconSvg("plus", 18)}
        <span>${escapeHtml(t("action_add"))}</span>
      </button>
    </header>

    <main class="view-content">
      ${renderUnifiedPeriodSelectorBar({ year, month, periodMode }, t)}
      ${bodyHtml}
    </main>
  `;
}
