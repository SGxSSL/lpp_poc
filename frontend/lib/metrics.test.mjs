// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { average, conversionChange, formatMetric, scoreChange } from "./metrics.js";

test("missing values are not zero, and real zeros survive", () => {
  assert.equal(formatMetric(null, 1, "/10"), "Not available");
  assert.equal(formatMetric(0, 0, "%"), "0%");
  assert.equal(formatMetric(4.090909090909091, 1, "/10"), "4.1/10");
  assert.equal(average([{ t: 8 }, { t: null }, { t: 4 }], "t"), 6);
  assert.equal(average([], "t"), null);
});

test("a rising score shows a rise, and the first score shows no change", () => {
  const history = [{ score: 78.4 }, { score: 66.1 }, { score: 54.9 }];
  assert.deepEqual([0, 1, 2].map((i) => scoreChange(history, i)), [12.3, 11.2, null]);
});

test("conversion change needs two measured calls", () => {
  const calls = (...v) => v.map((conversion_probability) => ({ conversion_probability }));
  assert.deepEqual(conversionChange(calls(45, null, 74)), { points: 29, calls: 2 });
  assert.equal(conversionChange(calls(45, null)), null);
});
