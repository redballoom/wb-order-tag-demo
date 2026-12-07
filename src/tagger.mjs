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
