const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

// A date without a time is a calendar day. Without the "T00:00" it would move a day back west of London.
const toDate = (value) => new Date(value.length === 10 ? `${value}T00:00` : value);

export const formatDate = (value) => (value ? DATE.format(toDate(value)) : "Not recorded");

export const formatDateTime = (value) =>
  value ? `${DATE.format(toDate(value))}, ${TIME.format(toDate(value))}` : "Not recorded";

// Calendar days, so a call yesterday evening counts as 1 this morning.
export function daysSince(value, now = new Date()) {
  if (!value) return null;
  const day = toDate(value);
  const midnight = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.max(0, Math.round((midnight(now) - midnight(day)) / 86400000));
}

export function contactAge(value, now) {
  const days = daysSince(value, now);
  if (days === null) return "Never contacted";
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
}

export const plural = (n, word) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;

export const capitalize = (text) => (text ? text[0].toUpperCase() + text.slice(1) : text);

export const telHref = (phone) => `tel:${phone.replace(/[^\d+]/g, "")}`;

// The same bands as the Reports page.
export function creditBand(score) {
  if (score == null) return null;
  return score >= 750 ? "Excellent" : score >= 700 ? "Good" : score >= 650 ? "Fair" : "Poor";
}

// Scores are saved with a technical note: "Calculated from intent=strong, sentiment=positive, ..."
export function describeReason(reason) {
  const values = Object.fromEntries([...(reason ?? "").matchAll(/(\w+)=([^,]+)/g)].map((m) => [m[1], m[2].trim()]));
  if (!Object.keys(values).length) return reason || "No reason was saved";
  const known = (key) => values[key] && values[key] !== "None";
  const parts = [
    known("intent") && `${values.intent} intent`,
    known("sentiment") && `${values.sentiment} mood`,
    known("clarity") && `clarity ${values.clarity}/10`,
    known("cooperation") && `cooperation ${(values.cooperation * 10).toFixed(1)}/10`,
    known("credit") && `credit score ${values.credit}`,
  ].filter(Boolean);
  return parts.length ? capitalize(parts.join(", ")) : "No call details were saved";
}

// One entry per speaker turn. Lines without a speaker continue the turn before them.
export function transcriptTurns(text) {
  const turns = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const match = line.match(/^([A-Z][\w .'-]{0,30}):\s*(.*)$/);
    if (match) turns.push({ speaker: match[1], text: match[2] });
    else if (turns.length) turns.at(-1).text += ` ${line}`;
    else turns.push({ speaker: null, text: line });
  }
  return turns;
}
