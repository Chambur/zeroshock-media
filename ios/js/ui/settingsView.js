/**
 * Vista "Ajustes" de ZeroShock iOS:
 * - Aviso discreto de instalación Safari iOS (solo si !isStandalonePwa())
 * - General: Idioma (Sistema|Español|English), Personalización (subtítulo + 3 puntos [Acento,Balance,Barras]), Modo de saldo (Mensual|Acumulado)
 * - Movimientos recurrentes (gastos e ingresos con switch activar/pausar y eliminar)
 * - Atajos de iOS (Apple Pay / Wallet) plegable con guía en 3 pasos + botón Copiar enlace
 * - Exportación y copia de seguridad (CSV mes, CSV completo, Exportar JSON, Restaurar JSON)
 * - Categorías (+ Nueva, eliminar con confirmación protegiendo Otros)
 * - Tarjeta Privacidad 100% offline + versión
 */

import {
  matchingPreset,
  resolveAccentTokens,
  resolveExpenseBarOverride,
  resolveHeroGradient
} from "../domain/appearance.js";
import { BalanceDisplayMode } from "../domain/balanceMode.js";
import { ID_OTHER, OTHER_CATEGORY, colorHexToCss } from "../domain/defaultCategories.js";
import { formatCentsToEuros } from "../domain/money.js";
import { formatMonthYear, localizeCategoryName, localizeMerchant } from "../i18n/i18n.js";
import { buildShortcutTemplateUrl, escapeHtml, isStandalonePwa } from "./dom.js";
import { iconSvg } from "./icons.js";

function buildCsvMonthOptions(state, t) {
  const keys = new Set();
  const currentKey = `${state.year}-${String(state.month).padStart(2, "0")}`;
  keys.add(currentKey);
  if (state.csvExportMonthKey) keys.add(state.csvExportMonthKey);

  for (const tx of state.allTransactions ?? []) {
    const d = new Date(tx.timestampMillis);
    keys.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }

  return Array.from(keys)
    .sort((a, b) => b.localeCompare(a))
    .map((key) => {
      const [yStr, mStr] = key.split("-");
      const y = Number.parseInt(yStr, 10);
      const m = Number.parseInt(mStr, 10);
      return {
        key,
        label: formatMonthYear(y, m, t.locale)
      };
    });
}

