// rules.js — pure business rules (shared across routes and unit-tested directly)

const XP_PER_LEVEL = 500;
const COINS_PER_XP = 50;

/**
 * Convert Persian/Arabic numerals and decimal separator to ASCII equivalents.
 */
function normalizeDigits(str) {
  if (str == null) return str;
  return String(str)
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/٫/g, '.');
}

/**
 * Adherence % = done ticks ÷ expected ticks (clamped 0..100).
 * Overall = rounded average of the non-null metrics (0 if neither exists).
 */
function computeAdherence(expectedEx, doneEx, expectedMeals, doneMeals) {
  const pct = (expected, done) =>
    expected > 0 ? Math.min(100, Math.round((done / expected) * 100)) : null;
  const ex = pct(expectedEx, doneEx);
  const di = pct(expectedMeals, doneMeals);
  const parts = [ex, di].filter((x) => x !== null);
  return {
    exercise: ex,
    diet: di,
    overall: parts.length ? Math.round(parts.reduce((s, x) => s + x, 0) / parts.length) : 0,
  };
}

/**
 * Compute level, remaining XP within current level, and coins from total XP.
 */
function computeGameStats(totalXp) {
  const xp = Math.max(0, Number(totalXp) || 0);
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  return {
    xp,
    level,
    xp_into_level: xp - (level - 1) * XP_PER_LEVEL,
    xp_per_level: XP_PER_LEVEL,
    coins: Math.floor(xp / COINS_PER_XP),
  };
}

module.exports = {
  XP_PER_LEVEL,
  COINS_PER_XP,
  normalizeDigits,
  computeAdherence,
  computeGameStats,
};
