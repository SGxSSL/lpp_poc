export const NOT_AVAILABLE = "Not available";

// A missing value must never look like a measured zero.
export function formatMetric(value, digits = 0, suffix = "") {
  return value == null ? NOT_AVAILABLE : `${value.toFixed(digits)}${suffix}`;
}

export function average(items, key) {
  const values = items.map((item) => item[key]).filter((v) => v != null);
  return values.length
    ? values.reduce((sum, v) => sum + v, 0) / values.length
    : null;
}

// Analyses must be oldest first. Returns null when there is nothing to compare.
export function conversionChange(analyses) {
  const values = analyses
    .map((a) => a.conversion_probability)
    .filter((v) => v != null);
  return values.length > 1
    ? { points: Math.round(values.at(-1) - values[0]), calls: values.length }
    : null;
}

// History is newest first, so the previous score sits one place later.
export function scoreChange(history, index) {
  const previous = history[index + 1];
  return previous
    ? Math.round((history[index].score - previous.score) * 10) / 10
    : null;
}