export function renderSettingsView(state, t) {
  const {
    languagePref,
    appearance,
    themeTokens,
    balanceDisplayMode,
    recurringExpenses,
    categories,
    categoryById,
    csvExportMonthKey
  } = state;

  const isDark = themeTokens.isDark;
  const preset = matchingPreset(appearance);
  const appearanceName = preset ? t(`preset_${preset.id}`) : t("settings_appearance_custom");
  const modeLabel = t(`theme_mode_${appearance.themeMode}`);

  const dotAccent = resolveAccentTokens(appearance.accentColor, isDark).primary;
  const dotHero = resolveHeroGradient(appearance.heroCardStyle, isDark)[0];
  const dotBars =
    resolveExpenseBarOverride(appearance.expenseBarColorStyle, dotAccent, isDark) ??
    "#4CAF50";

  const isCumulative = balanceDisplayMode === BalanceDisplayMode.CUMULATIVE_BANK;
  const balanceDesc = isCumulative
    ? t("balance_mode_cumulative_desc")
    : t("balance_mode_monthly_desc");

  const standalone = isStandalonePwa();
  const installBannerHtml = !standalone
    ? `
      <section class="card install-banner">
        <div class="install-banner-icon">${iconSvg("share", 20)}</div>
        <div class="install-banner-body">
          <div class="install-banner-title">${escapeHtml(t("install_banner_title"))}</div>
          <p class="install-banner-desc">${escapeHtml(t("install_banner_desc"))}</p>
        </div>
      </section>
    `
    : "";

  const recurringHtml =
    recurringExpenses.length === 0
      ? `<p class="settings-empty-text">${escapeHtml(t("recurring_empty"))}</p>`
      : `
        <div class="settings-list">
          ${recurringExpenses
            .map((rec) => {
              const isIncome = rec.type === "INCOME";
              const cat = categoryById.get(rec.categoryId) ?? OTHER_CATEGORY;
              const sign = isIncome ? "+" : "−";
              const statusText = rec.isActive
                ? t("recurring_status_active")
                : t("recurring_status_paused");
              return `
                <div class="recurring-item ${rec.isActive ? "" : "is-paused"}">
                  <span class="recurring-sign-badge ${isIncome ? "is-income" : "is-expense"}" aria-hidden="true">
                    ${sign}
                  </span>
                  <div class="recurring-item-body">
                    <div class="recurring-item-top">
                      <span class="recurring-item-name">${escapeHtml(localizeMerchant(rec.merchant, t))}</span>
                      <span class="recurring-item-amount tnum ${isIncome ? "text-income" : "text-expense"}">
                        ${sign}${escapeHtml(formatCentsToEuros(rec.amountCents))}
                      </span>
                    </div>
                    <div class="recurring-item-meta">
                      ${escapeHtml(localizeCategoryName(cat, t))} · ${escapeHtml(t("recurring_day_meta", rec.dayOfMonth))} · ${escapeHtml(statusText)}
                    </div>
                  </div>
                  <div class="recurring-item-actions">
                    <label class="ios-switch is-sm">
                      <input
                        type="checkbox"
                        data-action="toggle-recurring"
                        data-recurring-id="${rec.id}"
                        ${rec.isActive ? "checked" : ""}
                      >
                      <span class="ios-switch-track"></span>
                    </label>
                    <button
                      type="button"
                      class="icon-btn is-danger-subtle"
                      data-action="delete-recurring"
                      data-recurring-id="${rec.id}"
                      aria-label="${escapeHtml(t("action_delete"))}"
                    >
                      ${iconSvg("trash", 18)}
                    </button>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      `;

  const shortcutTemplateUrl = buildShortcutTemplateUrl();
  const csvMonthOptions = buildCsvMonthOptions(state, t);
  const selectedCsvMonth = csvExportMonthKey || csvMonthOptions[0]?.key || `${state.year}-${String(state.month).padStart(2, "0")}`;

  const categoriesHtml = categories
    .map((cat) => {
      const css = colorHexToCss(cat.colorHex);
      const isProtected = cat.id === ID_OTHER;
      return `
        <div class="cat-manage-row">
          <span class="cat-badge" style="background:${css}20;color:${css}">
            ${iconSvg(cat.iconName, 18)}
          </span>
          <div class="cat-manage-body">
            <span class="cat-manage-name">${escapeHtml(localizeCategoryName(cat, t))}</span>
            ${cat.isDefault ? `<span class="cat-meta-tag">${escapeHtml(t("cat_default_badge"))}</span>` : ""}
          </div>
          ${
            isProtected
              ? `<span class="cat-protected-tag">${escapeHtml(t("cat_protected_label"))}</span>`
              : `
                <button
                  type="button"
                  class="icon-btn is-danger-subtle"
                  data-action="delete-category"
                  data-cat-id="${cat.id}"
                  aria-label="${escapeHtml(t("action_delete"))}"
                >
                  ${iconSvg("trash", 18)}
                </button>
              `
          }
        </div>
      `;
    })
    .join("");

  return `
    <header class="top-bar">
      <h1 class="top-bar-title">${escapeHtml(t("settings_title"))}</h1>
    </header>

    <main class="view-content settings-content">
      ${installBannerHtml}

      <section class="settings-section">
        <h2 class="settings-section-label">${escapeHtml(t("settings_section_general"))}</h2>

        <div class="card settings-card-stack">
          <div class="settings-block">
            <div class="settings-block-title">${escapeHtml(t("settings_language"))}</div>
            <div class="segmented-control">
              ${["system", "es", "en"]
                .map((lang) => {
                  const active = languagePref === lang;
                  return `
                    <button
                      type="button"
                      class="segmented-btn ${active ? "is-active" : ""}"
                      data-action="set-language"
                      data-lang="${lang}"
                      aria-pressed="${active ? "true" : "false"}"
                    >
                      ${escapeHtml(t(`lang_${lang}`))}
                    </button>
                  `;
                })
                .join("")}
            </div>
          </div>

          <div class="settings-divider"></div>

          <button type="button" class="settings-nav-row" data-action="open-appearance">
            <span class="settings-row-icon">${iconSvg("palette", 20)}</span>
            <div class="settings-row-body">
              <div class="settings-row-title">${escapeHtml(t("settings_appearance_title"))}</div>
              <div class="settings-row-sub">${escapeHtml(appearanceName)} · ${escapeHtml(modeLabel)}</div>
            </div>
            <div class="appearance-dots" aria-hidden="true">
              <span class="appearance-dot" style="background:${dotAccent}"></span>
              <span class="appearance-dot" style="background:${dotHero}"></span>
              <span class="appearance-dot" style="background:${dotBars}"></span>
            </div>
            <span class="settings-row-chevron">${iconSvg("chevron_right", 20)}</span>
          </button>

          <div class="settings-divider"></div>

          <div class="settings-block">
            <div class="settings-block-title">${escapeHtml(t("settings_balance_mode_title"))}</div>
            <div class="segmented-control">
              <button
                type="button"
                class="segmented-btn ${!isCumulative ? "is-active" : ""}"
                data-action="set-balance-mode"
                data-mode="${BalanceDisplayMode.MONTHLY_RESET}"
                aria-pressed="${!isCumulative ? "true" : "false"}"
              >
                ${escapeHtml(t("balance_mode_monthly"))}
              </button>
              <button
                type="button"
                class="segmented-btn ${isCumulative ? "is-active" : ""}"
                data-action="set-balance-mode"
                data-mode="${BalanceDisplayMode.CUMULATIVE_BANK}"
                aria-pressed="${isCumulative ? "true" : "false"}"
              >
                ${escapeHtml(t("balance_mode_cumulative"))}
              </button>
            </div>
            <p class="settings-helper-text">${escapeHtml(balanceDesc)}</p>
          </div>
        </div>
      </section>

      <section class="settings-section">
        <h2 class="settings-section-label">${escapeHtml(t("settings_section_recurring"))}</h2>
        <div class="card">
          ${recurringHtml}
        </div>
      </section>

      <section class="settings-section">
        <h2 class="settings-section-label">${escapeHtml(t("settings_section_shortcuts"))}</h2>
        <details class="card shortcut-details">
          <summary class="shortcut-summary">
            <span class="settings-row-icon is-bolt">${iconSvg("bolt", 20)}</span>
            <div class="settings-row-body">
              <div class="settings-row-title">${escapeHtml(t("settings_section_shortcuts"))}</div>
              <div class="settings-row-sub">${escapeHtml(t("shortcuts_summary"))}</div>
            </div>
            <span class="shortcut-chevron">${iconSvg("chevron_down", 20)}</span>
          </summary>

          <div class="shortcut-body">
            <ol class="shortcut-steps">
              <li>${escapeHtml(t("shortcuts_step_1"))}</li>
              <li>${escapeHtml(t("shortcuts_step_2"))}</li>
              <li>${escapeHtml(t("shortcuts_step_3"))}</li>
            </ol>

            <div class="shortcut-template-box">
              <span class="shortcut-template-label">${escapeHtml(t("shortcuts_template_label"))}</span>
              <code class="shortcut-code" data-shortcut-url>${escapeHtml(shortcutTemplateUrl)}</code>
            </div>

            <button type="button" class="btn btn-primary btn-full" data-action="copy-shortcut-url">
              ${iconSvg("copy", 17)}
              <span>${escapeHtml(t("action_copy"))}</span>
            </button>
          </div>
        </details>
      </section>

      <section class="settings-section">
        <h2 class="settings-section-label">${escapeHtml(t("settings_section_export"))}</h2>
        <div class="card export-card">
          <div class="form-group">
            <label class="form-label" for="csv-month-select">${escapeHtml(t("export_csv_month_label"))}</label>
            <select id="csv-month-select" class="text-input select-input" data-action="csv-month-select">
              ${csvMonthOptions
                .map(
                  (opt) =>
                    `<option value="${escapeHtml(opt.key)}" ${opt.key === selectedCsvMonth ? "selected" : ""}>${escapeHtml(opt.label)}</option>`
                )
                .join("")}
            </select>
          </div>

          <div class="export-btn-grid">
            <button type="button" class="btn btn-secondary" data-action="export-csv-month">
              ${iconSvg("download", 17)}
              <span>${escapeHtml(t("export_csv_month_btn"))}</span>
            </button>
            <button type="button" class="btn btn-secondary" data-action="export-csv-all">
              ${iconSvg("download", 17)}
              <span>${escapeHtml(t("export_csv_all_btn"))}</span>
            </button>
          </div>

          <div class="settings-divider"></div>

          <div class="export-btn-grid">
            <button type="button" class="btn btn-primary" data-action="export-json">
              ${iconSvg("download", 17)}
              <span>${escapeHtml(t("export_json_btn"))}</span>
            </button>
            <label class="btn btn-secondary file-input-btn">
              ${iconSvg("upload", 17)}
              <span>${escapeHtml(t("import_json_btn"))}</span>
              <input type="file" accept=".json,application/json" data-action="import-json-file" hidden>
            </label>
          </div>

          <p class="settings-helper-text">${escapeHtml(t("export_backup_hint"))}</p>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2 class="settings-section-label">${escapeHtml(t("settings_section_categories"))}</h2>
          <button type="button" class="text-action-btn" data-action="settings-add-category">
            ${escapeHtml(t("action_new_category"))}
          </button>
        </div>
        <div class="card settings-list">
          ${categoriesHtml}
        </div>
      </section>

      <section class="card privacy-card">
        <div class="privacy-icon">${iconSvg("shield", 22)}</div>
        <div class="privacy-body">
          <h3 class="privacy-title">${escapeHtml(t("privacy_card_title"))}</h3>
          <p class="privacy-desc">${escapeHtml(t("privacy_card_desc"))}</p>
        </div>
      </section>

      <footer class="version-footer">${escapeHtml(t("app_version_footer"))}</footer>
    </main>
  `;
}
