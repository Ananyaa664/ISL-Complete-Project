import { Film, Image as ImageIcon } from "lucide-react";
import EmptyState from "./EmptyState.jsx";
import LoadingState from "./LoadingState.jsx";
import ErrorState from "./ErrorState.jsx";

/**
 * Clean media frame for verified ISL sign videos or images.
 * Never renders stock photos, random images, or unrelated videos.
 */
export default function MediaStage({
  type = "video", // "video" | "image"
  src = null,
  alt = "ISL sign demonstration",
  loading = false,
  error = null,
  onRetry,
  emptyTitle,
  emptyDescription,
  aspectClass = "aspect-video",
  className = "",
}) {
  const Icon = type === "image" ? ImageIcon : Film;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-dashed border-slate-300/90 bg-gradient-to-br from-slate-50 via-indigo-50/30 to-violet-50/30 ${aspectClass} flex items-center justify-center ${className}`}
    >
      {loading ? (
        <LoadingState
          label={`Loading sign ${type}...`}
          detail="Fetching media from the backend service."
        />
      ) : error ? (
        <div className="w-full max-w-md px-4">
          <ErrorState
            title={`Unable to load ${type}`}
            message={error}
            onRetry={onRetry}
            compact
          />
        </div>
      ) : src ? (
        type === "video" ? (
          <video
            src={src}
            controls
            playsInline
            className="h-full w-full object-contain bg-slate-950"
          />
        ) : (
          <img
            src={src}
            alt={alt}
            className="h-full w-full object-contain p-4"
          />
        )
      ) : (
        <EmptyState
          icon={Icon}
          title={
            emptyTitle ||
            (type === "video"
              ? "No sign video loaded"
              : "No sign image loaded")
          }
          description={
            emptyDescription ||
            "Verified Indian Sign Language media will display here once connected to the Flask backend assets."
          }
        />
      )}
    </div>
  );
}
