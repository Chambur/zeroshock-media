/**
 * Vista completa "Personalización" (AppearanceView) de ZeroShock iOS:
 * - Sin barra inferior; flecha atrás + botón "Restablecer" si difiere de DEFAULT_APPEARANCE.
 * - Mini-Vista Previa sticky arriba que reacciona al instante a cada cambio.
 * - 6 Presets rápidos + 6 Controles independientes + botón Restablecer diseño por defecto.
 */

import {
  APPEARANCE_QUICK_PRESETS,
  AccentColorPreset,
  AppTextTone,
  AppThemeMode,
  CardSurfaceStyle,
  DEFAULT_APPEARANCE,
  ExpenseBarColorStyle,
  HeroCardStyle,
  HeroTextTone,
  matchingPreset,
  pickHighContrastInk,
  resolveAccentTokens,
  resolveAppTextColors,
  resolveExpenseBarOverride,
  resolveHeroGradient,
  resolveHeroTextColors,
  resolveThemeTokens
} from "../domain/appearance.js";
import { escapeHtml } from "./dom.js";
import { iconSvg, z0MarkSvg } from "./icons.js";

function isDefaultAppearance(appearance) {
  return (
    appearance.themeMode === DEFAULT_APPEARANCE.themeMode &&
    appearance.accentColor === DEFAULT_APPEARANCE.accentColor &&
    appearance.heroCardStyle === DEFAULT_APPEARANCE.heroCardStyle &&
    appearance.heroTextTone === DEFAULT_APPEARANCE.heroTextTone &&
    appearance.appTextTone === DEFAULT_APPEARANCE.appTextTone &&
    appearance.expenseBarColorStyle === DEFAULT_APPEARANCE.expenseBarColorStyle &&
    appearance.cardSurfaceStyle === DEFAULT_APPEARANCE.cardSurfaceStyle
  );
}

