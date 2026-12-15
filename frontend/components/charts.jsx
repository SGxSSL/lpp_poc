import Link from "next/link";
import { shadeStep } from "@/lib/metrics";

// Labels and numbers in these charts are real text, so they need no separate text version.

const LINK = "text-accent-strong underline underline-offset-4 hover:text-accent";

// One whole split into a few parts. `color` is a background class, `text` the text color that is readable on it.
export function SplitBar({ items }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (!total) return <p className="text-sm text-muted">Nothing to show yet.</p>;
  const share = (value) => `${Math.round((value / total) * 100)}%`;
  return (
    <div>
      <div aria-hidden="true" className="flex h-9 animate-unroll gap-0.5">
        {items.map(({ label, value, color, text }) => (
          <div
            key={label}
            title={`${label}: ${value.toLocaleString("en-US")} (${share(value)})`}
            className={`flex items-center overflow-hidden rounded font-semibold ${color} ${text}`}
            style={{ width: `${(value / total) * 100}%` }}
          >
            {/* A narrow part has no room for its share. The list below has every number. */}
            {value / total >= 0.1 && <span className="pl-2.5 text-sm">{share(value)}</span>}
          </div>
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        {items.map(({ label, value, color, href }) => (
          <li key={label} className="flex items-center gap-2">
            <span aria-hidden="true" className={`size-3 rounded-sm ${color}`} />
            {href ? (
              <Link href={href} className={LINK}>
                {label}
              </Link>
            ) : (
              label
            )}
            <span className="font-medium tabular-nums">{value.toLocaleString("en-US")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// For groups with a natural order, such as score ranges. The order given is kept, left to right.
export function Columns({ items }) {
  if (!items.length) return <p className="text-sm text-muted">Nothing to show yet.</p>;
  const most = Math.max(...items.map((item) => item.value), 1);
  return (
    <ul className="flex gap-2">
      {items.map(({ label, value, detail }, index) => (
        <li key={label} className="flex min-w-0 flex-1 flex-col text-center text-sm">
          <div className="flex h-44 flex-col justify-end border-b border-control">
            <span className="mb-1 font-medium tabular-nums">{value.toLocaleString("en-US")}</span>
            <div
              aria-hidden="true"
              className="mx-auto w-full max-w-14 shrink-0 origin-bottom animate-rise rounded-t bg-series-1"
              style={{ height: `${(value / most) * 85}%`, animationDelay: `${index * 60}ms` }}
            />
          </div>
          <span className="mt-2 wrap-anywhere">{label}</span>
          {detail && <span className="text-xs text-muted">{detail}</span>}
        </li>
      ))}
    </ul>
  );
}

const SHADES = ["bg-accent-tint text-ink", "bg-accent-mid text-ink", "bg-accent text-surface", "bg-deep text-surface"];

// A table of counts where a darker cell means more. `rows` is [{label, values}].
export function ShadedTable({ caption, columns, rows }) {
  const all = rows.flatMap((row) => row.values);
  const total = all.reduce((sum, value) => sum + value, 0);
  const most = Math.max(...all);
  return (
    <table className="w-full table-fixed border-separate border-spacing-1 text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <td className="w-24" />
          {columns.map((column) => (
            <th key={column} scope="col" className="pb-1 font-medium text-muted">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label, values }) => (
          <tr key={label}>
            <th scope="row" className="pr-2 text-left font-medium text-muted">
              {label}
            </th>
            {values.map((value, index) => (
              <td key={columns[index]} className={`h-20 animate-settle rounded-lg text-center ${SHADES[shadeStep(value, most)]}`}>
                <span className="block font-display text-xl font-bold">{value.toLocaleString("en-US")}</span>
                {total > 0 && <span>{Math.round((value / total) * 100)}% of calls</span>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
