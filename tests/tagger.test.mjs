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

test('regression (TASK-0004): runOrderTierBatch and live --apply CLI coerce numeric string amounts and reject malformed strings', () => {
  const batchRes = runOrderTierBatch({
    dryRun: false,
    orders: [
      { code: ' ord-2006 ', amount: '1580.50' },
      { code: 'ord-2007', amount: ' 999.99 ' },
      { code: 'ord-2008', amount: '0' },
    ],
  });
  assert.equal(batchRes.units, 3);
  assert.equal(batchRes.vipCount, 1);
  assert.equal(batchRes.standardCount, 2);
  assert.deepEqual(
    batchRes.items.map((row) => ({ code: row.code, amount: row.amount, tier: row.tier })),
    [
      { code: 'ORD-2006', amount: 1580.5, tier: 'VIP' },
      { code: 'ORD-2007', amount: 999.99, tier: 'STANDARD' },
      { code: 'ORD-2008', amount: 0, tier: 'STANDARD' },
    ],
  );

  for (const badAmount of ['-10.50', 'abc', '   ', 'NaN']) {
    assert.throws(
      () => runOrderTierBatch({ orders: [{ code: 'ord-bad', amount: badAmount }] }),
      RangeError,
    );
  }

  const liveOut = execFileSync(process.execPath, ['src/run-batch.mjs', '--apply'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.match(
    liveOut,
    /RUN_TELEMETRY_JSON=\{"units":6,"status":"ok","mode":"live","vipCount":4,"standardCount":2\}/,
  );
});
