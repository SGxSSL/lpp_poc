import { AlertCircle } from "lucide-react";
import { Button, PageHeader } from "@/components/ui";

export function PageLoading({ title, label }) {
  return (
    <div className="space-y-6">
      {title ? (
        <PageHeader title={title} />
      ) : (
        <div className="h-9 w-64 animate-pulse rounded bg-line motion-reduce:animate-none" />
      )}
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden="true" className="animate-pulse space-y-3 motion-reduce:animate-none">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="h-16 rounded-lg bg-line/70" />
        ))}
      </div>
    </div>
  );
}

// Stays inside the page, so the title and menu remain in place.
export function LoadError({ message, onRetry, children }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-bad/30 bg-bad-tint p-4">
      <AlertCircle className="mt-0.5 size-5 shrink-0 text-bad" aria-hidden="true" />
      <div>
        <p className="text-sm text-ink">{message}</p>
        <div className="mt-3 flex flex-wrap gap-3 empty:hidden">
          {onRetry && <Button onClick={onRetry}>Try again</Button>}
          {children}
        </div>
      </div>
    </div>
  );
}

export function PageError({ title, error, retry }) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} />
      <LoadError message={error.message} onRetry={retry} />
    </div>
  );
}
