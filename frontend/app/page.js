"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getCallList } from "@/services/leadService";
import { PageError, PageLoading } from "@/components/PageState";
import { CallLink, EmptyState, HeatScale, PageHeader, PriorityBadge, Score, StatusBadge } from "@/components/ui";
import { contactAge } from "@/lib/format";
import { formatMetric } from "@/lib/metrics";
import { useLoad } from "@/lib/useLoad";

const TITLE = "Who to call next";

export default function CallListPage() {
  const { data, loading, error, retry } = useLoad(getCallList);

  if (loading) return <PageLoading title={TITLE} label="Loading the call list..." />;
  if (error) return <PageError title={TITLE} error={error} retry={retry} />;

  const { summary, priority_leads: leads } = data;
  const [first, ...others] = leads;
  const counts = [
    { label: "hot", value: summary.hot_leads, href: "/leads?priority=hot" },
    { label: "active", value: summary.active_leads, href: "/leads?status=Active" },
    { label: "with calls to analyze", value: summary.leads_waiting, href: "/leads?waiting=1" },
    { label: "leads in total", value: summary.total_leads, href: "/leads" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <PageHeader title={TITLE}>
          Open leads with the highest scores.{" "}
          <Link href="/about" className="text-accent-strong underline underline-offset-4">
            How scoring works
          </Link>
        </PageHeader>
        <ul className="flex flex-wrap gap-x-5 text-sm text-soft">
          {counts.map(({ label, value, href }) => (
            <li key={label}>
              <Link href={href} className="inline-flex min-h-8 items-center gap-1 hover:text-accent-strong hover:underline">
                <span className="font-semibold tabular-nums text-ink">{value.toLocaleString("en-US")}</span> {label}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {leads.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState title="No scored leads yet">
            Open a lead and analyze its calls. Scored leads appear here, best first.{" "}
            <Link href="/leads" className="text-accent-strong underline underline-offset-4">
              Go to leads
            </Link>
          </EmptyState>
        </div>
      ) : (
        <>
          <FirstLead lead={first} />
          {others.length > 0 && (
            <ol start={2} className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {others.map((lead, index) => (
                <li
                  key={lead.id}
                  style={{ animationDelay: `${index * 40}ms` }}
                  className="relative grid animate-settle gap-x-6 gap-y-3 px-5 py-4 transition-colors hover:bg-canvas md:grid-cols-[13rem_1fr] xl:grid-cols-[14rem_8.5rem_1fr_auto] xl:items-center"
                >
                  <div className="min-w-0">
                    <h2 className="font-semibold wrap-anywhere">
                      {/* after:inset-0 stretches the link over the row, so the whole row is clickable */}
                      <Link href={`/leads/${lead.id}`} className="after:absolute after:inset-0 hover:text-accent-strong">
                        {lead.name || "Unnamed lead"}
                      </Link>
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                      {lead.lead_type || "Loan type not set"} <StatusBadge status={lead.status} />
                    </p>
                  </div>
                  <Score score={lead.lead_score} priority={lead.priority} />
                  <div className="min-w-0 text-sm">
                    <p className="text-pretty">{lead.next_actions || "No next step was suggested."}</p>
                    {(lead.objections || lead.pain_points) && (
                      <p className="mt-1 text-pretty text-muted">Worry: {lead.objections || lead.pain_points}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 xl:w-44 xl:flex-col xl:items-end">
                    <CallLink phone={lead.phone} name={lead.name} />
                    <p className="text-xs text-muted">Last contact: {contactAge(lead.last_contact_date).toLowerCase()}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </>
      )}

      <Link
        href="/leads"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent-strong hover:underline"
      >
        See all leads by score <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </div>
  );
}

function FirstLead({ lead }) {
  const worry = lead.objections || lead.pain_points;
  return (
    <section className="on-deep relative grid animate-settle gap-x-10 gap-y-5 rounded-2xl bg-deep p-6 text-surface lg:grid-cols-[18rem_1fr] xl:grid-cols-[20rem_1fr_auto] xl:items-center">
      <div className="min-w-0">
        <h2 className="text-2xl font-bold wrap-anywhere">
          <Link href={`/leads/${lead.id}`} className="underline-offset-4 after:absolute after:inset-0 hover:underline">
            {lead.name || "Unnamed lead"}
          </Link>
        </h2>
        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-on-deep">
          {lead.lead_type || "Loan type not set"} <StatusBadge status={lead.status} />
        </p>
        <div className="mt-5 flex items-center gap-4">
          <p className="font-display text-5xl leading-none font-bold">
            <span className="sr-only">Lead score: </span>
            {formatMetric(lead.lead_score)}
          </p>
          <PriorityBadge priority={lead.priority} />
        </div>
        <div className="mt-4">
          <HeatScale score={lead.lead_score} onDeep />
        </div>
      </div>
      <div className="min-w-0 max-w-prose">
        <p className="font-display text-xl font-semibold text-pretty">{lead.next_actions || "No next step was suggested."}</p>
        {worry && <p className="mt-2 text-pretty text-on-deep">Worry: {worry}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:col-start-2 xl:col-start-auto xl:flex-col xl:items-end">
        <CallLink phone={lead.phone} name={lead.name} look="bright">
          Call {lead.phone}
        </CallLink>
        <p className="text-xs text-on-deep">Last contact: {contactAge(lead.last_contact_date).toLowerCase()}</p>
      </div>
    </section>
  );
}
