import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Camera,
  Hand,
  Languages,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import Card from "../../components/ui/Card.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import ErrorState from "../../components/ui/ErrorState.jsx";
import LanguageSelect from "../../components/ui/LanguageSelect.jsx";
import WebcamPanel from "../../components/ui/WebcamPanel.jsx";
import {
  fetchRecognitionStatus,
  recognizeFrameBlob,
} from "../../api/recognition.js";
import { useWebcam } from "../../hooks/useWebcam.js";
import { SUPPORTED_LANGUAGES } from "../../utils/languages.js";
import { createPredictionSmoother } from "../../utils/predictionSmoother.js";

const CAPTURE_INTERVAL_MS = 450;
const SMOOTH_WINDOW_SIZE = 5;
const SMOOTH_MIN_VOTES = 3;

const RECOGNITION_MODES = [
  { id: "alphabet", label: "Alphabets (A–Z)", noun: "alphabet" },
  { id: "number", label: "Numbers (0–9)", noun: "number" },
  { id: "word", label: "Common Words", noun: "word" },
];

function formatPercent(value) {
  if (typeof value !== "number" || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

export default function RecognitionPage() {
  const webcam = useWebcam();
  const [activeMode, setActiveMode] = useState("alphabet");

  // Backend readiness state from GET /api/recognition/status?mode=...
  const [backendStatus, setBackendStatus] = useState({
    loading: true,
    ready: false,
    threshold: null,
    numClasses: 0,
    featureSize: null,
    detectorReady: false,
    modelLoaded: false,
    error: null,
    detail: null,
    modes: {},
  });

  // Live inference loop state
  const [isRecognizing, setIsRecognizing] = useState(true);
  const [latestResult, setLatestResult] = useState(null);
  const [smoothed, setSmoothed] = useState({
    label: null,
    confidence: null,
    votes: 0,
    windowSize: SMOOTH_WINDOW_SIZE,
    samplesInWindow: 0,
    isStable: false,
  });
  const [inferenceError, setInferenceError] = useState(null);
  const [isSendingFrame, setIsSendingFrame] = useState(false);

  // User-assembled text from genuine stabilized letters
  const [spelledText, setSpelledText] = useState("");
  const lastSpokenRef = useRef(null);
  const smootherRef = useRef(
    createPredictionSmoother({
      windowSize: SMOOTH_WINDOW_SIZE,
      minVotes: SMOOTH_MIN_VOTES,
    })
  );

  // Language & speech controls
  const [targetLanguage, setTargetLanguage] = useState("hi");
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [speechNotice, setSpeechNotice] = useState(null);

  const selectedLanguage =
    SUPPORTED_LANGUAGES.find((lang) => lang.code === targetLanguage) ||
    SUPPORTED_LANGUAGES[0];

  const speechSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const loadBackendStatus = useCallback(
    async (modeToCheck, signal) => {
      const targetMode = modeToCheck || activeMode;
      setBackendStatus((prev) => ({ ...prev, loading: true, error: null }));
      try {
        const data = await fetchRecognitionStatus(targetMode, signal);
        setBackendStatus({
          loading: false,
          ready: Boolean(data?.ready_for_inference),
          threshold:
            typeof data?.model?.confidence_threshold === "number"
              ? data.model.confidence_threshold
              : null,
          numClasses: Number(data?.model?.num_classes || 0),
          featureSize: data?.feature_size ?? null,
          detectorReady: Boolean(data?.detector?.ready),
          modelLoaded: Boolean(data?.model?.loaded),
          error: null,
          detail: data,
          modes: data?.modes || {},
        });
      } catch (err) {
        if (err.name === "AbortError") return;
        setBackendStatus({
          loading: false,
          ready: false,
          threshold: null,
          numClasses: 0,
          featureSize: null,
          detectorReady: false,
          modelLoaded: false,
          error: err.message || "Unable to reach /api/recognition/status.",
          detail: null,
          modes: {},
        });
      }
    },
    [activeMode]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadBackendStatus(activeMode, controller.signal);
    return () => controller.abort();
  }, [activeMode, loadBackendStatus]);

  // Clear stale predictions immediately when switching recognition modes
  useEffect(() => {
    smootherRef.current.reset();
    setLatestResult(null);
    setInferenceError(null);
    setIsSendingFrame(false);
    lastSpokenRef.current = null;
    setSmoothed({
      label: null,
      confidence: null,
      votes: 0,
      windowSize: SMOOTH_WINDOW_SIZE,
      samplesInWindow: 0,
      isStable: false,
    });
  }, [activeMode]);

  // Clear live predictions cleanly when camera stops or recognition pauses
  useEffect(() => {
    if (webcam.status !== "active" || !isRecognizing || !backendStatus.ready) {
      smootherRef.current.reset();
      setIsSendingFrame(false);
      setSmoothed({
        label: null,
        confidence: null,
        votes: 0,
        windowSize: SMOOTH_WINDOW_SIZE,
        samplesInWindow: 0,
        isStable: false,
      });
      if (webcam.status !== "active") {
        setLatestResult(null);
        setInferenceError(null);
        lastSpokenRef.current = null;
      }
    }
  }, [webcam.status, isRecognizing, backendStatus.ready]);

  // Sequential frame capture -> POST /api/recognition/predict (no overlapping requests)
  useEffect(() => {
    if (
      webcam.status !== "active" ||
      !isRecognizing ||
      !backendStatus.ready
    ) {
      return undefined;
    }

    let cancelled = false;
    let timerId = null;
    let activeController = null;

    const tick = async () => {
      if (cancelled) return;

      const blob = await webcam.captureFrameBlob({
        maxWidth: 640,
        quality: 0.82,
      });
      if (cancelled) return;

      if (!blob) {
        timerId = window.setTimeout(tick, 250);
        return;
      }

      activeController = new AbortController();
      setIsSendingFrame(true);

      try {
        const result = await recognizeFrameBlob(
          blob,
          activeMode,
          activeController.signal
        );
        if (cancelled) return;
        setInferenceError(null);
        setLatestResult(result);
        setSmoothed(smootherRef.current.push(result));
      } catch (err) {
        if (cancelled || err.name === "AbortError") return;
        const message =
          err.data?.message ||
          err.data?.error ||
          err.message ||
          "Recognition request failed.";
        setInferenceError(message);
        setLatestResult(err.data || null);
        setSmoothed(smootherRef.current.push(null));
      } finally {
        if (!cancelled) {
          setIsSendingFrame(false);
          timerId = window.setTimeout(tick, CAPTURE_INTERVAL_MS);
        }
      }
    };

    timerId = window.setTimeout(tick, 250);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (activeController) activeController.abort();
    };
  }, [
    webcam.status,
    webcam.captureFrameBlob,
    isRecognizing,
    backendStatus.ready,
    activeMode,
  ]);

  const speakText = useCallback(
    (text) => {
      if (!speechSupported) {
        setSpeechNotice("Browser speech synthesis is unavailable.");
        return;
      }
      if (!text || !text.trim()) {
        setSpeechNotice(
          "No recognized alphabet or text is available to read aloud yet."
        );
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.trim());
      utterance.lang = "en-IN";
      utterance.rate = speechRate;
      window.speechSynthesis.speak(utterance);
      setSpeechNotice(null);
    },
    [speechRate, speechSupported]
  );

  // Auto-speak only when a new genuine stabilized letter appears
  useEffect(() => {
    if (!autoSpeak || !smoothed.isStable || !smoothed.label) {
      if (!smoothed.isStable) {
        lastSpokenRef.current = null;
      }
      return;
    }
    if (lastSpokenRef.current !== smoothed.label) {
      lastSpokenRef.current = smoothed.label;
      speakText(smoothed.label);
    }
  }, [autoSpeak, smoothed.isStable, smoothed.label, speakText]);

  const handleSpeak = () => {
    const textToSpeak = spelledText.trim() || smoothed.label || "";
    speakText(textToSpeak);
  };

  const handleStopSpeech = () => {
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeechNotice(null);
  };

  const handleAppendLetter = () => {
    if (!smoothed.label) return;
    setSpelledText((prev) => `${prev}${smoothed.label}`);
  };

  // Determine honest active display values
  const threshold =
    typeof latestResult?.threshold === "number"
      ? latestResult.threshold
      : backendStatus.threshold ?? 0.7;

  const handsDetected =
    typeof latestResult?.hands_detected === "number"
      ? latestResult.hands_detected
      : null;
  const handedness = Array.isArray(latestResult?.handedness)
    ? latestResult.handedness
    : [];
  const topK = Array.isArray(latestResult?.top_k) ? latestResult.top_k : [];

  const liveConfidence =
    smoothed.isStable && typeof smoothed.confidence === "number"
      ? smoothed.confidence
      : typeof latestResult?.confidence === "number"
        ? latestResult.confidence
        : null;

  const confidencePercent =
    liveConfidence !== null ? Math.round(liveConfidence * 100) : 0;

  let statusBadge = { variant: "neutral", label: "Checking backend" };
  if (!backendStatus.loading) {
    if (backendStatus.error) {
      statusBadge = { variant: "danger", label: "Backend unreachable" };
    } else if (!backendStatus.ready) {
      statusBadge = { variant: "warning", label: "Model not ready" };
    } else if (webcam.status !== "active") {
      statusBadge = { variant: "primary", label: "Model Ready" };
    } else if (!isRecognizing) {
      statusBadge = { variant: "neutral", label: "Paused" };
    } else if (inferenceError) {
      statusBadge = { variant: "danger", label: "Request error" };
    } else if (latestResult?.status === "no_hand_detected") {
      statusBadge = { variant: "warning", label: "No hand detected" };
    } else if (latestResult?.status === "low_confidence") {
      statusBadge = { variant: "warning", label: "Low confidence" };
    } else if (smoothed.isStable && smoothed.label) {
      statusBadge = { variant: "success", label: `Stable: ${smoothed.label}` };
    } else if (latestResult?.status === "recognized") {
      statusBadge = { variant: "primary", label: "Stabilizing..." };
    } else {
      statusBadge = { variant: "primary", label: "Listening..." };
    }
  }

  let confidenceStateBadge = { variant: "neutral", label: "Awaiting inference" };
  if (webcam.status === "active" && isRecognizing && backendStatus.ready) {
    if (latestResult?.status === "no_hand_detected") {
      confidenceStateBadge = { variant: "warning", label: "No hand" };
    } else if (latestResult?.status === "low_confidence") {
      confidenceStateBadge = {
        variant: "warning",
        label: `Below ${Math.round(threshold * 100)}%`,
      };
    } else if (smoothed.isStable) {
      confidenceStateBadge = { variant: "success", label: "Smoothed avg" };
    } else if (latestResult?.status === "recognized") {
      confidenceStateBadge = { variant: "primary", label: "Latest frame" };
    }
  }

  const webcamExtraBadges =
    webcam.status === "active" && handsDetected !== null ? (
      <Badge variant={handsDetected === 0 ? "warning" : "primary"}>
        <Hand className="h-3 w-3" aria-hidden="true" />
        {handsDetected === 0
          ? "0 hands"
          : `${handsDetected} ${handsDetected === 1 ? "hand" : "hands"}${
              handedness.length ? ` (${handedness.join(" + ")})` : ""
            }`}
      </Badge>
    ) : null;

  const webcamBottomNotice = !backendStatus.ready
    ? "Camera preview only — backend recognition model is not ready yet."
    : !isRecognizing
      ? "Recognition paused. Click Resume Recognition to send live frames."
      : isSendingFrame
        ? "Analyzing live unmirrored camera frame via Flask MediaPipe pipeline..."
        : latestResult?.status === "no_hand_detected"
          ? "No hand detected. Keep one or both hands clearly inside the camera frame."
          : latestResult?.status === "low_confidence"
            ? `Low confidence (${formatPercent(latestResult.confidence)} < ${Math.round(
                threshold * 100
              )}%). Hold the ISL sign steady and well-lit.`
            : "Live ISL alphabet recognition active (unmirrored frame sent for accurate handedness).";

  return (
    <div className="space-y-6">
      {/* Recognition Mode Selector */}
      <Card noPadding>
        <div
          role="tablist"
          aria-label="ISL recognition mode"
          className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          {RECOGNITION_MODES.map((m) => {
            const isSelected = activeMode === m.id;
            const modeReady = Boolean(
              backendStatus.modes?.[m.id]?.ready_for_inference
            );
            return (
              <button
                key={m.id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => setActiveMode(m.id)}
                className={`flex items-center justify-between gap-2 px-5 py-3.5 text-left transition-all cursor-pointer ${
                  isSelected
                    ? "bg-gradient-to-r from-indigo-50/90 to-violet-50/60 text-indigo-900"
                    : "bg-white text-slate-600 hover:bg-slate-50/80"
                }`}
              >
                <span className="text-sm font-semibold">{m.label}</span>
                <Badge
                  variant={
                    backendStatus.loading
                      ? "neutral"
                      : modeReady
                        ? "success"
                        : "warning"
                  }
                >
                  {backendStatus.loading
                    ? "Checking"
                    : modeReady
                      ? "Ready"
                      : "No model"}
                </Badge>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Main responsive grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Live Webcam Column */}
        <div className="xl:col-span-7 flex flex-col gap-6">
          <Card
            title="Live Webcam Feed"
            subtitle="Real-time ISL alphabet recognition powered by Flask + MediaPipe (supports 1 & 2 hands)"
            icon={Camera}
            action={
              <div className="flex items-center gap-2">
                <Badge variant={statusBadge.variant} dot>
                  {statusBadge.label}
                </Badge>
                {webcam.status === "active" && backendStatus.ready && (
                  <Button
                    variant={isRecognizing ? "secondary" : "primary"}
                    size="sm"
                    icon={isRecognizing ? Pause : Play}
                    onClick={() => setIsRecognizing((prev) => !prev)}
                  >
                    {isRecognizing ? "Pause" : "Resume"}
                  </Button>
                )}
                {!backendStatus.loading && !backendStatus.ready && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={RefreshCw}
                    onClick={() => loadBackendStatus()}
                  >
                    Recheck
                  </Button>
                )}
              </div>
            }
          >
            {backendStatus.error && (
              <div className="mb-4">
                <ErrorState
                  title="Recognition backend unreachable"
                  message={backendStatus.error}
                  onRetry={() => loadBackendStatus()}
                  retryLabel="Retry status check"
                  compact
                />
              </div>
            )}

            {!backendStatus.loading &&
              !backendStatus.error &&
              !backendStatus.ready && (
                <div className="mb-4">
                  <ErrorState
                    title="Trained model or detector not ready"
                    message={
                      backendStatus.detail?.model?.message ||
                      backendStatus.detail?.detector?.message ||
                      "Ensure hand_landmarker.task and isl_alphabet_model.joblib exist in backend/data/models/."
                    }
                    onRetry={() => loadBackendStatus()}
                    retryLabel="Recheck status"
                    compact
                  />
                </div>
              )}

            <WebcamPanel
              webcam={webcam}
              title="ISL recognition webcam feed"
              idleTitle={
                backendStatus.ready
                  ? "Camera preview is off"
                  : "Camera preview available (backend not ready)"
              }
              idleDescription={
                backendStatus.ready
                  ? `Click Enable Camera to begin live ISL alphabet recognition (${backendStatus.numClasses} classes, 1 & 2 hands). Display mirroring does not affect the frame sent to Flask.`
                  : "Enable your camera to verify framing and lighting. Recognition will start automatically once the Flask API reports ready."
              }
              activeStatusLabel={
                backendStatus.ready
                  ? isRecognizing
                    ? "Live recognition active"
                    : "Recognition paused"
                  : "Model not ready"
              }
              activeStatusVariant={
                backendStatus.ready
                  ? isRecognizing
                    ? "primary"
                    : "neutral"
                  : "warning"
              }
              extraBadges={webcamExtraBadges}
              bottomNotice={webcamBottomNotice}
              footerNote="Frames are sent only to your local Flask server (POST /api/recognition/predict)."
            />

            {inferenceError && webcam.status === "active" && (
              <div className="mt-4">
                <ErrorState
                  title="Frame recognition error"
                  message={inferenceError}
                  compact
                />
              </div>
            )}
          </Card>

          {/* Recognized Sign & English Translation */}
          <Card
            title="Recognised Sign & Translation"
            subtitle="Stabilized ISL alphabet output (majority of last 5 frames) and translation status"
            icon={Languages}
            action={
              <Badge variant={smoothed.isStable ? "success" : "neutral"}>
                {smoothed.isStable
                  ? `${smoothed.votes}/${smoothed.samplesInWindow} frames agree`
                  : "No stable sign"}
              </Badge>
            }
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Recognised ISL Alphabet
                  </p>
                  {handsDetected !== null && (
                    <Badge variant={handsDetected === 0 ? "warning" : "neutral"}>
                      {handsDetected} {handsDetected === 1 ? "hand" : "hands"}
                    </Badge>
                  )}
                </div>

                <div className="mt-3 min-h-[116px] flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white px-4 py-4 text-center">
                  {webcam.status !== "active" ? (
                    <p className="text-xs text-slate-500">
                      Enable your camera to run live recognition against{" "}
                      <code>POST /api/recognition/predict</code>.
                    </p>
                  ) : !isRecognizing ? (
                    <p className="text-xs text-slate-500">
                      Live recognition is paused. Resume to detect signs.
                    </p>
                    ) : latestResult?.status === "no_hand_detected" ? (
                    <>
                      <p className="text-sm font-semibold text-amber-700">
                        No hand detected
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Show one or both hands clearly in frame with good
                        lighting.
                      </p>
                    </>
                  ) : smoothed.isStable && smoothed.label ? (
                    <>
                      <span className="text-5xl font-bold tracking-tight text-indigo-700">
                        {smoothed.label}
                      </span>
                      <p className="mt-1 text-xs font-medium text-emerald-700">
                        Confidence: {formatPercent(smoothed.confidence)} (avg of{" "}
                        {smoothed.votes} agreeing frames)
                      </p>
                    </>
                  ) : latestResult?.status === "low_confidence" ? (
                    <>
                      <p className="text-sm font-semibold text-amber-700">
                        Low confidence — no letter confirmed
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Model top candidate was{" "}
                        <span className="font-semibold text-slate-700">
                          {latestResult.raw_prediction}
                        </span>{" "}
                        at {formatPercent(latestResult.confidence)} (below{" "}
                        {Math.round(threshold * 100)}% threshold).
                      </p>
                    </>
                  ) : latestResult?.status === "recognized" ? (
                    <>
                      <p className="text-sm font-semibold text-indigo-700">
                        Stabilizing prediction…
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Latest frame: <strong>{latestResult.prediction}</strong>{" "}
                        ({formatPercent(latestResult.confidence)}) — waiting for{" "}
                        {SMOOTH_MIN_VOTES}/{SMOOTH_WINDOW_SIZE} agreeing frames.
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Waiting for the first frame result from Flask…
                    </p>
                  )}
                </div>

                {/* Simple letter buffer for real fingerspelling */}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-800 truncate">
                    {spelledText || (
                      <span className="font-sans text-slate-400">
                        Spelled text buffer empty
                      </span>
                    )}
                  </div>
                  <Button
                    variant="subtle"
                    size="sm"
                    icon={Plus}
                    disabled={!smoothed.isStable || !smoothed.label}
                    onClick={handleAppendLetter}
                    title="Append stabilized letter to spelled text"
                  >
                    Add
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    disabled={!spelledText}
                    onClick={() => setSpelledText("")}
                    aria-label="Clear spelled text"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 flex flex-col">
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  {selectedLanguage.label} Output
                </p>
                <div className="mt-3 flex-1 min-h-[116px] flex items-center justify-center rounded-lg border border-dashed border-indigo-200/80 bg-white px-3 py-4 text-center">
                  <p className="text-xs text-slate-500">
                    Multilingual translation to {selectedLanguage.label} is not
                    connected yet (<code>/api/translation/translate</code> is
                    not implemented). No translation is simulated.
                  </p>
                </div>
              </div>
            </div>

            {/* Honest Top-K Candidates from the latest backend frame */}
            {topK.length > 0 && webcam.status === "active" && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Latest Frame Top Candidates (Genuine Model Probabilities)
                </p>
                <div className="flex flex-wrap gap-2">
                  {topK.map((item) => (
                    <Badge
                      key={item.label}
                      variant={
                        item.confidence >= threshold ? "primary" : "neutral"
                      }
                    >
                      {item.label}: {formatPercent(item.confidence)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Right Controls & Telemetry Column */}
        <div className="xl:col-span-5 flex flex-col gap-6">
          {/* Emergency Alert Status */}
          <Card
            title="Emergency Alert Status"
            subtitle="Monitors for urgent ISL help/emergency signs once a dedicated model is trained"
            icon={ShieldAlert}
            action={
              <Badge variant="neutral" dot>
                Standby
              </Badge>
            }
          >
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-200/70 text-slate-600">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Alert monitoring inactive
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    The loaded model recognizes ISL alphabets (A–Z) only.
                    Emergency word/phrase sign detection is not implemented yet.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium text-slate-600">Recent alerts</span>
                <span>0 events</span>
              </div>
              <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                No emergency alerts recorded in this session.
              </p>
            </div>
          </Card>

          {/* Confidence Display */}
          <Card
            title="Confidence Score"
            subtitle="Genuine model probability returned by the Flask recognition API"
            icon={Activity}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                {liveConfidence !== null ? formatPercent(liveConfidence) : "—"}
              </span>
              <Badge variant={confidenceStateBadge.variant}>
                {confidenceStateBadge.label}
              </Badge>
            </div>

            <div
              className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={confidencePercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Recognition confidence score"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  liveConfidence !== null && liveConfidence >= threshold
                    ? "bg-gradient-to-r from-indigo-500 to-violet-500"
                    : "bg-amber-400"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, confidencePercent))}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
              <span>0%</span>
              <span>Threshold: {Math.round(threshold * 100)}% (backend)</span>
              <span>100%</span>
            </div>

            <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
              Scores come directly from the trained RandomForest classifier via{" "}
              <code>POST /api/recognition/predict</code>. Predictions below{" "}
              {Math.round(threshold * 100)}% are flagged as low confidence.
            </p>
          </Card>

          {/* Language & Speech Controls */}
          <Card
            title="Language & Speech Controls"
            subtitle="Choose target language and read genuine recognized output aloud"
            icon={Volume2}
          >
            <div className="space-y-4">
              <LanguageSelect
                id="recognition-language"
                label="Translation & speech language"
                value={targetLanguage}
                onChange={setTargetLanguage}
              />

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  {autoSpeak ? (
                    <Volume2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-slate-700">
                      Auto-speak results
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Speak each new stabilized letter automatically
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSpeak}
                  onClick={() => setAutoSpeak((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                    autoSpeak ? "bg-indigo-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                      autoSpeak ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="speech-rate" className="font-medium text-slate-600">
                    Speech rate
                  </label>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {speechRate.toFixed(1)}×
                  </span>
                </div>
                <input
                  id="speech-rate"
                  type="range"
                  min="0.6"
                  max="1.6"
                  step="0.1"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="primary" size="sm" icon={Volume2} onClick={handleSpeak}>
                  Speak Output
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Square}
                  onClick={handleStopSpeech}
                >
                  Stop
                </Button>
              </div>

              {speechNotice && (
                <p
                  role="status"
                  className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-800"
                >
                  {speechNotice}
                </p>
              )}

              {!speechSupported && (
                <EmptyState
                  compact
                  title="Browser speech synthesis unavailable"
                  description="Use a modern browser or backend TTS once connected."
                />
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
