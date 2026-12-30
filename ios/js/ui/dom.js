/**
 * Utilidades DOM seguras (anti-XSS estricto), helpers de fecha local y utilidades iOS PWA.
 */

import { formatCentsToEuros } from "../domain/money.js";

const HTML_ESCAPE_MAP = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;"
});

/**
 * Escapa estrictamente cualquier texto antes de interpolarlo en HTML.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"'`]/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Formatea céntimos enteros con signo explícito '+' para positivos:
 * 124050 -> "+1.240,50 €", -1450 -> "-14,50 €", 0 -> "0,00 €".
 */
export function formatSignedCentsToEuros(cents) {
  const formatted = formatCentsToEuros(cents);
  return cents > 0 ? `+${formatted}` : formatted;
}

/**
 * Convierte un timestamp (ms) a cadena "YYYY-MM-DD" en hora local para <input type="date">.
 */
export function timestampToDateInputValue(timestampMillis) {
  const d = new Date(timestampMillis);
  const y = String(d.getFullYear()).padStart(4, "0");
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Convierte una cadena "YYYY-MM-DD" en timestamp (ms) anclado a mediodía local (12:00:00)
 * para evitar saltos por horario de verano (DST). Conserva la hora original si coincide el mismo día.
 */
export function dateInputValueToTimestamp(dateStr, referenceTimestampMillis = null) {
  if (typeof dateStr !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  if (Number.isSafeInteger(referenceTimestampMillis)) {
    const ref = new Date(referenceTimestampMillis);
    if (ref.getFullYear() === year && ref.getMonth() + 1 === month && ref.getDate() === day) {
      return referenceTimestampMillis;
    }
  }

  const now = new Date();
  if (now.getFullYear() === year && now.getMonth() + 1 === month && now.getDate() === day) {
    return now.getTime();
  }

  const candidate = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() + 1 !== month ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return candidate.getTime();
}

/**
 * Detecta si la PWA está instalada y ejecutándose en modo standalone (iOS / navegador).
 */
export function isStandalonePwa() {
  if (typeof window === "undefined") return false;
  const mqStandalone = typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = typeof window.navigator !== "undefined" &&
    window.navigator.standalone === true;
  return Boolean(mqStandalone || iosStandalone);
}

/**
 * Descarga un archivo de texto 100% en cliente usando Blob + ObjectURL (0 peticiones de red).
 */
export function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Copia texto al portapapeles con fallback seguro compatible con iOS Safari.
 */
export async function copyTextToClipboard(text) {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback abajo
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * Genera el enlace plantilla para la automatización de Atajos de iOS (Apple Pay)
 * usando dinámicamente la ubicación actual de la PWA (sin URLs externas hardcodeadas).
 */
export function buildShortcutTemplateUrl() {
  if (typeof window === "undefined" || !window.location) {
    return "./?add=1&amount=IMPORTE&merchant=COMERCIO&type=EXPENSE&autosave=0";
  }
  const { origin, pathname, protocol } = window.location;
  const query = "?add=1&amount=IMPORTE&merchant=COMERCIO&type=EXPENSE&autosave=0";
  if (protocol === "file:" || origin === "null") {
    return `./index.html${query}`;
  }
  const cleanPath = pathname.endsWith("/index.html")
    ? pathname.slice(0, -10)
    : pathname;
  return `${origin}${cleanPath}${query}`;
}

/**
 * Delegación de eventos limpia sobre un contenedor.
 */
export function delegate(container, eventName, selector, handler) {
  const listener = (event) => {
    const target = event.target instanceof Element ? event.target.closest(selector) : null;
    if (target && container.contains(target)) {
      handler(event, target);
    }
  };
  container.addEventListener(eventName, listener);
  return () => container.removeEventListener(eventName, listener);
}
