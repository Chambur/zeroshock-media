/**
 * Sistema completo de Personalización Visual y tokens WCAG 2.1 AA de ZeroShock.
 * 100% paridad de IDs, 6 presets rápidos y paletas exactas Claro/Oscuro con
 * AppearanceConfig.kt y Color.kt de ZeroShock Android v1.7.
 */

export const AppThemeMode = Object.freeze({
  SYSTEM: "system",
  LIGHT: "light",
  DARK: "dark"
});

export const AccentColorPreset = Object.freeze({
  ZEROSHOCK_BLUE: "zeroshock_blue",
  EMERALD: "emerald",
  INDIGO: "indigo",
  OCEAN: "ocean",
  TERRACOTTA: "terracotta",
  BURGUNDY: "burgundy",
  GRAPHITE: "graphite"
});

export const HeroCardStyle = Object.freeze({
  ZEROSHOCK_BLUE: "zeroshock_blue",
  DEEP_NAVY: "deep_navy",
  EMERALD: "emerald",
  ROYAL_INDIGO: "royal_indigo",
  OCEAN_TEAL: "ocean_teal",
  SOBER_BURGUNDY: "sober_burgundy",
  DARK_SLATE: "dark_slate"
});

export const HeroTextTone = Object.freeze({
  PURE_WHITE: "pure_white",
  ICE_BLUE: "ice_blue",
  WARM_CREAM: "warm_cream"
});

export const AppTextTone = Object.freeze({
  SLATE: "slate",
  NAVY: "navy",
  SOFT_CHARCOAL: "soft_charcoal"
});

export const ExpenseBarColorStyle = Object.freeze({
  BY_CATEGORY: "by_category",
  MATCH_ACCENT: "match_accent",
  COBALT: "cobalt",
  EMERALD: "emerald",
  INDIGO: "indigo",
  CORAL: "coral",
  GRAPHITE: "graphite"
});

export const CardSurfaceStyle = Object.freeze({
  CLASSIC_WHITE: "classic_white",
  SOFT_TINT: "soft_tint",
  ACCENT_BORDER: "accent_border"
});

export const APPEARANCE_QUICK_PRESETS = Object.freeze([
  Object.freeze({
    id: "zeroshock_blue",
    accentColor: AccentColorPreset.ZEROSHOCK_BLUE,
    heroCardStyle: HeroCardStyle.ZEROSHOCK_BLUE,
    heroTextTone: HeroTextTone.PURE_WHITE,
    appTextTone: AppTextTone.SLATE,
    expenseBarColorStyle: ExpenseBarColorStyle.BY_CATEGORY,
    cardSurfaceStyle: CardSurfaceStyle.CLASSIC_WHITE
  }),
  Object.freeze({
    id: "emerald",
    accentColor: AccentColorPreset.EMERALD,
    heroCardStyle: HeroCardStyle.EMERALD,
    heroTextTone: HeroTextTone.PURE_WHITE,
    appTextTone: AppTextTone.SOFT_CHARCOAL,
    expenseBarColorStyle: ExpenseBarColorStyle.BY_CATEGORY,
    cardSurfaceStyle: CardSurfaceStyle.SOFT_TINT
  }),
  Object.freeze({
    id: "royal_indigo",
    accentColor: AccentColorPreset.INDIGO,
    heroCardStyle: HeroCardStyle.ROYAL_INDIGO,
    heroTextTone: HeroTextTone.ICE_BLUE,
    appTextTone: AppTextTone.NAVY,
    expenseBarColorStyle: ExpenseBarColorStyle.MATCH_ACCENT,
    cardSurfaceStyle: CardSurfaceStyle.SOFT_TINT
  }),
  Object.freeze({
    id: "ocean",
    accentColor: AccentColorPreset.OCEAN,
    heroCardStyle: HeroCardStyle.OCEAN_TEAL,
    heroTextTone: HeroTextTone.ICE_BLUE,
    appTextTone: AppTextTone.NAVY,
    expenseBarColorStyle: ExpenseBarColorStyle.BY_CATEGORY,
    cardSurfaceStyle: CardSurfaceStyle.CLASSIC_WHITE
  }),
  Object.freeze({
    id: "terracotta",
    accentColor: AccentColorPreset.TERRACOTTA,
    heroCardStyle: HeroCardStyle.SOBER_BURGUNDY,
    heroTextTone: HeroTextTone.WARM_CREAM,
    appTextTone: AppTextTone.SOFT_CHARCOAL,
    expenseBarColorStyle: ExpenseBarColorStyle.CORAL,
    cardSurfaceStyle: CardSurfaceStyle.CLASSIC_WHITE
  }),
  Object.freeze({
    id: "graphite",
    accentColor: AccentColorPreset.GRAPHITE,
    heroCardStyle: HeroCardStyle.DARK_SLATE,
    heroTextTone: HeroTextTone.PURE_WHITE,
    appTextTone: AppTextTone.SOFT_CHARCOAL,
    expenseBarColorStyle: ExpenseBarColorStyle.GRAPHITE,
    cardSurfaceStyle: CardSurfaceStyle.ACCENT_BORDER
  })
]);

