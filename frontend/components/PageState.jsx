import { AlertCircle } from "lucide-react";

export function PageLoading({ title, label }) {
  return (
    <div className="space-y-6">
      {title ? (
        <h1 className="text-2xl font-bold text-gray-800">{title}</h1>
      ) : (
        <div className="h-8 w-64 rounded bg-gray-200 animate-pulse motion-reduce:animate-none" />
      )}
      <p role="status" className="text-sm text-gray-600">
        {label}
      </p>
      <div
        aria-hidden="true"
        className="space-y-4 animate-pulse motion-reduce:animate-none"
      >
        <div className="h-24 rounded-xl bg-gray-200" />
        <div className="h-96 rounded-xl bg-gray-200" />
      </div>
    </div>
  );
}

// Stays inside the page, so the title and menu remain in place.
export function LoadError({ message, onRetry, children }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4"
    >
      <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-red-700" />
      <div>
        <p className="text-sm text-red-900">{message}</p>
        <div className="mt-3 flex flex-wrap gap-3 empty:hidden">
          {onRetry && (
            <button
              onClick={onRetry}
              className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              Try again
            </button>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
