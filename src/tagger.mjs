/**
 * Normalize an order code by trimming whitespace and uppercasing ASCII letters.
 * @param {string} rawCode
 * @returns {string}
 */
export function normalizeOrderCode(rawCode) {
  const cleaned = String(rawCode ?? '').trim().toUpperCase();
  if (!cleaned) {
    throw new TypeError('order code must not be empty');
  }
  return cleaned;
}

const VIP_AMOUNT_THRESHOLD = 1000;

/**
 * Classify a finite non-negative order amount into a tier.
 * @param {number} amount
 * @returns {'VIP' | 'STANDARD'}
 * @throws {RangeError}
 */
export function classifyOrderTier(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    throw new RangeError('order amount must be a finite non-negative number');
  }
  return amount >= VIP_AMOUNT_THRESHOLD ? 'VIP' : 'STANDARD';
}
