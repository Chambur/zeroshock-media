/**
 * Categorías base de ZeroShock (100% paridad de IDs, nombres, iconos y colores con Android DefaultCategories.kt).
 * Módulo puro ES2022 sin dependencias de DOM, window ni red.
 */

export const ID_FOOD = 1;
export const ID_FUEL = 2;
export const ID_LEISURE = 3;
export const ID_HOUSING = 4;
export const ID_TRANSPORT = 5;
export const ID_HEALTH = 6;
export const ID_SHOPPING = 7;
export const ID_INCOME = 8;
export const ID_OTHER = 9;

export const DEFAULT_CATEGORIES = Object.freeze([
  Object.freeze({
    id: ID_FOOD,
    name: "Comida/Supermercado",
    iconName: "shopping_cart",
    colorHex: 0xFF4CAF50,
    isDefault: true
  }),
  Object.freeze({
    id: ID_FUEL,
    name: "Combustible",
    iconName: "local_gas_station",
    colorHex: 0xFFFF9800,
    isDefault: true
  }),
  Object.freeze({
    id: ID_LEISURE,
    name: "Ocio",
    iconName: "sports_esports",
    colorHex: 0xFF9C27B0,
    isDefault: true
  }),
  Object.freeze({
    id: ID_HOUSING,
    name: "Vivienda/Alquiler",
    iconName: "home",
    colorHex: 0xFF3F51B5,
    isDefault: true
  }),
  Object.freeze({
    id: ID_TRANSPORT,
    name: "Transporte",
    iconName: "directions_bus",
    colorHex: 0xFF009688,
    isDefault: true
  }),
  Object.freeze({
    id: ID_HEALTH,
    name: "Salud",
    iconName: "medical_services",
    colorHex: 0xFFE91E63,
    isDefault: true
  }),
  Object.freeze({
    id: ID_SHOPPING,
    name: "Compras",
    iconName: "shopping_bag",
    colorHex: 0xFF2196F3,
    isDefault: true
  }),
  Object.freeze({
    id: ID_INCOME,
    name: "Nómina/Ingresos",
    iconName: "account_balance_wallet",
    colorHex: 0xFF2E7D32,
    isDefault: true
  }),
  Object.freeze({
    id: ID_OTHER,
    name: "Otros",
    iconName: "category",
    colorHex: 0xFF607D8B,
    isDefault: true
  })
]);

export const OTHER_CATEGORY = DEFAULT_CATEGORIES.find((cat) => cat.id === ID_OTHER);

export const SELECTABLE_ICONS = Object.freeze([
  "category",
  "shopping_cart",
  "restaurant",
  "coffee",
  "local_gas_station",
  "directions_bus",
  "home",
  "sports_esports",
  "subscriptions",
  "shopping_bag",
  "checkroom",
  "medical_services",
  "fitness_center",
  "pets",
  "school",
  "flight",
  "child_care",
  "card_giftcard",
  "build",
  "savings",
  "account_balance_wallet"
]);

export const SELECTABLE_COLORS = Object.freeze([
  0xFF4CAF50,
  0xFF2E7D32,
  0xFF009688,
  0xFF00BCD4,
  0xFF2196F3,
  0xFF3F51B5,
  0xFF673AB7,
  0xFF9C27B0,
  0xFFE91E63,
  0xFFF44336,
  0xFFFF5722,
  0xFFFF9800,
  0xFF795548,
  0xFF607D8B
]);

export function getDefaultCategoryById(id) {
  return DEFAULT_CATEGORIES.find((cat) => cat.id === id) ?? null;
}

/**
 * Convierte un color entero ARGB 0xFFRRGGBB (compatible con Android) a formato CSS "#RRGGBB".
 */
export function colorHexToCss(colorHex) {
  if (typeof colorHex === "string") {
    const trimmed = colorHex.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
      return trimmed.toUpperCase();
    }
  }
  const rgb = Number.isInteger(colorHex) ? (colorHex & 0xFFFFFF) : 0x607D8B;
  return `#${rgb.toString(16).padStart(6, "0").toUpperCase()}`;
}
