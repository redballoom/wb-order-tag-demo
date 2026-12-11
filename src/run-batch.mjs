import { pathToFileURL } from 'node:url';
import { normalizeOrderCode, classifyOrderTier } from './tagger.mjs';

const DEFAULT_SAMPLE_ORDERS = [
  { code: ' ord-2001 ', amount: 180 },
  { code: 'ord-2002', amount: 1250 },
  { code: 'ORD-2003', amount: 999.99 },
  { code: 'ord-2004', amount: 1000 },
  { code: ' ord-2005 ', amount: 3600 },
];

const LIVE_UPSTREAM_FEED_ORDERS = [
  ...DEFAULT_SAMPLE_ORDERS,
  // Upstream CSV/JSON order export serializes decimal amounts as strings in live runs
  { code: ' ord-2006 ', amount: '1580.50' },
];

/**
 * Normalize upstream batch order amount: coerce non-empty numeric strings (e.g. CSV/JSON decimal exports)
 * into numbers before delegating strict validation and tier classification to classifyOrderTier.
 * @param {number | string} rawAmount
 * @returns {number | unknown}
 */
export function normalizeBatchOrderAmount(rawAmount) {
  if (typeof rawAmount === 'string') {
    const trimmed = rawAmount.trim();
    if (!trimmed) return NaN;
    return Number(trimmed);
  }
  return rawAmount;
}

/**
 * Run order tier classification over a batch of orders.
 * @param {{ orders?: Array<{ code: string, amount: number | string }>, dryRun?: boolean }} [options]
 */
export function runOrderTierBatch(options = {}) {
  const orders = Array.isArray(options.orders) && options.orders.length > 0
    ? options.orders
    : DEFAULT_SAMPLE_ORDERS;
  const dryRun = options.dryRun === true;
  const items = orders.map((item) => {
    const code = normalizeOrderCode(item.code);
    const amount = normalizeBatchOrderAmount(item.amount);
    const tier = classifyOrderTier(amount);
    return { code, amount, tier };
  });
  const vipCount = items.filter((item) => item.tier === 'VIP').length;
  const standardCount = items.length - vipCount;
  return {
    mode: dryRun ? 'smoke' : 'live',
    dryRun,
    units: items.length,
    vipCount,
    standardCount,
    items,
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run') || String(process.env.wb_mode || '').toLowerCase() === 'smoke';
  const result = runOrderTierBatch({
    dryRun,
    orders: dryRun ? DEFAULT_SAMPLE_ORDERS : LIVE_UPSTREAM_FEED_ORDERS,
  });
  for (const row of result.items) {
    console.log(`[wb-order-tag-demo][${result.mode}] ${row.code} (${row.amount}) -> ${row.tier}`);
  }
  console.log(
    `RUN_TELEMETRY_JSON=${JSON.stringify({
      units: result.units,
      status: 'ok',
      mode: result.mode,
      vipCount: result.vipCount,
      standardCount: result.standardCount,
    })}`,
  );
}
