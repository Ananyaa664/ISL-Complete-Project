import { AlertCircle, RefreshCw } from "lucide-react";
import Button from "./Button.jsx";

export default function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  retryLabel = "Try again",
  compact = false,
  className = "",
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center rounded-xl border border-rose-200/80 bg-rose-50/60 text-center ${
        compact ? "px-4 py-5" : "px-6 py-8"
      } ${className}`}
    >
      <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-rose-900">{title}</h3>
      {message && (
        <p className="mt-1 max-w-md text-xs leading-relaxed text-rose-700">
          {message}
        </p>
      )}
      {onRetry && (
        <div className="mt-3.5">
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
