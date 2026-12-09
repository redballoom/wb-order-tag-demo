import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeOrderCode, classifyOrderTier } from '../src/tagger.mjs';
import { runOrderTierBatch } from '../src/run-batch.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('normalizeOrderCode trims and uppercases valid codes', () => {
  assert.equal(normalizeOrderCode('  ord-1024 '), 'ORD-1024');
  assert.throws(() => normalizeOrderCode('   '), /must not be empty/);
});

test('classifyOrderTier returns STANDARD for valid amounts below 1000', () => {
  for (const amount of [0, 0.01, 500, 999.99, 999.9999, -0]) {
    assert.equal(classifyOrderTier(amount), 'STANDARD');
  }
});

test('classifyOrderTier returns VIP for valid amounts at or above 1000', () => {
  for (const amount of [1000, 1000.01, 1000000, Number.MAX_SAFE_INTEGER]) {
    assert.equal(classifyOrderTier(amount), 'VIP');
  }
});

test('classifyOrderTier explicitly covers required boundary values', () => {
  assert.equal(classifyOrderTier(0), 'STANDARD');
  assert.equal(classifyOrderTier(999.99), 'STANDARD');
  assert.equal(classifyOrderTier(1000), 'VIP');
});

test('classifyOrderTier is idempotent and isolated from normalizeOrderCode', () => {
  for (const amount of [0, 999.99, 1000]) {
    const first = classifyOrderTier(amount);
    assert.equal(normalizeOrderCode('  ord-1024 '), 'ORD-1024');
    assert.equal(classifyOrderTier(amount), first);
    assert.equal(classifyOrderTier(amount), first);
  }
});

test('classifyOrderTier throws RangeError for required invalid inputs', () => {
  assert.throws(() => classifyOrderTier(-1), RangeError);
  assert.throws(() => classifyOrderTier(NaN), RangeError);
  assert.throws(() => classifyOrderTier(null), RangeError);
  assert.throws(() => classifyOrderTier('1000'), RangeError);
});

test('classifyOrderTier throws RangeError for negative and non-finite amounts', () => {
  const invalidAmounts = [-Number.MIN_VALUE, -0.01, -1, -1000, NaN, Infinity, -Infinity];
  for (const amount of invalidAmounts) {
    assert.throws(
      () => classifyOrderTier(amount),
      (err) => err instanceof RangeError && err.message.trim().length > 0,
    );
  }
});

test('classifyOrderTier throws RangeError for non-number types and missing argument', () => {
  const invalidInputs = [
    null, undefined, '1000', '0', '', 'abc', true, false,
    {}, [1000], 1000n, new Number(1000), Symbol('1000'),
  ];
  for (const input of invalidInputs) {
    assert.throws(
      () => classifyOrderTier(input),
      (err) => err instanceof RangeError && err.message.trim().length > 0,
    );
  }
  assert.throws(
    () => classifyOrderTier(),
    (err) => err instanceof RangeError && err.message.trim().length > 0,
  );
});

test('runOrderTierBatch classifies sample batch in smoke and live modes', () => {
  const smokeRes = runOrderTierBatch({ dryRun: true });
  assert.equal(smokeRes.mode, 'smoke');
  assert.equal(smokeRes.units, 5);
  assert.equal(smokeRes.vipCount, 3);
  assert.equal(smokeRes.standardCount, 2);

  const liveRes = runOrderTierBatch({ dryRun: false });
  assert.equal(liveRes.mode, 'live');
  assert.equal(liveRes.units, 5);
});

test('src/run-batch.mjs CLI emits RUN_TELEMETRY_JSON in dry-run smoke mode', () => {
  const out = execFileSync(process.execPath, ['src/run-batch.mjs', '--dry-run'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.match(out, /RUN_TELEMETRY_JSON=\{"units":5,"status":"ok","mode":"smoke"/);
});