export function renderAppearanceView(state, t) {
  const { appearance, themeTokens } = state;
  const isDark = themeTokens.isDark;
  const activePreset = matchingPreset(appearance);
  const showResetTop = !isDefaultAppearance(appearance);

  const previewTokens = resolveThemeTokens(appearance, isDark);
  const bar1Color = previewTokens.expenseBarOverride ?? "#4CAF50";
  const bar2Color = previewTokens.expenseBarOverride ?? "#009688";

  const presetCardsHtml = APPEARANCE_QUICK_PRESETS.map((preset) => {
    const [gStart, gEnd] = resolveHeroGradient(preset.heroCardStyle, isDark);
    const accent = resolveAccentTokens(preset.accentColor, isDark).primary;
    const isSelected = activePreset?.id === preset.id;
    return `
      <button
        type="button"
        class="preset-card ${isSelected ? "is-selected" : ""}"
        data-action="apply-preset"
        data-preset-id="${escapeHtml(preset.id)}"
        aria-pressed="${isSelected ? "true" : "false"}"
      >
        <span class="preset-swatch" style="background:linear-gradient(135deg,${gStart},${gEnd})">
          <span class="preset-swatch-dot" style="background:${accent}"></span>
          ${isSelected ? `<span class="preset-swatch-check">${iconSvg("check", 14)}</span>` : ""}
        </span>
        <span class="preset-name">${escapeHtml(t(`preset_${preset.id}`))}</span>
      </button>
    `;
  }).join("");

  const themeModesHtml = Object.values(AppThemeMode)
    .map((mode) => {
      const isSelected = appearance.themeMode === mode;
      return `
        <button
          type="button"
          class="segmented-btn ${isSelected ? "is-active" : ""}"
          data-action="set-appearance"
          data-field="themeMode"
          data-value="${escapeHtml(mode)}"
          aria-pressed="${isSelected ? "true" : "false"}"
        >
          ${escapeHtml(t(`theme_mode_${mode}`))}
        </button>
      `;
    })
    .join("");

  const accentHtml = Object.values(AccentColorPreset)
    .map((preset) => {
      const accentTokens = resolveAccentTokens(preset, isDark);
      const isSelected = appearance.accentColor === preset;
      return `
        <button
          type="button"
          class="swatch-chip ${isSelected ? "is-selected" : ""}"
          data-action="set-appearance"
          data-field="accentColor"
          data-value="${escapeHtml(preset)}"
          aria-pressed="${isSelected ? "true" : "false"}"
        >
          <span class="swatch-circle" style="background:${accentTokens.primary};color:${accentTokens.onPrimary}">
            ${isSelected ? iconSvg("check", 13) : ""}
          </span>
          <span>${escapeHtml(t(`accent_${preset}`))}</span>
        </button>
      `;
    })
    .join("");

  const heroStylesHtml = Object.values(HeroCardStyle)
    .map((style) => {
      const [gStart, gEnd] = resolveHeroGradient(style, isDark);
      const isSelected = appearance.heroCardStyle === style;
      return `
        <button
          type="button"
          class="gradient-chip ${isSelected ? "is-selected" : ""}"
          data-action="set-appearance"
          data-field="heroCardStyle"
          data-value="${escapeHtml(style)}"
          aria-pressed="${isSelected ? "true" : "false"}"
        >
          <span class="gradient-pill" style="background:linear-gradient(135deg,${gStart},${gEnd})">
            ${isSelected ? iconSvg("check", 14) : ""}
          </span>
          <span class="gradient-label">${escapeHtml(t(`hero_${style}`))}</span>
        </button>
      `;
    })
    .join("");

  const heroTextTonesHtml = Object.values(HeroTextTone)
    .map((tone) => {
      const colors = resolveHeroTextColors(tone, isDark);
      const isSelected = appearance.heroTextTone === tone;
      return `
        <button
          type="button"
          class="tone-chip ${isSelected ? "is-selected" : ""}"
          data-action="set-appearance"
          data-field="heroTextTone"
          data-value="${escapeHtml(tone)}"
          aria-pressed="${isSelected ? "true" : "false"}"
        >
          <span
            class="tone-preview-badge"
            style="background:linear-gradient(135deg,${previewTokens.heroGradientStart},${previewTokens.heroGradientEnd});color:${colors.onHero}"
          >Aa</span>
          <span>${escapeHtml(t(`hero_text_${tone}`))}</span>
        </button>
      `;
    })
    .join("");

  const appTextTonesHtml = Object.values(AppTextTone)
    .map((tone) => {
      const colors = resolveAppTextColors(tone, isDark);
      const isSelected = appearance.appTextTone === tone;
      return `
        <button
          type="button"
          class="tone-chip ${isSelected ? "is-selected" : ""}"
          data-action="set-appearance"
          data-field="appTextTone"
          data-value="${escapeHtml(tone)}"
          aria-pressed="${isSelected ? "true" : "false"}"
        >
          <span
            class="tone-preview-badge"
            style="background:${previewTokens.surfaceContainerLowest};color:${colors.onSurface};border:1px solid ${previewTokens.outlineVariant}"
          >Aa</span>
          <span>${escapeHtml(t(`app_text_${tone}`))}</span>
        </button>
      `;
    })
    .join("");

  const barStylesHtml = Object.values(ExpenseBarColorStyle)
    .map((style) => {
      const override = resolveExpenseBarOverride(style, previewTokens.primary, isDark);
      const isSelected = appearance.expenseBarColorStyle === style;
      const swatchBg = override
        ? override
        : "conic-gradient(#4CAF50 0 90deg, #FF9800 90deg 180deg, #2196F3 180deg 270deg, #9C27B0 270deg 360deg)";
      const checkColor = override ? pickHighContrastInk(override) : "#FFFFFF";
      const checkHtml = isSelected
        ? (override
            ? iconSvg("check", 13)
            : `<span class="swatch-check-pill">${iconSvg("check", 11)}</span>`)
        : "";
      return `
        <button
          type="button"
          class="swatch-chip ${isSelected ? "is-selected" : ""}"
          data-action="set-appearance"
          data-field="expenseBarColorStyle"
          data-value="${escapeHtml(style)}"
          aria-pressed="${isSelected ? "true" : "false"}"
        >
          <span class="swatch-circle" style="background:${swatchBg};color:${checkColor}">
            ${checkHtml}
          </span>
          <span>${escapeHtml(t(`bar_${style}`))}</span>
        </button>
      `;
    })
    .join("");

  const cardStylesHtml = Object.values(CardSurfaceStyle)
    .map((style) => {
      const isSelected = appearance.cardSurfaceStyle === style;
      return `
        <button
          type="button"
          class="segmented-btn ${isSelected ? "is-active" : ""}"
          data-action="set-appearance"
          data-field="cardSurfaceStyle"
          data-value="${escapeHtml(style)}"
          aria-pressed="${isSelected ? "true" : "false"}"
        >
          ${escapeHtml(t(`card_${style}`))}
        </button>
      `;
    })
    .join("");

  return `
    <header class="top-bar is-subpage">
      <div class="top-bar-left">
        <button type="button" class="icon-btn" data-action="close-appearance" aria-label="${escapeHtml(t("action_back"))}">
          ${iconSvg("arrow_back", 22)}
        </button>
        <h1 class="top-bar-title">${escapeHtml(t("appearance_title"))}</h1>
      </div>
      ${
        showResetTop
          ? `<button type="button" class="text-action-btn" data-action="reset-appearance">${escapeHtml(t("action_reset"))}</button>`
          : ""
      }
    </header>

    <div class="appearance-sticky-preview">
      <div class="preview-shell" style="background:${previewTokens.background};border-color:${previewTokens.outlineVariant}">
        <div class="preview-top-row">
          <div class="preview-brand">
            <span class="preview-logo" style="background:${previewTokens.primary};color:${previewTokens.onPrimary}">
              ${z0MarkSvg(14)}
            </span>
            <span class="preview-brand-text" style="color:${previewTokens.onSurface}">${escapeHtml(t("app_name"))}</span>
          </div>
          <span
            class="preview-month-pill"
            style="background:${previewTokens.primaryContainer};color:${previewTokens.onPrimaryContainer}"
          >
            ${escapeHtml(t("appearance_preview_month"))} ▾
          </span>
        </div>

        <div
          class="preview-hero"
          style="background:linear-gradient(135deg,${previewTokens.heroGradientStart},${previewTokens.heroGradientEnd})"
        >
          <span class="preview-hero-title" style="color:${previewTokens.onHeroMuted}">
            ${escapeHtml(t("appearance_preview_balance_title"))}
          </span>
          <span class="preview-hero-amount tnum" style="color:${previewTokens.onHero}">
            +1.240,50 €
          </span>
        </div>

        <div
          class="preview-bars-card"
          style="background:${previewTokens.surfaceContainerLowest};border-color:${previewTokens.outlineVariant}"
        >
          <div class="preview-bar-row">
            <div class="preview-bar-meta">
              <span style="color:${previewTokens.onSurface}">${escapeHtml(t("appearance_preview_cat_1"))}</span>
              <span class="tnum" style="color:${previewTokens.onSurfaceVariant}">62%</span>
            </div>
            <div class="preview-bar-track" style="background:${previewTokens.surfaceContainerHigh}">
              <div class="preview-bar-fill" style="width:62%;background:${bar1Color}"></div>
            </div>
          </div>
          <div class="preview-bar-row">
            <div class="preview-bar-meta">
              <span style="color:${previewTokens.onSurface}">${escapeHtml(t("appearance_preview_cat_2"))}</span>
              <span class="tnum" style="color:${previewTokens.onSurfaceVariant}">38%</span>
            </div>
            <div class="preview-bar-track" style="background:${previewTokens.surfaceContainerHigh}">
              <div class="preview-bar-fill" style="width:38%;background:${bar2Color}"></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <main class="view-content appearance-content">
      <section class="card appearance-section">
        <h2 class="section-title">${escapeHtml(t("appearance_section_presets"))}</h2>
        <div class="presets-grid">
          ${presetCardsHtml}
        </div>
      </section>

      <section class="card appearance-section">
        <h2 class="section-title">${escapeHtml(t("appearance_section_theme_mode"))}</h2>
        <div class="segmented-control">
          ${themeModesHtml}
        </div>
      </section>

      <section class="card appearance-section">
        <h2 class="section-title">${escapeHtml(t("appearance_section_accent"))}</h2>
        <div class="swatches-wrap">
          ${accentHtml}
        </div>
      </section>

      <section class="card appearance-section">
        <h2 class="section-title">${escapeHtml(t("appearance_section_hero"))}</h2>
        <div class="gradients-grid">
          ${heroStylesHtml}
        </div>
      </section>

      <section class="card appearance-section">
        <h2 class="section-title">${escapeHtml(t("appearance_section_hero_text"))}</h2>
        <div class="tones-grid">
          ${heroTextTonesHtml}
        </div>
        <h2 class="section-title section-subtitle-gap">${escapeHtml(t("appearance_section_app_text"))}</h2>
        <div class="tones-grid">
          ${appTextTonesHtml}
        </div>
      </section>

      <section class="card appearance-section">
        <h2 class="section-title">${escapeHtml(t("appearance_section_bars"))}</h2>
        <div class="swatches-wrap">
          ${barStylesHtml}
        </div>
      </section>

      <section class="card appearance-section">
        <h2 class="section-title">${escapeHtml(t("appearance_section_cards"))}</h2>
        <div class="segmented-control">
          ${cardStylesHtml}
        </div>
      </section>

      <div class="appearance-reset-wrap">
        <button type="button" class="btn btn-secondary btn-full" data-action="reset-appearance">
          ${escapeHtml(t("appearance_reset_default"))}
        </button>
      </div>
    </main>
  `;
}
