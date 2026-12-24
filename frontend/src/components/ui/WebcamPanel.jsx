import { Camera, CameraOff, FlipHorizontal2, ShieldCheck } from "lucide-react";
import Button from "./Button.jsx";
import Badge from "./Badge.jsx";
import LoadingState from "./LoadingState.jsx";
import ErrorState from "./ErrorState.jsx";
import EmptyState from "./EmptyState.jsx";
import { useWebcam } from "../../hooks/useWebcam.js";

/**
 * Reusable webcam viewport using real browser MediaDevices API.
 * Does NOT simulate sign recognition or AI landmark tracking.
 */
export default function WebcamPanel({
  webcam = null,
  title = "Camera feed",
  idleTitle = "Webcam is turned off",
  idleDescription = "Enable your camera to preview your live video feed. Sign recognition processing will connect when the Flask ML backend is ready.",
  activeStatusLabel = "Model not connected",
  activeStatusVariant = "warning",
  extraBadges = null,
  bottomNotice = "Live video preview only — AI sign recognition is not connected yet.",
  footerNote = "Video stays local in your browser until backend inference is enabled.",
  aspectClass = "aspect-video",
  className = "",
}) {
  const internalWebcam = useWebcam();
  const { videoRef, status, error, isMirrored, toggleMirror, start, stop } =
    webcam || internalWebcam;

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div
        className={`relative overflow-hidden rounded-2xl border ${
          status === "active" || status === "loading"
            ? "border-slate-800 bg-slate-950"
            : status === "error"
              ? "border-rose-200/80 bg-rose-50/50"
              : "border-dashed border-slate-300/90 bg-gradient-to-br from-slate-50 via-indigo-50 to-violet-50"
        } ${aspectClass} flex items-center justify-center`}
      >
        {status === "active" ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${
                isMirrored ? "-scale-x-100" : ""
              }`}
              aria-label={title}
            />
            <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
              <Badge variant="success" dot>
                Camera live
              </Badge>
              {activeStatusLabel && (
                <Badge variant={activeStatusVariant}>{activeStatusLabel}</Badge>
              )}
              {extraBadges}
            </div>
            {bottomNotice && (
              <div className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-xl bg-slate-950/75 px-3 py-2 text-xs text-slate-200 backdrop-blur-sm">
                {bottomNotice}
              </div>
            )}
          </>
        ) : status === "loading" ? (
          <div className="w-full px-4">
            <LoadingState
              label="Requesting camera access..."
              detail="Approve the permission prompt in your browser if shown."
              className="[&_p]:text-slate-200"
            />
          </div>
        ) : status === "error" ? (
          <div className="w-full max-w-md px-4">
            <ErrorState
              title="Camera unavailable"
              message={error}
              onRetry={start}
              retryLabel="Retry camera"
              compact
            />
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <EmptyState
              icon={Camera}
              title={idleTitle}
              description={idleDescription}
              action={
                <Button variant="primary" icon={Camera} onClick={start}>
                  Enable Camera
                </Button>
              }
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
          <span>{footerNote}</span>
        </div>

        <div className="flex items-center gap-2">
          {status === "active" && (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={FlipHorizontal2}
                onClick={toggleMirror}
              >
                {isMirrored ? "Unmirror" : "Mirror"}
              </Button>
              <Button
                variant="danger"
                size="sm"
                icon={CameraOff}
                onClick={stop}
              >
                Stop Camera
              </Button>
            </>
          )}
          {status === "idle" && (
            <Button variant="subtle" size="sm" icon={Camera} onClick={start}>
              Start Preview
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
