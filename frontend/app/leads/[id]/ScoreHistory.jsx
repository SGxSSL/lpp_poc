"use client";

import { useCallback } from "react";
import { LoadError } from "@/components/PageState";
import { Card, EmptyState } from "@/components/ui";
import { describeReason, formatDateTime, plural } from "@/lib/format";
import { describeScoreChange, formatMetric } from "@/lib/metrics";
import { useLoad } from "@/lib/useLoad";
import { getLeadScoreHistory } from "@/services/leadService";

export default function ScoreHistory({ leadId }) {
  const load = useCallback(() => getLeadScoreHistory(leadId), [leadId]);
  const { data, loading, error, retry } = useLoad(load);

  if (loading) {
    return (
      <p role="status" className="text-sm text-muted">
        Loading the score history...
      </p>
    );
  }
  if (error) return <LoadError message={error.message} onRetry={retry} />;

  const history = data.score_history;
  if (!history.length) {
    return (
      <Card>
        <EmptyState title="No scores yet">The first score appears here after a call is analyzed.</EmptyState>
      </Card>
    );
  }

  return (
    <ol reversed className="divide-y divide-line rounded-xl border border-line bg-surface">
      {history.map((entry, index) => (
        <li key={entry.id} className="grid grid-cols-[4rem_1fr] gap-x-4 px-5 py-4">
          <p className="text-2xl font-bold tabular-nums">{formatMetric(entry.score)}</p>
          <div className="min-w-0 text-sm">
            <p className="font-medium">
              {describeScoreChange(history, index)}
              {index === 0 && <span className="font-normal text-muted"> · Current score</span>}
            </p>
            <p className="mt-0.5 text-soft wrap-anywhere">{describeReason(entry.reason)}</p>
            <p className="mt-0.5 text-muted">
              {formatDateTime(entry.created_at)} · {plural(entry.total_calls_analyzed ?? 0, "call")} analyzed
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
