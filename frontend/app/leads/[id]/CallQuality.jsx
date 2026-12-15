import TrendChart from "@/components/TrendChart";
import { BarList, Card, EmptyState } from "@/components/ui";
import { capitalize, formatDate, plural } from "@/lib/format";
import { average, conversionChange, formatMetric } from "@/lib/metrics";

const SCORES = [
  { key: "trust_score", name: "Trust", color: "var(--color-series-1)" },
  { key: "clarity_score", name: "Clarity", color: "var(--color-series-2)" },
  { key: "empathy_score", name: "Empathy", color: "var(--color-series-3)" },
];
const CONVERSION = [{ key: "conversion_probability", name: "Chance to convert", color: "var(--color-series-1)" }];

export default function CallQuality({ calls }) {
  const analyzed = calls
    .map((call, index) => ({ ...call.analysis, call, x: `Call ${index + 1}` }))
    .filter((row) => row.call.analysis);
  if (!analyzed.length) {
    return (
      <Card>
        <EmptyState title="No analyzed calls yet">
          Trust, clarity and empathy appear here after the calls are analyzed.
        </EmptyState>
      </Card>
    );
  }

  const last = analyzed.at(-1);
  const change = conversionChange(analyzed);
  const emotions = Object.entries(last.emotion_profile ?? {})
    .map(([label, share]) => ({ label: capitalize(label), value: Math.round(share * 100) }))
    .sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-5">
      <Card
        title="Averages"
        note={`Across ${plural(analyzed.length, "analyzed call")}. Trust, clarity and empathy run from 0 to 10.`}
      >
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {SCORES.map(({ key, name }) => (
            <Average key={key} label={name} value={formatMetric(average(analyzed, key), 1)} />
          ))}
          <Average
            label="Chance to convert"
            value={formatMetric(average(analyzed, "conversion_probability"), 0, "%")}
          />
        </dl>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Trust, clarity and empathy by call">
          <TrendChart
            label="Trust, clarity and empathy by call"
            xLabel="Call"
            data={analyzed}
            series={SCORES}
            domain={[0, 10]}
            digits={1}
          />
        </Card>
        <Card title="Chance to convert by call">
          <TrendChart
            label="Chance to convert by call"
            xLabel="Call"
            data={analyzed}
            series={CONVERSION}
            domain={[0, 100]}
            unit="%"
            reference={{ name: "Average", value: average(analyzed, "conversion_probability") }}
          />
          {change && (
            <p className="mt-3 text-sm text-soft">
              {change.points === 0
                ? "No change"
                : `${change.points > 0 ? "Up" : "Down"} ${plural(Math.abs(change.points), "point")}`}{" "}
              from the first to the latest of {change.calls} calls.
            </p>
          )}
        </Card>
      </div>

      <Card title="Emotions in the latest call" note={`${last.x}, ${formatDate(last.call.call_date)}`}>
        <div className="max-w-xl">
          <BarList items={emotions} suffix="%" />
        </div>
      </Card>
    </div>
  );
}

function Average({ label, value }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