export const DEFAULT_APPEARANCE = Object.freeze({
  themeMode: AppThemeMode.SYSTEM,
  accentColor: AccentColorPreset.ZEROSHOCK_BLUE,
  heroCardStyle: HeroCardStyle.ZEROSHOCK_BLUE,
  heroTextTone: HeroTextTone.PURE_WHITE,
  appTextTone: AppTextTone.SLATE,
  expenseBarColorStyle: ExpenseBarColorStyle.BY_CATEGORY,
  cardSurfaceStyle: CardSurfaceStyle.CLASSIC_WHITE
});

const VALID_THEME_MODES = new Set(Object.values(AppThemeMode));
const VALID_ACCENT_COLORS = new Set(Object.values(AccentColorPreset));
const VALID_HERO_STYLES = new Set(Object.values(HeroCardStyle));
const VALID_HERO_TEXT_TONES = new Set(Object.values(HeroTextTone));
const VALID_APP_TEXT_TONES = new Set(Object.values(AppTextTone));
const VALID_EXPENSE_BAR_STYLES = new Set(Object.values(ExpenseBarColorStyle));
const VALID_CARD_SURFACE_STYLES = new Set(Object.values(CardSurfaceStyle));

function pickValid(value, validSet, fallback) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return validSet.has(trimmed) ? trimmed : fallback;
}

export function normalizeAppearanceConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    themeMode: pickValid(src.themeMode, VALID_THEME_MODES, DEFAULT_APPEARANCE.themeMode),
    accentColor: pickValid(src.accentColor, VALID_ACCENT_COLORS, DEFAULT_APPEARANCE.accentColor),
    heroCardStyle: pickValid(src.heroCardStyle, VALID_HERO_STYLES, DEFAULT_APPEARANCE.heroCardStyle),
    heroTextTone: pickValid(src.heroTextTone, VALID_HERO_TEXT_TONES, DEFAULT_APPEARANCE.heroTextTone),
    appTextTone: pickValid(src.appTextTone, VALID_APP_TEXT_TONES, DEFAULT_APPEARANCE.appTextTone),
    expenseBarColorStyle: pickValid(
      src.expenseBarColorStyle,
      VALID_EXPENSE_BAR_STYLES,
      DEFAULT_APPEARANCE.expenseBarColorStyle
    ),
    cardSurfaceStyle: pickValid(
      src.cardSurfaceStyle,
      VALID_CARD_SURFACE_STYLES,
      DEFAULT_APPEARANCE.cardSurfaceStyle
    )
  };
}

/**
 * Aplica un preset rápido conservando `themeMode` actual del usuario.
 */
export function applyPreset(current, presetId) {
  const normalizedCurrent = normalizeAppearanceConfig(current);
  const preset = APPEARANCE_QUICK_PRESETS.find((p) => p.id === (typeof presetId === "string" ? presetId.trim() : ""));
  if (!preset) return normalizedCurrent;
  return {
    themeMode: normalizedCurrent.themeMode,
    accentColor: preset.accentColor,
    heroCardStyle: preset.heroCardStyle,
    heroTextTone: preset.heroTextTone,
    appTextTone: preset.appTextTone,
    expenseBarColorStyle: preset.expenseBarColorStyle,
    cardSurfaceStyle: preset.cardSurfaceStyle
  };
}

/**
 * Devuelve el preset rápido que coincide exactamente con los 6 atributos visuales
 * (independientemente de `themeMode`), o `null` si es personalizado manualmente.
 */
