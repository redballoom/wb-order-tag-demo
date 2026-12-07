import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOrderCode } from '../src/tagger.mjs';

test('normalizeOrderCode trims and uppercases valid codes', () => {
  assert.equal(normalizeOrderCode('  ord-1024 '), 'ORD-1024');
  assert.throws(() => normalizeOrderCode('   '), /must not be empty/);
});
