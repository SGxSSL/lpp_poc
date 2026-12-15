import { Button, Card, Meter } from "@/components/ui";
import { capitalize, contactAge, creditBand, formatDate, plural, telHref } from "@/lib/format";
import { formatMetric } from "@/lib/metrics";

const STAGES = ["awareness", "consideration", "decision", "action"];

export default function Brief({ lead, waiting, onShowCalls }) {
  const last = lead.call_logs.filter((call) => call.analysis).at(-1);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5">
        {last ? (
          <CallBrief call={last} onShowCalls={onShowCalls} />
        ) : (
          <NotAnalyzed calls={lead.call_logs.length} waiting={waiting} onShowCalls={onShowCalls} />
        )}
      </div>
      <div className="space-y-5">
        <LeadDetails lead={lead} />
        {lead.lead_score != null && <ScoreBreakdown factors={lead.score_breakdown} />}
      </div>
    </div>
  );
}

function CallBrief({ call, onShowCalls }) {
  const { analysis } = call;
  const stage = STAGES.indexOf(analysis.decision_stage?.toLowerCase());
  const about = [
    formatDate(call.call_date),
    call.officer?.name,
    call.duration_minutes != null && `${call.duration_minutes} min`,
  ];
  return (
    <>
      <section className="rounded-xl bg-accent-tint p-5">
        <h2 className="text-sm font-semibold text-accent-strong">Next step</h2>
        <p className="mt-1 max-w-prose text-lg font-medium text-pretty">
          {analysis.next_actions || "The last call suggested no next step."}
        </p>
        {analysis.followup_priority && (
          <p className="mt-2 text-sm text-soft">
            Follow-up priority from the call: {analysis.followup_priority.toLowerCase()}
          </p>
        )}
      </section>

      <Card title="Worries to address">
        {analysis.objections || analysis.pain_points ? (
          <div className="max-w-prose space-y-2">
            {analysis.objections && <p className="text-pretty">{analysis.objections}</p>}
            {analysis.pain_points && <p className="text-sm text-muted">{analysis.pain_points}</p>}
          </div>
        ) : (
          <p className="text-sm text-muted">None came up in the last call.</p>
        )}
      </Card>

      <Card title="Last analyzed call" note={about.filter(Boolean).join(" · ")}>
        <p className="max-w-prose text-pretty">{analysis.summary_ai || call.summary || "No summary was saved."}</p>
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <Fact label="Chance to convert" value={formatMetric(analysis.conversion_probability, 0, "%")} />
          <Fact label="Intent to buy" value={capitalize(analysis.intent_strength) || "Not known"} />
          <Fact label="Mood" value={capitalize(analysis.sentiment) || "Not known"} />
        </dl>
        <div className="mt-5 text-sm">
          <p className="text-muted">
            Decision stage:{" "}
            <span className="font-medium text-ink">{capitalize(analysis.decision_stage) || "Not known"}</span>
            {stage >= 0 && ` (step ${stage + 1} of ${STAGES.length})`}
          </p>
          <ol aria-hidden="true" className="mt-2 grid grid-cols-4 gap-1 text-xs text-muted">
            {STAGES.map((name, index) => (
              <li key={name} className={index === stage ? "font-semibold text-ink" : ""}>
                <div className={`mb-1 h-1.5 rounded-full ${index <= stage ? "bg-accent" : "bg-line"}`} />
                {capitalize(name)}
              </li>
            ))}
          </ol>
        </div>
        <Button look="secondary" onClick={onShowCalls} className="mt-5">
          Read the calls
        </Button>
      </Card>
    </>
  );
}

function NotAnalyzed({ calls, waiting, onShowCalls }) {
  return (
    <Card title={calls === 0 ? "No calls yet" : "Not analyzed yet"}>
      <p className="max-w-prose text-sm text-soft">
        {calls === 0
          ? "Once a call with this lead is recorded and analyzed, its next step, worries and score appear here."
          : waiting > 0
            ? `${plural(waiting, "call")} can be analyzed. Use the Analyze button above to get a next step, the lead's worries and a score.`
            : "The calls with this lead have no transcript, so they can't be analyzed or scored."}
      </p>
      {calls > 0 && (
        <Button look="secondary" onClick={onShowCalls} className="mt-4">
          Read the calls
        </Button>
      )}
    </Card>
  );
}

function ScoreBreakdown({ factors }) {
  if (!factors.length) {
    return (
      <Card title="Why this score">
        <p className="text-sm text-muted">
          This lead&apos;s details changed after it was scored, so the parts no longer add up to the saved score.
        </p>
      </Card>
    );
  }
  const most = factors.reduce((sum, factor) => sum + factor.most, 0);
  return (
    <Card title="Why this score" note={`Points from the latest analyzed call and the lead's details, out of ${most}.`}>
      <dl className="space-y-2.5 text-sm">
        {factors.map(({ label, points, most: limit }) => (
          <div key={label} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
            <dt className="text-soft">{label}</dt>
            <dd className="tabular-nums">
              {Number(points.toFixed(1))} <span className="text-muted">of {limit}</span>
            </dd>
            <dd className="col-span-2">
              <Meter value={points} most={limit} />
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function LeadDetails({ lead }) {
  const link = "text-accent-strong underline underline-offset-4 wrap-anywhere";
  const phone = lead.phone && (
    <a href={telHref(lead.phone)} className={link}>
      {lead.phone}
    </a>
  );
  const email = lead.email && (
    <a href={`mailto:${lead.email}`} className={link}>
      {lead.email}
    </a>
  );
  return (
    <Card title="Lead details">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Fact label="Phone" value={phone || "Not set"} />
        <Fact label="Last contact" value={contactAge(lead.last_contact_date)} />
        <Fact wide label="Email" value={email || "Not set"} />
        <Fact
          label="Credit score"
          value={lead.credit_score == null ? "Not set" : `${lead.credit_score} · ${creditBand(lead.credit_score)}`}
        />
        <Fact label="Interest level" value={lead.interest_level == null ? "Not set" : `${lead.interest_level}/10`} />
        <Fact label="Source" value={lead.source || "Not set"} />
        <Fact label="Added" value={formatDate(lead.created_at)} />
      </dl>
    </Card>
  );
}

function Fact({ label, value, wide }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