export function matchingPreset(config) {
  const c = normalizeAppearanceConfig(config);
  return APPEARANCE_QUICK_PRESETS.find(
    (p) =>
      c.accentColor === p.accentColor &&
      c.heroCardStyle === p.heroCardStyle &&
      c.heroTextTone === p.heroTextTone &&
      c.appTextTone === p.appTextTone &&
      c.expenseBarColorStyle === p.expenseBarColorStyle &&
      c.cardSurfaceStyle === p.cardSurfaceStyle
  ) ?? null;
}

// --- Utilidades de color sRGB & WCAG 2.1 ---

function parseHexRgb(hex) {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Color hex inválido: ${hex}`);
  }
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16)
  ];
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/**
 * Mezcla Porter-Duff source-over de `fgHex` con `alpha` sobre `bgHex` opaco (idéntico a Compose compositeOver).
 */
export function compositeOver(fgHex, alpha, bgHex) {
  const [fr, fg, fb] = parseHexRgb(fgHex);
  const [br, bg, bb] = parseHexRgb(bgHex);
  const inv = 1 - alpha;
  return rgbToHex(fr * alpha + br * inv, fg * alpha + bg * inv, fb * alpha + bb * inv);
}

function relativeLuminance(hex) {
  const [r8, g8, b8] = parseHexRgb(hex);
  const toLinear = (c8) => {
    const s = c8 / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
}

/**
 * Calcula la relación de contraste WCAG 2.1 entre dos colores hex "#RRGGBB" (1.0 a 21.0).
 */
export function wcagContrastRatio(hexA, hexB) {
  const lA = relativeLuminance(hexA);
  const lB = relativeLuminance(hexB);
  const lighter = Math.max(lA, lB);
  const darker = Math.min(lA, lB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Elige entre blanco puro ("#FFFFFF") y tinta oscura ("#0F172A") el color con mayor contraste WCAG
 * sobre `bgHex`, garantizando >= 4.5:1 sobre todos los colores de swatch sólidos.
 */
export function pickHighContrastInk(bgHex) {
  return wcagContrastRatio(bgHex, "#FFFFFF") >= wcagContrastRatio(bgHex, "#0F172A")
    ? "#FFFFFF"
    : "#0F172A";
}

// --- Tablas exactas de tokens desde Color.kt ---

const ACCENT_PALETTES_LIGHT = Object.freeze({
  [AccentColorPreset.ZEROSHOCK_BLUE]: {
    primary: "#155EEF",
    onPrimary: "#FFFFFF",
    primaryContainer: "#DBEAFE",
    onPrimaryContainer: "#0B2E6B",
    secondary: "#3B5578",
    onSecondary: "#FFFFFF",
    secondaryContainer: "#E6F0FA",
    onSecondaryContainer: "#1E3A5F",
    tertiary: "#0369A1",
    onTertiary: "#FFFFFF",
    tertiaryContainer: "#E0F2FE",
    onTertiaryContainer: "#0C4A6E",
    inversePrimary: "#93C5FD"
  },
  [AccentColorPreset.EMERALD]: {
    primary: "#057A55",
    onPrimary: "#FFFFFF",
    primaryContainer: "#D1FAE5",
    onPrimaryContainer: "#064E3B",
    secondary: "#366355",
    onSecondary: "#FFFFFF",
    secondaryContainer: "#E4F5EE",
    onSecondaryContainer: "#164236",
    tertiary: "#0F766E",
    onTertiary: "#FFFFFF",
    tertiaryContainer: "#CCFBF1",
    onTertiaryContainer: "#134E4A",
    inversePrimary: "#6EE7B7"
  },
  [AccentColorPreset.INDIGO]: {
    primary: "#4338CA",
    onPrimary: "#FFFFFF",
    primaryContainer: "#E0E7FF",
    onPrimaryContainer: "#1E1B4B",
    secondary: "#504E7A",
    onSecondary: "#FFFFFF",
    secondaryContainer: "#ECEEFE",
    onSecondaryContainer: "#282752",
    tertiary: "#4F46E5",
    onTertiary: "#FFFFFF",
    tertiaryContainer: "#EEF2FF",
    onTertiaryContainer: "#312E81",
    inversePrimary: "#A5B4FC"
  },
  [AccentColorPreset.OCEAN]: {
    primary: "#0E7490",
    onPrimary: "#FFFFFF",
    primaryContainer: "#CFFAFE",
    onPrimaryContainer: "#164E63",
    secondary: "#366170",
    onSecondary: "#FFFFFF",
    secondaryContainer: "#E2F4F8",
    onSecondaryContainer: "#173E4C",
    tertiary: "#0369A1",
    onTertiary: "#FFFFFF",
    tertiaryContainer: "#E0F2FE",
    onTertiaryContainer: "#0C4A6E",
    inversePrimary: "#67E8F9"
  },
  [AccentColorPreset.TERRACOTTA]: {
    primary: "#C2410C",
    onPrimary: "#FFFFFF",
    primaryContainer: "#FFEDD5",
    onPrimaryContainer: "#7C2D12",
    secondary: "#7D5140",
    onSecondary: "#FFFFFF",
    secondaryContainer: "#FBECE3",
    onSecondaryContainer: "#4E2A1B",
    tertiary: "#B45309",
    onTertiary: "#FFFFFF",
    tertiaryContainer: "#FEF3C7",
    onTertiaryContainer: "#78350F",
    inversePrimary: "#FDBA74"
  },
  [AccentColorPreset.BURGUNDY]: {
    primary: "#9F1239",
    onPrimary: "#FFFFFF",
    primaryContainer: "#FFE4E6",
    onPrimaryContainer: "#650B25",
    secondary: "#7A4856",
    onSecondary: "#FFFFFF",
    secondaryContainer: "#FBE9EE",
    onSecondaryContainer: "#4D1D2C",
    tertiary: "#BE185D",
    onTertiary: "#FFFFFF",
    tertiaryContainer: "#FCE7F3",
    onTertiaryContainer: "#701A43",
    inversePrimary: "#FDA4AF"
  },
  [AccentColorPreset.GRAPHITE]: {
    primary: "#334155",
    onPrimary: "#FFFFFF",
    primaryContainer: "#E2E8F0",
    onPrimaryContainer: "#0F172A",
    secondary: "#475569",
    onSecondary: "#FFFFFF",
    secondaryContainer: "#EDF2F7",
    onSecondaryContainer: "#1E293B",
    tertiary: "#4B5563",
    onTertiary: "#FFFFFF",
    tertiaryContainer: "#E5E7EB",
    onTertiaryContainer: "#1F2937",
    inversePrimary: "#CBD5E1"
  }
});

const ACCENT_PALETTES_DARK = Object.freeze({
  [AccentColorPreset.ZEROSHOCK_BLUE]: {
    primary: "#60A5FA",
    onPrimary: "#062147",
    primaryContainer: "#133A7C",
    onPrimaryContainer: "#EBF3FF",
    secondary: "#94B8E0",
    onSecondary: "#0C223D",
    secondaryContainer: "#1B2D47",
    onSecondaryContainer: "#D6E6F9",
    tertiary: "#38BDF8",
    onTertiary: "#082F49",
    tertiaryContainer: "#0C3B56",
    onTertiaryContainer: "#E0F2FE",
    inversePrimary: "#155EEF"
  },
  [AccentColorPreset.EMERALD]: {
    primary: "#34D399",
    onPrimary: "#042F22",
    primaryContainer: "#0B4A38",
    onPrimaryContainer: "#D1FAE5",
    secondary: "#84C4AE",
    onSecondary: "#0B2920",
    secondaryContainer: "#15332B",
    onSecondaryContainer: "#CDEEE1",
    tertiary: "#2DD4BF",
    onTertiary: "#042F2E",
    tertiaryContainer: "#11423F",
    onTertiaryContainer: "#CCFBF1",
    inversePrimary: "#057A55"
  },
  [AccentColorPreset.INDIGO]: {
    primary: "#818CF8",
    onPrimary: "#141242",
    primaryContainer: "#2B277A",
    onPrimaryContainer: "#E0E7FF",
    secondary: "#A5A8D6",
    onSecondary: "#1B1C40",
    secondaryContainer: "#22244A",
    onSecondaryContainer: "#DCE0FC",
    tertiary: "#A5B4FC",
    onTertiary: "#1E1B4B",
    tertiaryContainer: "#2E2D6E",
    onTertiaryContainer: "#EEF2FF",
    inversePrimary: "#4338CA"
  },
  [AccentColorPreset.OCEAN]: {
    primary: "#22D3EE",
    onPrimary: "#042D38",
    primaryContainer: "#0D4B5E",
    onPrimaryContainer: "#CFFAFE",
    secondary: "#84BFD0",
    onSecondary: "#0B2731",
    secondaryContainer: "#15333E",
    onSecondaryContainer: "#CEEAF3",
    tertiary: "#38BDF8",
    onTertiary: "#082F49",
    tertiaryContainer: "#0C3B56",
    onTertiaryContainer: "#E0F2FE",
    inversePrimary: "#0E7490"
  },
  [AccentColorPreset.TERRACOTTA]: {
    primary: "#FB923C",
    onPrimary: "#431407",
    primaryContainer: "#7C2D12",
    onPrimaryContainer: "#FFEDD5",
    secondary: "#D6A590",
    onSecondary: "#381C11",
    secondaryContainer: "#3B241C",
    onSecondaryContainer: "#F6DEC9",
    tertiary: "#FBBF24",
    onTertiary: "#451A03",
    tertiaryContainer: "#5C3409",
    onTertiaryContainer: "#FEF3C7",
    inversePrimary: "#C2410C"
  },
  [AccentColorPreset.BURGUNDY]: {
    primary: "#FB7185",
    onPrimary: "#4C0519",
    primaryContainer: "#7A1030",
    onPrimaryContainer: "#FFE4E6",
    secondary: "#D49AA8",
    onSecondary: "#3B1320",
    secondaryContainer: "#3A1D27",
    onSecondaryContainer: "#F7D7DF",
    tertiary: "#F472B6",
    onTertiary: "#4A072B",
    tertiaryContainer: "#63153F",
    onTertiaryContainer: "#FCE7F3",
    inversePrimary: "#9F1239"
  },
  [AccentColorPreset.GRAPHITE]: {
    primary: "#CBD5E1",
    onPrimary: "#0F172A",
    primaryContainer: "#334155",
    onPrimaryContainer: "#F1F5F9",
    secondary: "#94A3B8",
    onSecondary: "#0F172A",
    secondaryContainer: "#1E293B",
    onSecondaryContainer: "#E2E8F0",
    tertiary: "#9CA3AF",
    onTertiary: "#111827",
    tertiaryContainer: "#2D3748",
    onTertiaryContainer: "#F3F4F6",
    inversePrimary: "#334155"
  }
});

const HERO_GRADIENTS_LIGHT = Object.freeze({
  [HeroCardStyle.ZEROSHOCK_BLUE]: ["#155EEF", "#0B3B8C"],
  [HeroCardStyle.DEEP_NAVY]: ["#1E3A8A", "#0F172A"],
  [HeroCardStyle.EMERALD]: ["#057A55", "#064E3B"],
  [HeroCardStyle.ROYAL_INDIGO]: ["#4338CA", "#1E1B4B"],
  [HeroCardStyle.OCEAN_TEAL]: ["#0E7490", "#134E4A"],
  [HeroCardStyle.SOBER_BURGUNDY]: ["#9F1239", "#4C0519"],
  [HeroCardStyle.DARK_SLATE]: ["#334155", "#0F172A"]
});

const HERO_GRADIENTS_DARK = Object.freeze({
  [HeroCardStyle.ZEROSHOCK_BLUE]: ["#1B4FD6", "#0E2A66"],
  [HeroCardStyle.DEEP_NAVY]: ["#172554", "#090F24"],
  [HeroCardStyle.EMERALD]: ["#046C4E", "#043326"],
  [HeroCardStyle.ROYAL_INDIGO]: ["#3730A3", "#17153B"],
  [HeroCardStyle.OCEAN_TEAL]: ["#155E75", "#0B3338"],
  [HeroCardStyle.SOBER_BURGUNDY]: ["#881337", "#3B0718"],
  [HeroCardStyle.DARK_SLATE]: ["#263244", "#0D1522"]
});

export function resolveHeroGradient(style, isDark) {
  const map = isDark ? HERO_GRADIENTS_DARK : HERO_GRADIENTS_LIGHT;
  return map[style] ?? map[HeroCardStyle.ZEROSHOCK_BLUE];
}

export function resolveHeroTextColors(tone, isDark) {
  switch (tone) {
    case HeroTextTone.ICE_BLUE:
      return isDark
        ? { onHero: "#E8F6FF", onHeroMuted: "#CBEBFF" }
        : { onHero: "#F0F9FF", onHeroMuted: "#DFF2FE" };
    case HeroTextTone.WARM_CREAM:
      return isDark
        ? { onHero: "#FFFBEB", onHeroMuted: "#FDE68A" }
        : { onHero: "#FFFBEB", onHeroMuted: "#FEF3C7" };
    case HeroTextTone.PURE_WHITE:
    default:
      return isDark
        ? { onHero: "#FFFFFF", onHeroMuted: "#E2EEFF" }
        : { onHero: "#FFFFFF", onHeroMuted: "#EFF6FF" };
  }
}

export function resolveAppTextColors(tone, isDark) {
  if (!isDark) {
    switch (tone) {
      case AppTextTone.NAVY:
        return { onSurface: "#0A2454", onSurfaceVariant: "#375480" };
      case AppTextTone.SOFT_CHARCOAL:
        return { onSurface: "#1F2937", onSurfaceVariant: "#525B68" };
      case AppTextTone.SLATE:
      default:
        return { onSurface: "#0F172A", onSurfaceVariant: "#475569" };
    }
  }
  switch (tone) {
    case AppTextTone.NAVY:
      return { onSurface: "#E6F0FF", onSurfaceVariant: "#8EAED6" };
    case AppTextTone.SOFT_CHARCOAL:
      return { onSurface: "#ECEFF3", onSurfaceVariant: "#9CA3AF" };
    case AppTextTone.SLATE:
    default:
      return { onSurface: "#F1F5F9", onSurfaceVariant: "#94A3B8" };
  }
}

export function resolveExpenseBarOverride(style, primaryColor, isDark) {
  switch (style) {
    case ExpenseBarColorStyle.BY_CATEGORY:
      return null;
    case ExpenseBarColorStyle.MATCH_ACCENT:
      return primaryColor;
    case ExpenseBarColorStyle.COBALT:
      return isDark ? "#60A5FA" : "#155EEF";
    case ExpenseBarColorStyle.EMERALD:
      return isDark ? "#34D399" : "#059669";
    case ExpenseBarColorStyle.INDIGO:
      return isDark ? "#818CF8" : "#4F46E5";
    case ExpenseBarColorStyle.CORAL:
      return isDark ? "#FB923C" : "#EA580C";
    case ExpenseBarColorStyle.GRAPHITE:
      return isDark ? "#94A3B8" : "#475569";
    default:
      return null;
  }
}

function resolveSurfaceTokens(style, primaryColor, isDark) {
  if (!isDark) {
    if (style === CardSurfaceStyle.SOFT_TINT) {
      const bg = compositeOver(primaryColor, 0.06, "#F7F9FC");
      const card = compositeOver(primaryColor, 0.04, "#FFFFFF");
      const container = compositeOver(primaryColor, 0.09, "#FFFFFF");
      const high = compositeOver(primaryColor, 0.13, "#FFFFFF");
      const highest = compositeOver(primaryColor, 0.17, "#FFFFFF");
      const border = compositeOver(primaryColor, 0.18, "#FFFFFF");
      return {
        background: bg,
        surface: bg,
        surfaceVariant: high,
        surfaceContainerLowest: card,
        surfaceContainerLow: card,
        surfaceContainer: container,
        surfaceContainerHigh: high,
        surfaceContainerHighest: highest,
        surfaceBright: "#FFFFFF",
        surfaceDim: highest,
        outline: "#94A3B8",
        outlineVariant: border
      };
    }
    if (style === CardSurfaceStyle.ACCENT_BORDER) {
      return {
        background: "#F5F8FC",
        surface: "#F5F8FC",
        surfaceVariant: "#E3ECF7",
        surfaceContainerLowest: "#FFFFFF",
        surfaceContainerLow: "#FFFFFF",
        surfaceContainer: "#EEF4FB",
        surfaceContainerHigh: "#E3ECF7",
        surfaceContainerHighest: "#D8E4F2",
        surfaceBright: "#FFFFFF",
        surfaceDim: "#D8E4F2",
        outline: compositeOver(primaryColor, 0.52, "#FFFFFF"),
        outlineVariant: compositeOver(primaryColor, 0.34, "#FFFFFF")
      };
    }
    return {
      background: "#F5F8FC",
      surface: "#F5F8FC",
      surfaceVariant: "#E3ECF7",
      surfaceContainerLowest: "#FFFFFF",
      surfaceContainerLow: "#FFFFFF",
      surfaceContainer: "#EEF4FB",
      surfaceContainerHigh: "#E3ECF7",
      surfaceContainerHighest: "#D8E4F2",
      surfaceBright: "#FFFFFF",
      surfaceDim: "#D8E4F2",
      outline: "#94A3B8",
      outlineVariant: "#DCE6F2"
    };
  }

  if (style === CardSurfaceStyle.SOFT_TINT) {
    const bg = compositeOver(primaryColor, 0.05, "#0A101D");
    const card = compositeOver(primaryColor, 0.09, "#111A2B");
    const container = compositeOver(primaryColor, 0.13, "#162238");
    const high = compositeOver(primaryColor, 0.17, "#1C2A43");
    const highest = compositeOver(primaryColor, 0.22, "#233350");
    const border = compositeOver(primaryColor, 0.26, "#1A2842");
    return {
      background: bg,
      surface: bg,
      surfaceVariant: high,
      surfaceContainerLowest: card,
      surfaceContainerLow: card,
      surfaceContainer: container,
      surfaceContainerHigh: high,
      surfaceContainerHighest: highest,
      surfaceBright: highest,
      surfaceDim: bg,
      outline: "#475569",
      outlineVariant: border
    };
  }
  if (style === CardSurfaceStyle.ACCENT_BORDER) {
    return {
      background: "#0B1220",
      surface: "#0B1220",
      surfaceVariant: "#1F2E48",
      surfaceContainerLowest: "#121C2E",
      surfaceContainerLow: "#121C2E",
      surfaceContainer: "#18243A",
      surfaceContainerHigh: "#1F2E48",
      surfaceContainerHighest: "#283A58",
      surfaceBright: "#283A58",
      surfaceDim: "#0B1220",
      outline: compositeOver(primaryColor, 0.60, "#121C2E"),
      outlineVariant: compositeOver(primaryColor, 0.42, "#121C2E")
    };
  }
  return {
    background: "#0B1220",
    surface: "#0B1220",
    surfaceVariant: "#1F2E48",
    surfaceContainerLowest: "#121C2E",
    surfaceContainerLow: "#121C2E",
    surfaceContainer: "#18243A",
    surfaceContainerHigh: "#1F2E48",
    surfaceContainerHighest: "#283A58",
    surfaceBright: "#283A58",
    surfaceDim: "#0B1220",
    outline: "#475569",
    outlineVariant: "#22324D"
  };
}

export function resolveAccentTokens(preset, isDark) {
  const table = isDark ? ACCENT_PALETTES_DARK : ACCENT_PALETTES_LIGHT;
  return table[preset] ?? table[AccentColorPreset.ZEROSHOCK_BLUE];
}

/**
 * Resuelve todos los tokens de tema (superficies, textos, acento, hero y colores semánticos financieros)
 * listos para inyectar como variables CSS o verificar en tests WCAG.
 */
export function resolveThemeTokens(config, isDark) {
  const c = normalizeAppearanceConfig(config);
  const accent = resolveAccentTokens(c.accentColor, isDark);
  const surfaces = resolveSurfaceTokens(c.cardSurfaceStyle, accent.primary, isDark);
  const [heroGradientStart, heroGradientEnd] = resolveHeroGradient(c.heroCardStyle, isDark);
  const heroText = resolveHeroTextColors(c.heroTextTone, isDark);
  const appText = resolveAppTextColors(c.appTextTone, isDark);
  const expenseBarOverride = resolveExpenseBarOverride(c.expenseBarColorStyle, accent.primary, isDark);

  return {
    isDark: Boolean(isDark),
    ...accent,
    ...surfaces,
    onBackground: appText.onSurface,
    onSurface: appText.onSurface,
    onSurfaceVariant: appText.onSurfaceVariant,
    inverseSurface: isDark ? "#F1F5F9" : "#0F172A",
    inverseOnSurface: isDark ? "#0F172A" : "#F1F5F9",
    error: isDark ? "#F87171" : "#C62828",
    onError: isDark ? "#450A0A" : "#FFFFFF",
    errorContainer: isDark ? "#7F1D1D" : "#FEE2E2",
    onErrorContainer: isDark ? "#FEE2E2" : "#7F1D1D",
    heroGradientStart,
    heroGradientEnd,
    onHero: heroText.onHero,
    onHeroMuted: heroText.onHeroMuted,
    income: isDark ? "#4ADE80" : "#15803D",
    incomeContainer: isDark ? "#143A26" : "#DCFCE7",
    expense: isDark ? "#F87171" : "#C62828",
    expenseContainer: isDark ? "#3D1A1F" : "#FEE2E2",
    expenseBarOverride
  };
}
