"use client";

import { PageError, PageLoading } from "@/components/PageState";
import TrendChart from "@/components/TrendChart";
import { Columns, ShadedTable, SplitBar } from "@/components/charts";
import { BarList, Card, PageHeader } from "@/components/ui";
import { capitalize, plural } from "@/lib/format";
import { PRIORITY_LABELS } from "@/lib/leads";
import { averageByCalls, formatMetric } from "@/lib/metrics";
import { useLoad } from "@/lib/useLoad";
import { getReports } from "@/services/leadService";

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

const PRIORITY_COLORS = {
  hot: ["bg-hot", "text-surface"],
  warm: ["bg-warm", "text-ink"],
  cold: ["bg-cold", "text-ink"],
  none: ["bg-line", "text-ink"],
};
const MOOD_COLORS = {
  positive: ["bg-good", "text-surface"],
  neutral: ["bg-control/40", "text-ink"],
  negative: ["bg-bad", "text-surface"],
};
const split = ([color, text]) => ({ color, text });

const bars = (items, key) => items.map((item) => ({ label: capitalize(item[key]), value: item.count }));
const trend = (items, key) =>
  items.map((item) => ({ x: DAY.format(new Date(`${item.date}T00:00`)), value: item[key], calls: item.count }));

export default function ReportsView() {
  const { data, loading, error, retry } = useLoad(getReports);

  if (loading) return <PageLoading title="Reports" label="Loading the reports..." />;
  if (error) return <PageError title="Reports" error={error} retry={retry} />;

  const { metrics, analytics } = data;
  const averages = [
    ["Chance to convert", formatMetric(metrics.avg_conversion_probability, 0, "%")],
    ["Trust", formatMetric(metrics.avg_trust_score, 1, "/10")],
    ["Clarity", formatMetric(metrics.avg_clarity_score, 1, "/10")],
    ["Empathy", formatMetric(metrics.avg_empathy_score, 1, "/10")],
    ["Credit score", metrics.avg_credit_score ? formatMetric(metrics.avg_credit_score) : "Not available"],
  ];
  const conversion = trend(analytics.conversion_trends, "avg_conversion");
  const trust = trend(analytics.trust_trends, "avg_trust");
  const segments = Object.fromEntries(analytics.risk_opportunity_matrix.map(({ segment, count }) => [segment, count]));
  const cells = (...names) => names.map((name) => segments[name] ?? 0);
  const link = (name, value) => `/leads?${name}=${encodeURIComponent(value)}`;

  return (
    <div className="space-y-10">
      <PageHeader title="Reports">
        {plural(metrics.total_leads, "lead")}, {plural(metrics.total_calls, "call")}, of which{" "}
        {metrics.analyzed_calls.toLocaleString("en-US")} analyzed.
      </PageHeader>

      <Group title="Averages">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-4 sm:grid-cols-3 xl:grid-cols-5">
          {averages.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Group>

      <Group title="Leads">
        <Card title="Priority" note="From the lead score. Choose one to see its leads.">
          <SplitBar
            items={analytics.priority_distribution.map(({ priority, count }) => ({
              label: PRIORITY_LABELS[priority ?? "none"],
              value: count,
              href: link("priority", priority ?? "none"),
              ...split(PRIORITY_COLORS[priority ?? "none"]),
            }))}
          />
        </Card>
        <div className="grid gap-5 md:grid-cols-2">
          <Card title="Status">
            <BarList
              items={analytics.status_distribution.map(({ status, count }) => ({
                label: status,
                value: count,
                href: status === "Unknown" ? undefined : link("status", status),
              }))}
            />
          </Card>
          <Card title="Loan type">
            <BarList
              items={analytics.type_distribution.map(({ lead_type, count }) => ({
                label: lead_type,
                value: count,
                href: lead_type === "Unknown" ? undefined : link("type", lead_type),
              }))}
            />
          </Card>
          <Card title="Credit score">
            <Columns items={bars(analytics.credit_distribution, "bucket").reverse()} />
          </Card>
          <Card title="Interest level">
            <Columns items={bars(analytics.interest_distribution, "level").reverse()} />
          </Card>
        </div>
      </Group>

      <Group title="Calls over the last 30 days">
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Chance to convert" note="Average of the calls analyzed each day.">
            <TrendChart
              label="Average chance to convert by day"
              xLabel="Day"
              data={conversion}
              reference={{ name: "30-day average", value: averageByCalls(conversion) }}
              series={[{ key: "value", name: "Chance to convert", color: "var(--color-series-1)" }]}
              domain={[0, 100]}
              unit="%"
            />
          </Card>
          <Card title="Trust" note="Average of the calls analyzed each day, from 0 to 10.">
            <TrendChart
              label="Average trust by day"
              xLabel="Day"
              data={trust}
              reference={{ name: "30-day average", value: averageByCalls(trust) }}
              series={[{ key: "value", name: "Trust", color: "var(--color-series-1)" }]}
              domain={[0, 10]}
              digits={1}
            />
          </Card>
        </div>
        <Card title="Calls analyzed" note="Number of calls each day.">
          <TrendChart
            columns
            height={200}
            domain={[0, (most) => Math.ceil(most / 20) * 20]}
            label="Calls analyzed by day"
            xLabel="Day"
            data={conversion}
            series={[{ key: "calls", name: "Calls", color: "var(--color-series-1)" }]}
          />
        </Card>
      </Group>

      <Group title="What the calls tell us">
        <Card title="Mood of the calls">
          <SplitBar
            items={analytics.sentiment_distribution.map(({ sentiment, count }) => ({
              label: capitalize(sentiment),
              value: count,
              ...split(MOOD_COLORS[sentiment.toLowerCase()] ?? MOOD_COLORS.neutral),
            }))}
          />
        </Card>
        <div className="grid gap-5 md:grid-cols-2">
          <Card title="Decision stage" note="Number of calls, with the average chance to convert.">
            <Columns
              items={analytics.decision_stage_distribution.map(({ stage, count, avg_conversion_prob }) => ({
                label: capitalize(stage),
                value: count,
                detail: avg_conversion_prob == null ? undefined : formatMetric(avg_conversion_prob, 0, "%"),
              }))}
            />
          </Card>
          <Card title="Chance to convert and trust" note="Likely is 60% or more. High trust is 6 or more out of 10.">
            {/* The limits are set in risk_opportunity_matrix in dashboard_router.py. */}
            <ShadedTable
              caption="Number of calls by chance to convert and trust"
              columns={["Low trust", "High trust"]}
              rows={[
                { label: "Likely", values: cells("risky_opportunities", "hot_prospects") },
                { label: "Unlikely", values: cells("deprioritize", "nurture_candidates") },
              ]}
            />
          </Card>
          <Card title="Intent to buy">
            <BarList items={bars(analytics.intent_strength_distribution, "strength")} />
          </Card>
          <Card title="Follow-up priority">
            <BarList items={bars(analytics.followup_priority_distribution, "priority")} />
          </Card>
          <Card title="Main emotion">
            <BarList items={bars(analytics.emotion_distribution, "emotion")} />
          </Card>
          <Card title="Most common worries">
            <BarList items={bars(analytics.top_pain_points.map((p) => ({ ...p, count: p.frequency })), "pain_point")} />
          </Card>
        </div>
      </Group>
    </div>
  );
}

function Group({ title, children }) {
  return (
    <section className="space-y-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
