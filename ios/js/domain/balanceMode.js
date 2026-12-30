/**
 * Modo de visualización del saldo en la Hero Card (paridad 100% con BalanceDisplayModeRepository.kt).
 */

export const BalanceDisplayMode = Object.freeze({
  MONTHLY_RESET: "monthly_reset",
  CUMULATIVE_BANK: "cumulative_bank"
});

const VALID_MODES = new Set(Object.values(BalanceDisplayMode));

export function normalizeBalanceDisplayMode(raw) {
  if (typeof raw !== "string") return BalanceDisplayMode.MONTHLY_RESET;
  const trimmed = raw.trim().toLowerCase();
  return VALID_MODES.has(trimmed) ? trimmed : BalanceDisplayMode.MONTHLY_RESET;
}
