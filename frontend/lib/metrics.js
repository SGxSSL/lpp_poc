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

// The same calls with another score means the formula or the lead's details changed, not the customer.
export function describeScoreChange(history, index) {
  const change = scoreChange(history, index);
  if (change === null) return "First score";
  if (history[index].call_ids_snapshot.join() === history[index + 1].call_ids_snapshot.join())
    return "Recalculated from the same calls";
  if (change === 0) return "No change";
  const points = Math.abs(change);
  return `${change > 0 ? "Up" : "Down"} ${points} ${points === 1 ? "point" : "points"}`;
}

// Average of daily averages, where a day with more calls counts for more.
export function averageByCalls(days) {
  const measured = days.filter((day) => day.value != null);
  const calls = measured.reduce((sum, day) => sum + day.calls, 0);
  return calls ? measured.reduce((sum, day) => sum + day.value * day.calls, 0) / calls : null;
}

// Which of four shades a count gets: 0 is the lightest, 3 the darkest.
export function shadeStep(value, most) {
  return most > 0 ? Math.min(3, Math.floor((value / most) * 4)) : 0;
}
