"use client";

import { useId, useSyncExternalStore } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { NOT_AVAILABLE } from "@/lib/metrics";

const TICK = { fill: "var(--color-muted)", fontSize: 12 };

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const watchReducedMotion = (notify) => {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

// Recharts animates with JavaScript, so the reduced motion rule in globals.css does not reach it.
const useReducedMotion = () =>
  useSyncExternalStore(
    watchReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true
  );

function ChartTooltip({ active, payload, label, show }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg bg-deep px-3 py-2 text-sm text-surface shadow-lg">
      <p className="text-xs text-on-deep">{label}</p>
      {payload.map(({ dataKey, name, value }) => (
        <p key={dataKey} className="mt-1 flex justify-between gap-5">
          {name} <span className="font-semibold tabular-nums">{show(value)}</span>
        </p>
      ))}
    </div>
  );
}

// Missing values leave a gap in the line instead of a false zero.
// `reference` is an optional { name, value }, drawn as a dashed line across the chart.
export default function TrendChart({
  label,
  data,
  xLabel,
  series,
  domain,
  unit = "",
  digits = 0,
  reference,
  columns = false,
  height = 260,
}) {
  const id = useId();
  const animate = !useReducedMotion();
  if (!data.length) return <p className="text-sm text-muted">Nothing to show yet.</p>;

  const show = (value) => (value == null ? NOT_AVAILABLE : `${value.toFixed(digits)}${unit}`);
  const single = series.length === 1;

  // A dot on every point when there are few, otherwise only on the last one. A single line also shows its last value.
  const dot = (key, color) =>
    function Dot({ cx, cy, index }) {
      const last = index === data.length - 1;
      if (cy == null || (data.length > 12 && !last)) return null;
      return (
        <g key={index}>
          <circle cx={cx} cy={cy} r={4.5} fill={color} stroke="var(--color-surface)" strokeWidth={2} />
          {single && last && (
            <text x={cx + 4} y={cy - 12} textAnchor="end" fontSize={13} fontWeight={600} fill="var(--color-ink)">
              {show(data[index][key])}
            </text>
          )}
        </g>
      );
    };

  return (
    <div>
      {!single && (
        <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-soft">
          {series.map(({ key, name, color }) => (
            <li key={key} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-1 w-4 rounded-full" style={{ background: color }} />
              {name}
            </li>
          ))}
        </ul>
      )}
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={height}>
          <ComposedChart data={data} margin={{ top: 12, right: 20, bottom: 0, left: -12 }} accessibilityLayer={false}>
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={series[0].color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={series[0].color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis dataKey="x" tick={TICK} tickLine={false} axisLine={{ stroke: "var(--color-line)" }} minTickGap={24} />
            <YAxis
              domain={domain}
              tickCount={columns ? 5 : 6}
              allowDecimals={false}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `${v}${unit}`}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={columns ? { fill: "var(--color-canvas)" } : { stroke: "var(--color-control)" }}
              content={<ChartTooltip show={show} />}
            />
            {series.map(({ key, name, color }) => {
              const motion = { isAnimationActive: animate, animationDuration: 900, animationEasing: "ease-out" };
              return columns ? (
                <Bar key={key} dataKey={key} name={name} fill={color} maxBarSize={24} radius={[4, 4, 0, 0]} {...motion} />
              ) : (
                <Area
                  key={key}
                  dataKey={key}
                  name={name}
                  stroke={color}
                  strokeWidth={2}
                  strokeLinecap="round"
                  fill={single ? `url(#${id})` : "none"}
                  dot={dot(key, color)}
                  activeDot={{ r: 5.5, fill: color, stroke: "var(--color-surface)", strokeWidth: 2 }}
                  {...motion}
                />
              );
            })}
            {reference?.value != null && (
              <ReferenceLine
                y={reference.value}
                stroke="var(--color-soft)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
                label={{
                  value: `${reference.name} ${show(reference.value)}`,
                  position: "insideTopLeft",
                  fill: "var(--color-soft)",
                  fontSize: 12,
                  offset: 8,
                }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="w-fit py-1 text-accent-strong underline underline-offset-4">Show as a table</summary>
        <div className="mt-2 max-h-72 overflow-auto" tabIndex={0}>
          <table className="w-full tabular-nums">
            <caption className="sr-only">
              {label}
              {reference?.value != null && `. ${reference.name}: ${show(reference.value)}`}
            </caption>
            <thead className="text-left text-muted">
              <tr>
                <th scope="col" className="py-1.5 pr-4 font-medium">
                  {xLabel}
                </th>
                {series.map(({ key, name }) => (
                  <th key={key} scope="col" className="py-1.5 pr-4 font-medium">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((row) => (
                <tr key={row.x}>
                  <th scope="row" className="py-1.5 pr-4 text-left font-normal">
                    {row.x}
                  </th>
                  {series.map(({ key }) => (
                    <td key={key} className="py-1.5 pr-4">
                      {show(row[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
