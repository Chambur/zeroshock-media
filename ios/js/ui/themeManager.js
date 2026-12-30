/**
 * Gestor de tema dinámico en vivo para ZeroShock iOS.
 * Inyecta todos los tokens WCAG 2.1 AA desde resolveThemeTokens(appearance, isDark)
 * en :root, actualiza <meta name="theme-color"> y escucha prefers-color-scheme.
 */

import { AppThemeMode, normalizeAppearanceConfig, resolveThemeTokens } from "../domain/appearance.js";

const CSS_VAR_MAP = Object.freeze({
  primary: "--zs-primary",
  onPrimary: "--zs-on-primary",
  primaryContainer: "--zs-primary-container",
  onPrimaryContainer: "--zs-on-primary-container",
  secondary: "--zs-secondary",
  onSecondary: "--zs-on-secondary",
  secondaryContainer: "--zs-secondary-container",
  onSecondaryContainer: "--zs-on-secondary-container",
  tertiary: "--zs-tertiary",
  onTertiary: "--zs-on-tertiary",
  tertiaryContainer: "--zs-tertiary-container",
  onTertiaryContainer: "--zs-on-tertiary-container",
  inversePrimary: "--zs-inverse-primary",
  background: "--zs-bg",
  surface: "--zs-surface",
  surfaceVariant: "--zs-surface-variant",
  surfaceContainerLowest: "--zs-card",
  surfaceContainerLow: "--zs-card-low",
  surfaceContainer: "--zs-container",
  surfaceContainerHigh: "--zs-container-high",
  surfaceContainerHighest: "--zs-container-highest",
  surfaceBright: "--zs-surface-bright",
  surfaceDim: "--zs-surface-dim",
  outline: "--zs-outline",
  outlineVariant: "--zs-border",
  onBackground: "--zs-text",
  onSurface: "--zs-text",
  onSurfaceVariant: "--zs-text-muted",
  inverseSurface: "--zs-inverse-surface",
  inverseOnSurface: "--zs-inverse-on-surface",
  error: "--zs-error",
  onError: "--zs-on-error",
  errorContainer: "--zs-error-container",
  onErrorContainer: "--zs-on-error-container",
  heroGradientStart: "--zs-hero-start",
  heroGradientEnd: "--zs-hero-end",
  onHero: "--zs-on-hero",
  onHeroMuted: "--zs-on-hero-muted",
  income: "--zs-income",
  incomeContainer: "--zs-income-container",
  expense: "--zs-expense",
  expenseContainer: "--zs-expense-container"
});

export function resolveIsDark(appearance, mediaQuery) {
  const cfg = normalizeAppearanceConfig(appearance);
  if (cfg.themeMode === AppThemeMode.DARK) return true;
  if (cfg.themeMode === AppThemeMode.LIGHT) return false;
  if (mediaQuery) return Boolean(mediaQuery.matches);
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  return false;
}

export class ThemeManager {
  constructor(onThemeChanged = null) {
    this._appearance = normalizeAppearanceConfig(null);
    this._onThemeChanged = onThemeChanged;
    this._mediaQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    this._tokens = resolveThemeTokens(this._appearance, resolveIsDark(this._appearance, this._mediaQuery));

    this._handleSystemChange = () => {
      if (this._appearance.themeMode === AppThemeMode.SYSTEM) {
        this.apply(this._appearance);
        if (typeof this._onThemeChanged === "function") {
          this._onThemeChanged(this._tokens);
        }
      }
    };

    if (this._mediaQuery) {
      if (typeof this._mediaQuery.addEventListener === "function") {
        this._mediaQuery.addEventListener("change", this._handleSystemChange);
      } else if (typeof this._mediaQuery.addListener === "function") {
        this._mediaQuery.addListener(this._handleSystemChange);
      }
    }
  }

  get tokens() {
    return this._tokens;
  }

  get isDark() {
    return this._tokens.isDark;
  }

  apply(appearance) {
    this._appearance = normalizeAppearanceConfig(appearance);
    const isDark = resolveIsDark(this._appearance, this._mediaQuery);
    const tokens = resolveThemeTokens(this._appearance, isDark);
    this._tokens = tokens;

    if (typeof document !== "undefined" && document.documentElement) {
      const root = document.documentElement;
      root.dataset.theme = isDark ? "dark" : "light";
      root.dataset.cardStyle = this._appearance.cardSurfaceStyle;
      root.style.colorScheme = isDark ? "dark" : "light";
      for (const [tokenKey, cssVar] of Object.entries(CSS_VAR_MAP)) {
        if (tokens[tokenKey]) {
          root.style.setProperty(cssVar, tokens[tokenKey]);
        }
      }
      if (tokens.expenseBarOverride) {
        root.style.setProperty("--zs-bar-override", tokens.expenseBarOverride);
      } else {
        root.style.removeProperty("--zs-bar-override");
      }

      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute("content", tokens.background);
      }
      const metaIosBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (metaIosBar) {
        metaIosBar.setAttribute("content", isDark ? "black-translucent" : "default");
      }
    }

    return tokens;
  }
}
