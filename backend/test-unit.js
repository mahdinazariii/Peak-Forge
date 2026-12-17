/* Unit tests for pure business rules (no DB or HTTP server required) */
const assert = require('assert');
const { normalizeDigits, computeAdherence, computeGameStats, XP_PER_LEVEL } = require('./src/rules');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`PASS  ${name}`);
    passed++;
  } catch (err) {
    console.log(`FAIL  ${name}  → ${err.message}`);
    failed++;
    process.exitCode = 1;
  }
}

test('normalizeDigits converts Persian & Arabic digits and decimal separator', () => {
  assert.strictEqual(normalizeDigits('۱۲۳٫۵'), '123.5');
  assert.strictEqual(normalizeDigits('٠٩١٢'), '0912');
  assert.strictEqual(normalizeDigits(null), null);
});

test('computeAdherence averages exercise & diet adherence and clamps to 100%', () => {
  const res = computeAdherence(3, 2, 14, 1); // 67% ex, 7% diet -> avg 37%
  assert.deepStrictEqual(res, { exercise: 67, diet: 7, overall: 37 });

  const capped = computeAdherence(2, 5, 0, 0); // >100% clamped to 100, diet null
  assert.deepStrictEqual(capped, { exercise: 100, diet: null, overall: 100 });

  const empty = computeAdherence(0, 0, 0, 0);
  assert.deepStrictEqual(empty, { exercise: null, diet: null, overall: 0 });
});

test('computeGameStats calculates level, progress in level, and coins accurately', () => {
  assert.deepStrictEqual(computeGameStats(0), {
    xp: 0,
    level: 1,
    xp_into_level: 0,
    xp_per_level: XP_PER_LEVEL,
    coins: 0,
  });
  assert.deepStrictEqual(computeGameStats(575), {
    xp: 575,
    level: 2,
    xp_into_level: 75,
    xp_per_level: XP_PER_LEVEL,
    coins: 11,
  });
  assert.strictEqual(computeGameStats(-50).xp, 0);
});

console.log(`\nUnit tests: ${passed} passed, ${failed} failed.`);
