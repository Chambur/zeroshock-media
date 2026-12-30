/**
 * Componente reutilizable UnifiedPeriodSelectorBar (< [Mes ▾] [Año] >).
 * Paridad exacta con ZeroShock Android v1.7:
 * - En modo Mensual: < [Diciembre ▾] [2026] >  -> clic en Mes abre MonthYearPickerDialog; clic en Año cambia a Anual.
 * - En modo Anual:   < [Diciembre] [🗓 2026] > -> 1er clic en Mes vuelve a Mensual; clic en Año abre MonthYearPickerDialog.
 * - Siempre conserva el nombre del mes seleccionado (nunca "Meses").
 */

import { formatMonthOnly } from "../i18n/i18n.js";
import { escapeHtml } from "./dom.js";
import { iconSvg } from "./icons.js";

export function renderUnifiedPeriodSelectorBar({ year, month, periodMode }, t) {
  const isMonthly = periodMode === "monthly";
  const monthLabel = formatMonthOnly(year, month, t.locale);

  return `
    <div class="period-bar" role="group" aria-label="${escapeHtml(t("period_picker_title"))}">
      <button type="button" class="period-nav-btn" data-action="period-prev" aria-label="${escapeHtml(t("period_prev"))}">
        ${iconSvg("chevron_left", 22)}
      </button>

      <div class="period-pills">
        <button
          type="button"
          class="period-pill ${isMonthly ? "is-active" : ""}"
          data-action="period-month-pill"
          aria-pressed="${isMonthly ? "true" : "false"}"
        >
          <span class="period-pill-label">${escapeHtml(monthLabel)}</span>
          ${isMonthly ? `<span class="period-pill-caret">${iconSvg("chevron_down", 16)}</span>` : ""}
        </button>

        <button
          type="button"
          class="period-pill ${!isMonthly ? "is-active" : ""}"
          data-action="period-year-pill"
          aria-pressed="${!isMonthly ? "true" : "false"}"
        >
          ${!isMonthly ? `<span class="period-pill-icon">${iconSvg("calendar", 15)}</span>` : ""}
          <span class="period-pill-label tnum">${escapeHtml(String(year))}</span>
        </button>
      </div>

      <button type="button" class="period-nav-btn" data-action="period-next" aria-label="${escapeHtml(t("period_next"))}">
        ${iconSvg("chevron_right", 22)}
      </button>
    </div>
  `;
}
