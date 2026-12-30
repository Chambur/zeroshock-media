/**
 * Almacén de preferencias locales de ZeroShock iOS (localStorage con fallback en memoria para tests Node).
 * Mantiene `balanceDisplayMode` totalmente independiente del restablecimiento de `appearance`,
 * y preserva metadatos de Android (`enabledPackages`, `customApps`) para round-trip limpio de Backup JSON.
 */

import { DEFAULT_APPEARANCE, normalizeAppearanceConfig } from "../domain/appearance.js";
import { BalanceDisplayMode, normalizeBalanceDisplayMode } from "../domain/balanceMode.js";

const KEYS = Object.freeze({
  APPEARANCE: "zeroshock.appearance",
  BALANCE_MODE: "zeroshock.balanceDisplayMode",
  LANGUAGE: "zeroshock.language",
  ANDROID_NOTIFICATION_META: "zeroshock.androidNotificationMeta"
});

const VALID_LANGUAGES = new Set(["system", "es", "en"]);

function normalizeLanguage(raw) {
  if (typeof raw !== "string") return "system";
  const lower = raw.trim().toLowerCase();
  return VALID_LANGUAGES.has(lower) ? lower : "system";
}

function normalizeAndroidMeta(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const enabledPackages = Array.isArray(src.enabledPackages)
    ? [...new Set(src.enabledPackages.filter((p) => typeof p === "string" && p.trim().length > 0).map((p) => p.trim()))].sort()
    : [];
  const customApps = {};
  if (src.customApps && typeof src.customApps === "object" && !Array.isArray(src.customApps)) {
    for (const [k, v] of Object.entries(src.customApps)) {
      if (typeof k === "string" && k.trim().length > 0 && typeof v === "string") {
        customApps[k.trim()] = v.trim();
      }
    }
  }
  return { enabledPackages, customApps };
}

class MemoryStorageBackend {
  constructor() {
    this._map = new Map();
  }
  getItem(key) {
    return this._map.has(key) ? this._map.get(key) : null;
  }
  setItem(key, value) {
    this._map.set(key, String(value));
  }
  removeItem(key) {
    this._map.delete(key);
  }
}

function resolveDefaultBackend() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.localStorage) {
      const probeKey = "__zeroshock_probe__";
      globalThis.localStorage.setItem(probeKey, "1");
      globalThis.localStorage.removeItem(probeKey);
      return globalThis.localStorage;
    }
  } catch {
    // Safari privado o entorno sin localStorage -> fallback en memoria
  }
  return new MemoryStorageBackend();
}

export class PreferencesStore {
  constructor(storageBackend = resolveDefaultBackend()) {
    this._storage = storageBackend;
  }

  _readJson(key) {
    const raw = this._storage.getItem(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  _writeJson(key, value) {
    this._storage.setItem(key, JSON.stringify(value));
  }

  // --- Apariencia ---

  getAppearance() {
    const raw = this._readJson(KEYS.APPEARANCE);
    return normalizeAppearanceConfig(raw);
  }

  setAppearance(config) {
    const normalized = normalizeAppearanceConfig(config);
    this._writeJson(KEYS.APPEARANCE, normalized);
    return normalized;
  }

  /**
   * Restablece únicamente los ajustes visuales de apariencia sin tocar `balanceDisplayMode` ni idioma.
   */
  resetAppearance() {
    const def = normalizeAppearanceConfig(DEFAULT_APPEARANCE);
    this._writeJson(KEYS.APPEARANCE, def);
    return def;
  }

  // --- Modo de saldo (independiente de Apariencia) ---

  getBalanceDisplayMode() {
    const raw = this._storage.getItem(KEYS.BALANCE_MODE);
    return normalizeBalanceDisplayMode(raw);
  }

  setBalanceDisplayMode(mode) {
    const normalized = normalizeBalanceDisplayMode(mode);
    this._storage.setItem(KEYS.BALANCE_MODE, normalized);
    return normalized;
  }

  resetBalanceDisplayMode() {
    return this.setBalanceDisplayMode(BalanceDisplayMode.MONTHLY_RESET);
  }

  // --- Idioma ---

  getLanguage() {
    const raw = this._storage.getItem(KEYS.LANGUAGE);
    return normalizeLanguage(raw);
  }

  setLanguage(lang) {
    const normalized = normalizeLanguage(lang);
    this._storage.setItem(KEYS.LANGUAGE, normalized);
    return normalized;
  }

  // --- Preservación de metadatos de notificaciones Android (round-trip Backup JSON) ---

  getAndroidNotificationMeta() {
    const raw = this._readJson(KEYS.ANDROID_NOTIFICATION_META);
    return normalizeAndroidMeta(raw);
  }

  setAndroidNotificationMeta(meta) {
    const normalized = normalizeAndroidMeta(meta);
    this._writeJson(KEYS.ANDROID_NOTIFICATION_META, normalized);
    return normalized;
  }
}

export class MemoryPreferencesStore extends PreferencesStore {
  constructor() {
    super(new MemoryStorageBackend());
  }
}
