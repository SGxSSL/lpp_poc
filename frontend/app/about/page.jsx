import { HeatScale, PageHeader } from "@/components/ui";

export const metadata = { title: "How scoring works" };

// Keep in step with score_factors and priority_for in backend/app/services/lead_scorer.py.
const FACTORS = [
  ["Chance to convert", 40, "The AI's estimate from the latest analyzed call"],
  ["Intent to buy", 15, "Strong adds 15, moderate 7, weak 0"],
  ["Credit score", 10, "850 adds the full 10 points"],
  ["Interest level", 10, "The 0 to 10 level saved on the lead"],
  ["Mood of the call", 10, "Positive adds 10, neutral 5. Negative takes away 5"],
  ["Clarity", 10, "How clear the conversation was, from 0 to 10"],
  ["Empathy", 10, "How much empathy the call showed, from 0 to 10"],
  ["Cooperation", 10, "How well the customer and the officer worked together"],
  ["Call length", 5, "Over 10 minutes adds 5. A shorter call adds 2"],
  ["Lead status", 5, "Active and Qualified add 5"],
];

const PRIORITIES = [
  ["Hot", "70 or more", "Call these first."],
  ["Warm", "40 to 69", "Follow up on the worries from the last call."],
  ["Cold", "Under 40", "Little interest so far. Check in later."],
  ["Not scored", "No score", "No call has been analyzed yet. This says nothing about the customer."],
];

const TERMS = [
  ["Trust", "How much the customer seems to trust the officer, from 0 to 10. It is shown for call review and is not part of the score."],
  ["Decision stage", "How far the customer is: awareness, consideration, decision, then action."],
  ["Follow-up priority", "How soon the last call suggests getting back in touch."],
];

export default function AboutPage() {
  return (
    <div className="max-w-3xl space-y-10">
      <PageHeader title="How scoring works">
        Each lead gets a score from 0 to 100, so you can see who to call first and why.
      </PageHeader>

      <Section title="From call to score">
        <ol className="list-decimal space-y-2 pl-5 marker:text-muted">
          <li>A call with a lead is saved with its transcript.</li>
          <li>You choose Analyze on the lead&apos;s page. Google Gemini reads the transcript and rates the conversation.</li>
          <li>The ratings from the latest analyzed call and the lead&apos;s own details add up to the score.</li>
        </ol>
        <p>Every new analysis adds a score. Earlier ones stay under Score history on the lead&apos;s page.</p>
      </Section>

      <Section title="What counts">
        <p>A lead can earn up to 125 points. The score is the share of those points, so 100 means every one of them.</p>
        <Table head={["Part", "Most points", "How it is counted"]} rows={FACTORS} />
      </Section>

      <Section title="Hot, warm and cold">
        <div className="max-w-md pb-2">
          <HeatScale />
        </div>
        <Table head={["Priority", "Score", "What it means"]} rows={PRIORITIES} />
      </Section>

      <Section title="Other terms">
        <dl className="space-y-3">
          {TERMS.map(([term, meaning]) => (
            <div key={term}>
              <dt className="font-semibold">{term}</dt>
              <dd className="max-w-prose text-soft">{meaning}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Use it with care">
        <p>
          The call ratings come from an AI and can be wrong. Use the score to decide who to call first, and never to approve
          or refuse a loan. Read the transcript when something looks off.
        </p>
        <p>Transcripts and credit scores are private customer data. Share them only with people who need them.</p>
      </Section>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="space-y-3 [&>p]:max-w-prose [&>p]:text-pretty">{children}</div>
    </section>
  );
}

function Table({ head, rows }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <table className="w-full text-sm">
        <thead className="border-b border-line bg-canvas text-left text-muted">
          <tr>
            {head.map((label) => (
              <th key={label} scope="col" className="px-4 py-3 font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(([name, value, note]) => (
            <tr key={name}>
              <th scope="row" className="px-4 py-3 text-left font-semibold">
                {name}
              </th>
              <td className="px-4 py-3 whitespace-nowrap tabular-nums">{value}</td>
              <td className="px-4 py-3 text-soft">{note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
