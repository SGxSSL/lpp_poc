import { Card, EmptyState } from "@/components/ui";
import { capitalize, formatDateTime, transcriptTurns } from "@/lib/format";
import { formatMetric } from "@/lib/metrics";

export default function Calls({ calls }) {
  if (!calls.length) {
    return (
      <Card>
        <EmptyState title="No calls yet">Calls with this lead appear here once they are recorded.</EmptyState>
      </Card>
    );
  }
  return (
    <ol reversed className="space-y-4">
      {calls.map((call, index) => <Call key={call.id} call={call} number={index + 1} />).reverse()}
    </ol>
  );
}

function Call({ call, number }) {
  const { analysis } = call;
  const summary = analysis?.summary_ai || call.summary;
  const topics = Array.isArray(analysis?.topics_discussed)
    ? analysis.topics_discussed.filter((topic) => typeof topic === "string")
    : [];
  const about = [
    formatDateTime(call.call_date),
    call.officer?.name,
    call.duration_minutes != null && `${call.duration_minutes} min`,
  ];
  const facts = [
    ["Worry", analysis?.objections || analysis?.pain_points],
    ["Next step", analysis?.next_actions],
    ["Topics", topics.join(", ")],
  ].filter(([, value]) => value);

  return (
    <li className="rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-semibold">Call {number}</h2>
        <p className="text-sm text-muted">{about.filter(Boolean).join(" · ")}</p>
      </div>

      {analysis ? (
        <p className="mt-1 text-sm text-soft">
          {capitalize(analysis.sentiment) || "Unknown"} mood · Chance to convert:{" "}
          {formatMetric(analysis.conversion_probability, 0, "%")}
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted">{call.transcription ? "Not analyzed yet" : "No transcript"}</p>
      )}

      {summary && <p className="mt-3 max-w-prose text-pretty">{summary}</p>}

      {facts.length > 0 && (
        <dl className="mt-3 max-w-prose space-y-2 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="sm:flex sm:gap-3">
              <dt className="w-20 shrink-0 text-muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {call.transcription && (
        <details className="mt-4 text-sm">
          <summary className="w-fit py-1 text-accent-strong underline underline-offset-4">Transcript</summary>
          <div className="mt-2 max-h-96 max-w-prose space-y-3 overflow-y-auto rounded-lg bg-canvas p-4" tabIndex={0}>
            {transcriptTurns(call.transcription).map(({ speaker, text }, index) => (
              <p key={index}>
                {speaker && <strong className="block text-soft">{speaker}</strong>}
                {text}
              </p>
            ))}
          </div>
        </details>
      )}
    </li>
  );
}
