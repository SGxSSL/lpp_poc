"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle, RefreshCw, X } from "lucide-react";
import { LoadError, PageLoading } from "@/components/PageState";
import { Button, CallLink, HeatScale, PageHeader, PriorityBadge, StatusBadge } from "@/components/ui";
import { plural } from "@/lib/format";
import { formatMetric } from "@/lib/metrics";
import { useLoad } from "@/lib/useLoad";
import { useUrlState } from "@/lib/useUrlState";
import { analyzeLead, getLeadDetails } from "@/services/leadService";
import Brief from "./Brief";
import Calls from "./Calls";
import ScoreHistory from "./ScoreHistory";

// The charts are the heaviest code in the app, so they load when this tab opens.
const CallQuality = dynamic(() => import("./CallQuality"), {
  loading: () => (
    <p role="status" className="text-sm text-muted">
      Loading call quality...
    </p>
  ),
});

const TABS = [
  { id: "brief", label: "Brief" },
  { id: "calls", label: "Calls" },
  { id: "quality", label: "Call quality" },
  { id: "history", label: "Score history" },
];

const POLL_MS = 5000;

function BackToLeads() {
  const router = useRouter();
  return (
    <Link
      href="/leads"
      onClick={(event) => {
        // Returns to the list as it was left, unless the link is opened in a new tab.
        const filters = sessionStorage.getItem("leadFilters");
        if (!filters || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        router.push(`/leads${filters}`);
      }}
      className="inline-flex min-h-8 items-center gap-1.5 text-sm text-accent-strong hover:underline"
    >
      <ArrowLeft size={16} aria-hidden="true" /> All leads
    </Link>
  );
}

export default function LeadView() {
  const { id } = useParams();
  const load = useCallback(() => getLeadDetails(id), [id]);
  const { data: lead, setData: setLead, loading, error, retry } = useLoad(load);
  const [{ tab }, setView] = useUrlState({ tab: "brief" });
  const [analyzing, setAnalyzing] = useState(0); // how many calls were waiting at the start
  const [result, setResult] = useState(null);

  // Each call is saved as soon as it is analyzed, so reading the lead again shows the progress.
  useEffect(() => {
    if (!analyzing) return;
    let current = true;
    const timer = setInterval(() => {
      getLeadDetails(id).then(
        (fresh) => current && setLead(fresh),
        () => {}
      );
    }, POLL_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setLead is new on every render
  }, [analyzing, id]);

  if (loading) return <PageLoading label="Loading the lead..." />;

  if (error) {
    // 422 means the address holds something that is not a lead number.
    const notFound = error.status === 404 || error.status === 422;
    return (
      <div className="space-y-6">
        <BackToLeads />
        <PageHeader title={notFound ? "Lead not found" : "Lead"} />
        <LoadError
          message={notFound ? "This lead doesn't exist, or it has been removed." : error.message}
          onRetry={notFound ? undefined : retry}
        />
      </div>
    );
  }

  const waiting = lead.call_logs.filter((call) => call.transcription && !call.analysis).length;
  const analyzeFirst = waiting > 0 && lead.lead_score == null;

  const analyze = async () => {
    setAnalyzing(waiting);
    setResult(null);
    let status;
    try {
      status = await analyzeLead(id);
    } catch (err) {
      status = { success: false, requestError: err.message };
    }
    try {
      setLead(await getLeadDetails(id));
    } catch {
      status = { ...status, refreshFailed: true };
    }
    setAnalyzing(0);
    setResult(status);
  };

  const current = TABS.some((t) => t.id === tab) ? tab : "brief";
  const moveTab = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = TABS.findIndex((t) => t.id === current);
    const next = TABS[(index + step + TABS.length) % TABS.length].id;
    setView({ tab: next });
    document.getElementById(`tab-${next}`).focus();
  };

  return (
    <div className="space-y-5">
      <BackToLeads />

      <div className="on-deep flex flex-wrap items-center justify-between gap-x-10 gap-y-5 rounded-2xl bg-deep p-6 text-surface">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight wrap-anywhere">{lead.name || "Unnamed lead"}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-on-deep">
            {lead.lead_type || "Loan type not set"} <StatusBadge status={lead.status} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-10 gap-y-5">
          <div className="w-64">
            <div className="flex items-center gap-3">
              {lead.lead_score != null && (
                <p>
                  <span className="font-display text-5xl leading-none font-bold">{formatMetric(lead.lead_score)}</span>
                  <span className="text-sm text-on-deep"> / 100</span>
                  <span className="sr-only"> lead score</span>
                </p>
              )}
              <PriorityBadge priority={lead.priority} />
            </div>
            <div className="mt-4">
              <HeatScale score={lead.lead_score} onDeep />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(waiting > 0 || analyzing > 0) && (
              <Button look={analyzeFirst ? "bright" : "outline"} onClick={analyze} disabled={analyzing > 0}>
                <RefreshCw
                  size={16}
                  aria-hidden="true"
                  className={analyzing ? "animate-spin motion-reduce:animate-none" : ""}
                />
                {analyzing ? "Analyzing..." : `Analyze ${plural(waiting, "call")}`}
              </Button>
            )}
            <CallLink phone={lead.phone} name={lead.name} look={analyzeFirst ? "outline" : "bright"}>
              Call {lead.phone}
            </CallLink>
          </div>
        </div>
      </div>

      {analyzing > 0 && (
        <div role="status" className="rounded-lg bg-accent-tint p-4 text-sm">
          {Math.max(0, analyzing - waiting)} of {plural(analyzing, "call")} analyzed. This can take a few minutes. You can
          keep reading this page.
        </div>
      )}
      {result && <AnalysisResult result={result} onRetry={analyze} onDismiss={() => setResult(null)} />}

      <div
        role="tablist"
        aria-label="About this lead"
        onKeyDown={moveTab}
        className="flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]"
      >
        {TABS.map(({ id: tabId, label }) => {
          const selected = tabId === current;
          return (
            <button
              key={tabId}
              type="button"
              role="tab"
              id={`tab-${tabId}`}
              aria-selected={selected}
              aria-controls="tab-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => setView({ tab: tabId })}
              className={`relative min-h-11 px-4 text-sm font-medium whitespace-nowrap -outline-offset-2 transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.75 after:rounded-t after:bg-accent after:transition-transform after:duration-300 after:ease-settle ${
                selected ? "text-accent-strong" : "text-soft after:scale-x-0 hover:text-ink"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div key={current} className="animate-settle" role="tabpanel" id="tab-panel" aria-labelledby={`tab-${current}`}>
        {current === "brief" && <Brief lead={lead} waiting={waiting} onShowCalls={() => setView({ tab: "calls" })} />}
        {current === "calls" && <Calls calls={lead.call_logs} />}
        {current === "quality" && <CallQuality calls={lead.call_logs} />}
        {current === "history" && <ScoreHistory key={`${id}-${lead.lead_score}`} leadId={id} />}
      </div>
    </div>
  );
}

function AnalysisResult({ result, onRetry, onDismiss }) {
  const failed = result.analysis_errors?.length || 0;
  const title = result.success
    ? "Analysis complete"
    : result.requestError
      ? "We couldn't confirm the analysis"
      : failed > 0
        ? `${plural(failed, "call")} couldn't be analyzed`
        : "We couldn't score this lead";
  const Icon = result.success ? CheckCircle : AlertCircle;

  return (
    <div
      role={result.success ? "status" : "alert"}
      className={`flex items-start gap-3 rounded-lg p-4 text-sm ${result.success ? "bg-good-tint" : "bg-bad-tint"}`}
    >
      <Icon size={20} aria-hidden="true" className={`shrink-0 ${result.success ? "text-good" : "text-bad"}`} />
      <div className="flex-1 space-y-1">
        <p className="font-semibold">{title}</p>
        {result.newly_analyzed > 0 && <p>Analyzed {plural(result.newly_analyzed, "call")}.</p>}
        {result.newly_scored && <p>New lead score: {formatMetric(result.score_value)}.</p>}
        {result.requestError && <p>{result.requestError}</p>}
        {!result.success && (
          <p>Your calls and transcripts are still saved. Try again, or read the transcripts under Calls.</p>
        )}
        {result.refreshFailed && <p>This page may be out of date. Reload it to see the latest details.</p>}
        {!result.success && (
          <Button onClick={onRetry} className="mt-2">
            Try again
          </Button>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className="grid size-8 shrink-0 place-items-center rounded-lg text-soft hover:text-ink"
      >
        <X size={18} />
      </button>
    </div>
  );
}
