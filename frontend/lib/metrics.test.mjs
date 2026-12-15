// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { averageByCalls, shadeStep, average, conversionChange, describeScoreChange, formatMetric, scoreChange } from "./metrics.js";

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

test("busy days count for more in the average", () => {
  assert.equal(averageByCalls([{ value: 10, calls: 1 }, { value: 4, calls: 2 }, { value: null, calls: 9 }]), 6);
  assert.equal(averageByCalls([]), null);
});

test("shades run from lightest to darkest", () => {
  assert.deepEqual([0, 24, 25, 60, 75, 100].map((n) => shadeStep(n, 100)), [0, 0, 1, 2, 3, 3]);
  assert.equal(shadeStep(0, 0), 0);
});

test("a recalculation is not shown as a change in the customer", () => {
  const history = [
    { score: 61.3, call_ids_snapshot: [1, 2] },
    { score: 76.7, call_ids_snapshot: [1, 2] },
    { score: 77.7, call_ids_snapshot: [1] },
    { score: 70, call_ids_snapshot: [] },
  ];
  assert.deepEqual([0, 1, 2, 3].map((i) => describeScoreChange(history, i)), [
    "Recalculated from the same calls",
    "Down 1 point",
    "Up 7.7 points",
    "First score",
  ]);
});

test("conversion change needs two measured calls", () => {
  const calls = (...v) => v.map((conversion_probability) => ({ conversion_probability }));
  assert.deepEqual(conversionChange(calls(45, null, 74)), { points: 29, calls: 2 });
  assert.equal(conversionChange(calls(45, null)), null);
});
