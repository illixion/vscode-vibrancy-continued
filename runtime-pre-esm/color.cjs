/**
 * Normalize a VS Code hex colour to six lowercase RGB digits.
 * Accepts all four hex forms, including bare hex from existing settings.
 * Surrounding whitespace is ignored, and opacity is handled by the caller.
 * @param {unknown} value
 * @returns {string|null}
 */
function extractBaseColor(value) {
  if (typeof value !== 'string') return null;
  const hex = value.trim().replace(/^#/, '').toLowerCase();
  if (!/^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(hex)) return null;
  if (hex.length <= 4) return hex.slice(0, 3).replace(/./g, '$&$&');
  return hex.slice(0, 6);
}

module.exports = { extractBaseColor };
