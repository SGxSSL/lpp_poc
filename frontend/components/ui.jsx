import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, Flame, Phone, Search } from "lucide-react";
import { formatMetric } from "@/lib/metrics";
import { telHref } from "@/lib/format";
import { HOT_SCORE, PRIORITY_LABELS, WARM_SCORE } from "@/lib/leads";

const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60";
const BUTTON_STYLES = {
  primary: `${BUTTON} bg-accent text-surface hover:bg-accent-strong`,
  secondary: `${BUTTON} border border-control bg-surface text-ink hover:bg-canvas`,
  // For the petrol areas.
  bright: `${BUTTON} bg-surface text-accent-strong hover:bg-accent-tint`,
  outline: `${BUTTON} border border-on-deep text-surface hover:bg-deep-raised`,
};

export function Button({ look = "primary", className = "", ...props }) {
  return <button type="button" className={`${BUTTON_STYLES[look]} ${className}`} {...props} />;
}

export function CallLink({ phone, name, look = "secondary", children }) {
  if (!phone) return <span className="text-sm text-muted">No phone number</span>;
  return (
    <a
      href={telHref(phone)}
      aria-label={`Call ${name || "this lead"} on ${phone}`}
      className={`${BUTTON_STYLES[look]} group relative z-10`}
    >
      <Phone size={16} aria-hidden="true" className="motion-safe:group-hover:animate-ring" />
      {children ?? phone}
    </a>
  );
}

export function PageHeader({ title, children }) {
  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight text-balance">{title}</h1>
      {children && <p className="mt-1 text-sm text-muted">{children}</p>}
    </div>
  );
}

export function Card({ title, note, className = "", children }) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-5 ${className}`}>
      {title && <h2 className="text-lg font-semibold">{title}</h2>}
      {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

const BADGE = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap";

export function StatusBadge({ status }) {
  const look =
    { Active: "bg-good-tint text-good", Pending: "bg-warn-tint text-warn", Qualified: "bg-info-tint text-info" }[
      status
    ] ?? "bg-canvas text-soft";
  return <span className={`${BADGE} ${look}`}>{status || "No status"}</span>;
}

export function PriorityBadge({ priority }) {
  const look =
    { hot: "bg-hot text-surface", warm: "bg-warm-tint text-warm-ink", cold: "bg-cold-tint text-cold-ink" }[
      priority
    ] ?? "border border-dashed border-control bg-surface text-soft";
  return (
    <span className={`${BADGE} ${look}`}>
      {priority === "hot" && <Flame size={12} aria-hidden="true" />}
      {PRIORITY_LABELS[priority ?? "none"]}
    </span>
  );
}

export function Meter({ value, most }) {
  const width = Math.max(0, Math.min(100, (value / most) * 100));
  return (
    <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-accent-tint">
      <div className="h-full origin-left animate-grow rounded-full bg-accent" style={{ width: `${width}%` }} />
    </div>
  );
}

const ZONES = [
  ["Cold", WARM_SCORE, "bg-cold"],
  ["Warm", HOT_SCORE - WARM_SCORE, "bg-warm"],
  ["Hot", 100 - HOT_SCORE, "bg-hot"],
];

// Where a score sits between cold and hot. The score itself is always written next to it.
export function HeatScale({ score, onDeep = false }) {
  return (
    // The marker's layer slides past the right edge. Clipping it here keeps the page from scrolling sideways.
    <div aria-hidden="true" className="-mx-3 overflow-x-clip px-3">
      <div className="relative">
        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
          {ZONES.map(([name, width, color]) => (
            <div key={name} className={color} style={{ width: `${width}%` }} />
          ))}
        </div>
        {score != null && (
          // As wide as the scale, so moving it by 70% of its own width puts the marker at 70.
          <div className="absolute inset-0 animate-heat" style={{ transform: `translateX(${score}%)` }}>
            <div
              className={`absolute -top-1 -left-2.25 size-4.5 rounded-full border-4 shadow-md ${
                onDeep ? "border-surface bg-deep" : "border-ink bg-surface"
              }`}
            />
          </div>
        )}
      </div>
      <div className={`mt-2 flex text-xs ${onDeep ? "text-on-deep" : "text-muted"}`}>
        {ZONES.map(([name, width]) => (
          <span key={name} style={{ width: `${width}%` }}>
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Score({ score, priority }) {
  return (
    <div className="flex items-center gap-2">
      {score != null && <span className="w-8 font-display text-xl font-bold tabular-nums">{formatMetric(score)}</span>}
      <PriorityBadge priority={priority} />
    </div>
  );
}

export function SearchBox({ label, value, onChange }) {
  return (
    <label className="relative block w-full sm:w-72">
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted" aria-hidden="true" />
      <input
        type="search"
        autoComplete="off"
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-lg border border-control bg-surface pl-9 pr-3 text-sm placeholder:text-muted"
      />
    </label>
  );
}

export function Select({ label, value, onChange, options }) {
  return (
    <label className="text-xs font-medium text-muted">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`mt-1 block h-11 w-full rounded-lg border bg-surface px-3 text-sm font-normal text-ink ${
          value ? "border-accent" : "border-control"
        }`}
      >
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

// `firstDirection` is what the first click does: names start at A, scores start at the top.
export function SortHeader({ label, column, sort, dir, onSort, firstDirection = "asc", className = "" }) {
  const active = sort === column;
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}
      className={`px-2 text-left font-medium ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(column, active ? (dir === "asc" ? "desc" : "asc") : firstDirection)}
        className={`inline-flex min-h-11 items-center gap-1 px-2 whitespace-nowrap hover:text-ink ${active ? "text-ink" : ""}`}
      >
        {label}
        <Icon size={14} aria-hidden="true" className={active ? "text-accent" : "text-control"} />
      </button>
    </th>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div role="status" className="space-y-3 px-6 py-12 text-center">
      <p className="font-medium wrap-anywhere">{title}</p>
      <div className="text-sm text-muted">{children}</div>
    </div>
  );
}

// Labels and numbers are real text, so the chart needs no separate text version.
export function BarList({ items, suffix = "" }) {
  if (!items.length) return <p className="text-sm text-muted">Nothing to show yet.</p>;
  const most = Math.max(...items.map((item) => item.value), 1);
  return (
    <ul className="space-y-3">
      {items.map(({ label, value, href, detail }) => (
        <li key={label} className="text-sm">
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="min-w-0 wrap-anywhere">
              {href ? (
                <Link href={href} className="text-accent-strong underline underline-offset-4 hover:text-accent">
                  {label}
                </Link>
              ) : (
                label
              )}
              {detail && <span className="text-muted"> · {detail}</span>}
            </span>
            <span className="font-medium tabular-nums">
              {value.toLocaleString("en-US")}
              {suffix}
            </span>
          </div>
          <div aria-hidden="true" className="h-2.5 origin-left animate-grow rounded-r bg-series-1" style={{ width: `${(value / most) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}
