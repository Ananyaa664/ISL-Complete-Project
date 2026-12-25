import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Camera,
  CheckCircle2,
  GraduationCap,
  Hand,
  Hash,
  HelpCircle,
  Info,
  RefreshCw,
  RotateCcw,
  Type,
  XCircle,
} from "lucide-react";
import Card from "../../components/ui/Card.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import ErrorState from "../../components/ui/ErrorState.jsx";
import LoadingState from "../../components/ui/LoadingState.jsx";
import MediaStage from "../../components/ui/MediaStage.jsx";
import WebcamPanel from "../../components/ui/WebcamPanel.jsx";
import { fetchDictionaryEntries } from "../../api/dictionary.js";
import {
  fetchRecognitionStatus,
  recognizeFrameBlob,
} from "../../api/recognition.js";
import { useWebcam } from "../../hooks/useWebcam.js";
import { createPredictionSmoother } from "../../utils/predictionSmoother.js";
import {
  LEARNING_FEEDBACK,
  evaluateLessonAttempt,
  filterPlayableLessons,
} from "../../utils/learningProgress.js";

const CAPTURE_INTERVAL_MS = 450;
const SMOOTH_WINDOW_SIZE = 5;
const SMOOTH_MIN_VOTES = 3;
const AUTO_ADVANCE_DELAY_MS = 1400;

const LEARNING_CATEGORIES = [
  {
    id: "alphabet",
    label: "Alphabets (A–Z)",
    description: "Webcam practice with automatic A–Z sign recognition",
    icon: Type,
    supportsAutoRecognition: true,
    mediaType: "image",
  },
  {
    id: "number",
    label: "Numbers (0–9)",
    description: "Webcam practice with automatic 0–9 sign recognition",
    icon: Hash,
    supportsAutoRecognition: true,
    mediaType: "image",
  },
  {
    id: "word",
    label: "Common Words",
    description: "Reference video practice from verified ISL dictionary clips",
    icon: BookOpenCheck,
    supportsAutoRecognition: false,
    mediaType: "video",
  },
];

export default function LearningPage() {
  const webcam = useWebcam();

  const [activeCategory, setActiveCategory] = useState("alphabet");

  // Shared lessons loaded from Dictionary API, grouped per category
  const [lessonsState, setLessonsState] = useState({
    loading: true,
    error: null,
    byCategory: { alphabet: [], number: [], word: [] },
  });

  // Separate navigation index & completion sets per category
  const [indexByCategory, setIndexByCategory] = useState({
    alphabet: 0,
    number: 0,
    word: 0,
  });
  const [completedByCategory, setCompletedByCategory] = useState({
    alphabet: new Set(),
    number: new Set(),
    word: new Set(),
  });

  // Live practice state (used separately for Alphabets and Numbers)
  const [isPracticing, setIsPracticing] = useState(false);
  const [backendStatus, setBackendStatus] = useState({
    loading: true,
    ready: false,
    threshold: null,
    error: null,
    detail: null,
  });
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

  const smootherRef = useRef(
    createPredictionSmoother({
      windowSize: SMOOTH_WINDOW_SIZE,
      minVotes: SMOOTH_MIN_VOTES,
    })
  );
  const advanceTimerRef = useRef(null);
  const completedInRunRef = useRef(false);
  const prevCategoryRef = useRef(activeCategory);

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  const resetAttemptState = useCallback(() => {
    clearAdvanceTimer();
    completedInRunRef.current = false;
    smootherRef.current.reset();
    setLatestResult(null);
    setInferenceError(null);
    setIsSendingFrame(false);
    setSmoothed({
      label: null,
      confidence: null,
      votes: 0,
      windowSize: SMOOTH_WINDOW_SIZE,
      samplesInWindow: 0,
      isStable: false,
    });
  }, [clearAdvanceTimer]);

  const loadAllLessons = useCallback(async (signal) => {
    setLessonsState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await fetchDictionaryEntries({ category: "all" }, signal);
      const allEntries = Array.isArray(data?.entries) ? data.entries : [];
      setLessonsState({
        loading: false,
        error: null,
        byCategory: {
          alphabet: filterPlayableLessons("alphabet", allEntries),
          number: filterPlayableLessons("number", allEntries),
          word: filterPlayableLessons("word", allEntries),
        },
      });
    } catch (err) {
      if (err.name === "AbortError") return;
      setLessonsState({
        loading: false,
        error: err.message || "Unable to load lessons from Dictionary API.",
        byCategory: { alphabet: [], number: [], word: [] },
      });
    }
  }, []);

  const loadBackendStatus = useCallback(
    async (modeOrSignal, maybeSignal) => {
      const targetMode =
        typeof modeOrSignal === "string"
          ? modeOrSignal
          : activeCategory === "number"
            ? "number"
            : "alphabet";
      const signal =
        typeof modeOrSignal === "string" ? maybeSignal : modeOrSignal;

      setBackendStatus((prev) => ({ ...prev, loading: true, error: null }));
      try {
        const data =
          targetMode === "number"
            ? await fetchRecognitionStatus("number", signal)
            : await fetchRecognitionStatus(signal);
        setBackendStatus({
          loading: false,
          ready: Boolean(data?.ready_for_inference),
          threshold:
            typeof data?.model?.confidence_threshold === "number"
              ? data.model.confidence_threshold
              : null,
          error: null,
          detail: data,
        });
      } catch (err) {
        if (err.name === "AbortError") return;
        setBackendStatus({
          loading: false,
          ready: false,
          threshold: null,
          error: err.message || "Unable to reach /api/recognition/status.",
          detail: null,
        });
      }
    },
    [activeCategory]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAllLessons(controller.signal);
    return () => {
      controller.abort();
      clearAdvanceTimer();
    };
  }, [loadAllLessons, clearAdvanceTimer]);

  // Check recognition readiness for the active auto-recognition category
  useEffect(() => {
    if (activeCategory !== "alphabet" && activeCategory !== "number") {
      return undefined;
    }
    const controller = new AbortController();
    loadBackendStatus(activeCategory, controller.signal);
    return () => controller.abort();
  }, [activeCategory, loadBackendStatus]);

  const currentMeta =
    LEARNING_CATEGORIES.find((c) => c.id === activeCategory) ||
    LEARNING_CATEGORIES[0];
  const currentLessons = lessonsState.byCategory[activeCategory] || [];
  const currentIndex = indexByCategory[activeCategory] || 0;
  const currentLesson = currentLessons[currentIndex] || null;
  const totalLessons = currentLessons.length;
  const completedSet = completedByCategory[activeCategory];
  const completedCount = completedSet.size;
  const progressPercent =
    totalLessons > 0 ? Math.round(((currentIndex + 1) / totalLessons) * 100) : 0;
  const isCurrentCompleted = currentLesson
    ? completedSet.has(currentLesson.id)
    : false;

  // Stop webcam & practice whenever switching categories
  useEffect(() => {
    const categoryChanged = prevCategoryRef.current !== activeCategory;
    prevCategoryRef.current = activeCategory;
    if (categoryChanged) {
      resetAttemptState();
      setIsPracticing(false);
      if (webcam.status !== "idle") {
        webcam.stop();
      }
      return;
    }
    if (!currentMeta.supportsAutoRecognition) {
      resetAttemptState();
      setIsPracticing(false);
      if (webcam.status !== "idle") {
        webcam.stop();
      }
    }
  }, [activeCategory, currentMeta.supportsAutoRecognition, resetAttemptState, webcam.status, webcam.stop]);

  // Reset attempt state when moving between lessons inside the active category
  useEffect(() => {
    resetAttemptState();
  }, [currentIndex, resetAttemptState]);

  // Stop practice cleanly if webcam stops or errors out
  useEffect(() => {
    if (webcam.status === "idle" || webcam.status === "error") {
      setIsPracticing(false);
      resetAttemptState();
    }
  }, [webcam.status, resetAttemptState]);

  // Sequential live frame inference for Alphabets (default API) and Numbers (mode="number")
  useEffect(() => {
    if (
      !currentMeta.supportsAutoRecognition ||
      !isPracticing ||
      webcam.status !== "active" ||
      !backendStatus.ready ||
      !currentLesson
    ) {
      return undefined;
    }

    let cancelled = false;
    let timerId = null;
    let activeController = null;

    const tick = async () => {
      if (cancelled || completedInRunRef.current) return;

      const blob = await webcam.captureFrameBlob({
        maxWidth: 640,
        quality: 0.82,
      });
      if (cancelled || completedInRunRef.current) return;

      if (!blob) {
        timerId = window.setTimeout(tick, 250);
        return;
      }

      activeController = new AbortController();
      setIsSendingFrame(true);

      try {
        const result =
          activeCategory === "number"
            ? await recognizeFrameBlob(blob, "number", activeController.signal)
            : await recognizeFrameBlob(blob, activeController.signal);
        if (cancelled || completedInRunRef.current) return;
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
          if (!completedInRunRef.current) {
            timerId = window.setTimeout(tick, CAPTURE_INTERVAL_MS);
          }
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
    activeCategory,
    currentMeta.supportsAutoRecognition,
    isPracticing,
    webcam.status,
    webcam.captureFrameBlob,
    backendStatus.ready,
    currentLesson,
  ]);

  const feedback = useMemo(() => {
    if (!currentMeta.supportsAutoRecognition) return null;
    const isNumber = activeCategory === "number";
    const noun = isNumber ? "number" : "letter";
    const Noun = isNumber ? "Number" : "Letter";

    if (!currentLesson || !isPracticing) {
      return {
        type: LEARNING_FEEDBACK.IDLE,
        title: "Ready to practice",
        message: currentLesson
          ? `Click Start Practice to enable your webcam and sign ${noun} '${currentLesson.letter}'.`
          : isNumber
            ? "Loading 0–9 lesson catalog."
            : "Loading A–Z lesson catalog.",
        detectedLetter: null,
        confidence: null,
        shouldMarkMastered: false,
      };
    }

    const raw = evaluateLessonAttempt({
      targetLetter: currentLesson.letter,
      latestResult,
      smoothed,
      inferenceError,
    });

    if (!isNumber) {
      return raw;
    }

    if (raw.type === LEARNING_FEEDBACK.CORRECT) {
      return {
        ...raw,
        title: `Correct sign — ${Noun} ${currentLesson.letter}!`,
      };
    }
    if (raw.type === LEARNING_FEEDBACK.INCORRECT) {
      return {
        ...raw,
        title: `Detected '${raw.detectedLetter}' instead of '${currentLesson.letter}' — try again`,
      };
    }
    if (raw.type === LEARNING_FEEDBACK.WAITING) {
      return {
        ...raw,
        message: raw.message.replaceAll("letter '", "number '"),
      };
    }
    return raw;
  }, [
    activeCategory,
    currentMeta.supportsAutoRecognition,
    currentLesson,
    isPracticing,
    latestResult,
    smoothed,
    inferenceError,
  ]);

  // Mark lesson mastered ONLY on a stable, confident correct prediction
  useEffect(() => {
    if (
      !currentMeta.supportsAutoRecognition ||
      !currentLesson ||
      !isPracticing ||
      !feedback?.shouldMarkMastered ||
      completedInRunRef.current
    ) {
      return;
    }

    const categoryKey = activeCategory;
    completedInRunRef.current = true;
    setCompletedByCategory((prev) => {
      const nextSet = new Set(prev[categoryKey]);
      nextSet.add(currentLesson.id);
      return { ...prev, [categoryKey]: nextSet };
    });

    if (currentIndex < totalLessons - 1) {
      advanceTimerRef.current = window.setTimeout(() => {
        setIndexByCategory((prev) => ({
          ...prev,
          [categoryKey]:
            prev[categoryKey] < totalLessons - 1
              ? prev[categoryKey] + 1
              : prev[categoryKey],
        }));
      }, AUTO_ADVANCE_DELAY_MS);
    } else if (categoryKey === "number") {
      // Stop the webcam cleanly once the final number lesson completes
      advanceTimerRef.current = window.setTimeout(() => {
        setIsPracticing(false);
        webcam.stop();
      }, AUTO_ADVANCE_DELAY_MS);
    }
  }, [
    activeCategory,
    currentMeta.supportsAutoRecognition,
    currentLesson,
    isPracticing,
    feedback?.shouldMarkMastered,
    currentIndex,
    totalLessons,
    webcam.stop,
  ]);

  const handleStartPractice = async () => {
    resetAttemptState();
    setIsPracticing(true);
    if (webcam.status !== "active") {
      await webcam.start();
    }
  };

  const handleStopCamera = () => {
    setIsPracticing(false);
    resetAttemptState();
    webcam.stop();
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setIndexByCategory((prev) => ({
        ...prev,
        [activeCategory]: Math.max(0, prev[activeCategory] - 1),
      }));
    }
  };

  const handleNext = () => {
    if (currentIndex < totalLessons - 1) {
      setIndexByCategory((prev) => ({
        ...prev,
        [activeCategory]: Math.min(totalLessons - 1, prev[activeCategory] + 1),
      }));
    }
  };

  const handleRetry = () => {
    resetAttemptState();
  };

  const handleRestart = () => {
    clearAdvanceTimer();
    setCompletedByCategory((prev) => ({
      ...prev,
      [activeCategory]: new Set(),
    }));
    setIndexByCategory((prev) => ({
      ...prev,
      [activeCategory]: 0,
    }));
    resetAttemptState();
  };

  const handleTogglePractised = () => {
    if (!currentLesson) return;
    setCompletedByCategory((prev) => {
      const nextSet = new Set(prev[activeCategory]);
      if (nextSet.has(currentLesson.id)) {
        nextSet.delete(currentLesson.id);
      } else {
        nextSet.add(currentLesson.id);
      }
      return { ...prev, [activeCategory]: nextSet };
    });
  };

  const threshold = backendStatus.threshold ?? 0.7;
  const handsDetected =
    typeof latestResult?.hands_detected === "number"
      ? latestResult.hands_detected
      : null;

  const activeMediaSrc = currentLesson
    ? currentMeta.mediaType === "video"
      ? currentLesson.video_url
      : currentLesson.image_url
    : null;

  return (
    <div className="space-y-6">
      {/* Category Selector Tabs */}
      <Card noPadding>
        <div
          role="tablist"
          aria-label="ISL learning categories"
          className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0"
        >
          {LEARNING_CATEGORIES.map(({ id, label, description, icon: Icon }) => {
            const isSelected = activeCategory === id;
            const catTotal = (lessonsState.byCategory[id] || []).length;
            const catDone = (completedByCategory[id] || new Set()).size;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => setActiveCategory(id)}
                className={`flex items-start gap-3.5 px-5 py-4 text-left transition-all cursor-pointer ${
                  isSelected
                    ? "bg-gradient-to-br from-indigo-50/90 to-violet-50/60 text-indigo-900"
                    : "bg-white text-slate-600 hover:bg-slate-50/80"
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    isSelected
                      ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{label}</span>
                    <Badge variant={catDone > 0 ? "success" : isSelected ? "primary" : "neutral"}>
                      {catDone}/{catTotal}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Progress & Navigation Bar */}
      <Card
        title={currentMeta.label}
        subtitle={
          currentMeta.supportsAutoRecognition
            ? activeCategory === "number"
              ? "Live webcam verification via the ISL number recognition API"
              : "Live webcam verification via the ISL alphabet recognition API"
            : "Self-paced video practice with manual completion — automatic word recognition is not available yet"
        }
        icon={currentMeta.icon}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">
              {totalLessons > 0 ? `${currentIndex + 1}/${totalLessons}` : "0/0"}
            </Badge>
            <Badge variant={completedCount > 0 ? "success" : "neutral"}>
              {completedCount}{" "}
              {currentMeta.supportsAutoRecognition ? "mastered" : "practised"}
            </Badge>
          </div>
        }
      >
        <div className="space-y-4">
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${currentMeta.label} lesson progress`}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={ArrowLeft}
                disabled={currentIndex <= 0}
                onClick={handlePrev}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={ArrowRight}
                disabled={totalLessons === 0 || currentIndex >= totalLessons - 1}
                onClick={handleNext}
              >
                Next
              </Button>
              {currentMeta.supportsAutoRecognition && (
                <Button
                  variant="subtle"
                  size="sm"
                  icon={RefreshCw}
                  disabled={!currentLesson}
                  onClick={handleRetry}
                >
                  Retry
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                icon={RotateCcw}
                disabled={totalLessons === 0}
                onClick={handleRestart}
              >
                Restart
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentMeta.supportsAutoRecognition ? (
                webcam.status === "active" && isPracticing ? (
                  <Button variant="danger" size="sm" onClick={handleStopCamera}>
                    Stop Camera
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Camera}
                    disabled={!currentLesson}
                    onClick={handleStartPractice}
                  >
                    Start Practice
                  </Button>
                )
              ) : (
                <Button
                  variant={isCurrentCompleted ? "secondary" : "primary"}
                  size="sm"
                  icon={CheckCircle2}
                  disabled={!currentLesson}
                  onClick={handleTogglePractised}
                >
                  {isCurrentCompleted ? "Practised ✓" : "Mark as practised"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Reference Lesson Column */}
        <div className="xl:col-span-6 flex flex-col gap-6">
          <Card
            title={
              currentLesson
                ? `${currentLesson.title} — Reference ${
                    currentMeta.mediaType === "video" ? "Video" : "Sign"
                  }`
                : "Lesson Content"
            }
            subtitle={
              currentLesson
                ? `${currentLesson.handedness} · ${
                    currentMeta.id === "word"
                      ? "CC BY-SA 4.0 ISL corpus"
                      : "Official ISLRTC chart"
                  }`
                : "Loading lessons from the shared Dictionary catalog"
            }
            icon={GraduationCap}
            action={
              currentLesson ? (
                <Badge variant={isCurrentCompleted ? "success" : "neutral"}>
                  {isCurrentCompleted
                    ? currentMeta.supportsAutoRecognition
                      ? "Mastered"
                      : "Practised"
                    : "Not completed yet"}
                </Badge>
              ) : null
            }
          >
            {lessonsState.loading ? (
              <LoadingState
                label="Loading lessons..."
                detail="Fetching verified signs from /api/dictionary/entries."
              />
            ) : lessonsState.error ? (
              <ErrorState
                title="Unable to load lessons"
                message={lessonsState.error}
                onRetry={() => loadAllLessons()}
                retryLabel="Retry"
                compact
              />
            ) : !currentLesson ? (
              <EmptyState
                icon={GraduationCap}
                title={`No playable ${currentMeta.label.toLowerCase()} lessons available`}
                description="Only verified signs with available reference assets are shown here."
              />
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/40 px-4 py-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                      Current Sign
                    </p>
                    <p className="text-3xl font-bold tracking-tight text-slate-900">
                      {currentLesson.name}
                    </p>
                  </div>
                  <Badge variant="violet" className="capitalize">
                    <Hand className="h-3 w-3" aria-hidden="true" />
                    {currentLesson.handedness}
                  </Badge>
                </div>

                <MediaStage
                  type={currentMeta.mediaType}
                  src={activeMediaSrc}
                  alt={`ISL reference for ${currentLesson.title}`}
                  emptyTitle={`Reference ${currentMeta.mediaType} unavailable for ${currentLesson.title}`}
                  emptyDescription="No verified asset was found for this lesson."
                  aspectClass="aspect-video"
                />

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Meaning &amp; Guidance
                  </p>
                  <p className="mt-1.5 text-xs font-medium text-slate-800">
                    {currentLesson.meaning}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {currentLesson.description}
                  </p>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Auto Webcam Practice (Alphabets) OR Reference Practice (Numbers / Words) */}
        <div className="xl:col-span-6 flex flex-col gap-6">
          {currentMeta.supportsAutoRecognition ? (
            <>
              <Card
                title="Webcam Practice Area"
                subtitle={
                  activeCategory === "number"
                    ? "Sign the target number to advance automatically once confidently recognized"
                    : "Sign the target letter to advance automatically once confidently recognized"
                }
                icon={Camera}
                action={
                  <Badge
                    variant={
                      backendStatus.ready
                        ? isPracticing && webcam.status === "active"
                          ? "primary"
                          : "neutral"
                        : "warning"
                    }
                    dot
                  >
                    {backendStatus.loading
                      ? "Checking API"
                      : !backendStatus.ready
                        ? "Backend not ready"
                        : isPracticing && webcam.status === "active"
                          ? isSendingFrame
                            ? "Analyzing..."
                            : "Practicing"
                          : "Idle"}
                  </Badge>
                }
              >
                {backendStatus.error && (
                  <div className="mb-4">
                    <ErrorState
                      title="Recognition backend unreachable"
                      message={backendStatus.error}
                      onRetry={() => loadBackendStatus()}
                      retryLabel="Retry status"
                      compact
                    />
                  </div>
                )}

                {!backendStatus.loading &&
                  !backendStatus.error &&
                  !backendStatus.ready && (
                    <div className="mb-4">
                      <ErrorState
                        title="Recognition model not ready"
                        message={
                          backendStatus.detail?.model?.message ||
                          backendStatus.detail?.detector?.message ||
                          `Ensure hand_landmarker.task and ${
                            activeCategory === "number"
                              ? "isl_number_model.joblib"
                              : "isl_alphabet_model.joblib"
                          } exist in backend/data/models/.`
                        }
                        onRetry={() => loadBackendStatus()}
                        retryLabel="Recheck"
                        compact
                      />
                    </div>
                  )}

                <WebcamPanel
                  webcam={webcam}
                  title="ISL practice webcam feed"
                  idleTitle="Practice camera is off"
                  idleDescription={
                    activeCategory === "number"
                      ? "Click Start Practice to open your webcam and practice the current ISL number."
                      : "Click Start Practice to open your webcam and practice the current ISL letter."
                  }
                  activeStatusLabel={
                    isPracticing && backendStatus.ready
                      ? `Target: ${currentLesson?.letter || "—"}`
                      : "Practice idle"
                  }
                  activeStatusVariant={
                    isPracticing && backendStatus.ready ? "primary" : "neutral"
                  }
                  extraBadges={
                    webcam.status === "active" && handsDetected !== null ? (
                      <Badge variant={handsDetected === 0 ? "warning" : "primary"}>
                        <Hand className="h-3 w-3" aria-hidden="true" />
                        {handsDetected} {handsDetected === 1 ? "hand" : "hands"}
                      </Badge>
                    ) : null
                  }
                  bottomNotice={
                    isPracticing && backendStatus.ready
                      ? `Unmirrored frame sent to Flask. Requires ${SMOOTH_MIN_VOTES}/${SMOOTH_WINDOW_SIZE} agreeing frames above ${Math.round(
                          threshold * 100
                        )}%.`
                      : "Click Start Practice to begin live feedback."
                  }
                  footerNote="Frames are sent only to your local Flask server (POST /api/recognition/predict)."
                />
              </Card>

              <Card
                title="Practice Feedback"
                subtitle={
                  activeCategory === "number"
                    ? "Live evaluation against the current target number"
                    : "Live evaluation against the current target letter"
                }
                icon={HelpCircle}
                action={
                  <Badge
                    variant={
                      feedback?.type === LEARNING_FEEDBACK.CORRECT
                        ? "success"
                        : feedback?.type === LEARNING_FEEDBACK.INCORRECT ||
                            feedback?.type === LEARNING_FEEDBACK.ERROR
                          ? "danger"
                          : feedback?.type === LEARNING_FEEDBACK.LOW_CONFIDENCE ||
                              feedback?.type === LEARNING_FEEDBACK.NO_HAND
                            ? "warning"
                            : "neutral"
                    }
                  >
                    {feedback?.type === LEARNING_FEEDBACK.CORRECT
                      ? "Correct"
                      : feedback?.type === LEARNING_FEEDBACK.INCORRECT
                        ? "Incorrect"
                        : feedback?.type === LEARNING_FEEDBACK.LOW_CONFIDENCE
                          ? "Low confidence"
                          : feedback?.type === LEARNING_FEEDBACK.NO_HAND
                            ? "No hand"
                            : feedback?.type === LEARNING_FEEDBACK.ERROR
                              ? "Error"
                              : "Idle"}
                  </Badge>
                }
              >
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-xl border p-4 ${
                    feedback?.type === LEARNING_FEEDBACK.CORRECT
                      ? "border-emerald-200 bg-emerald-50/70"
                      : feedback?.type === LEARNING_FEEDBACK.INCORRECT ||
                          feedback?.type === LEARNING_FEEDBACK.ERROR
                        ? "border-rose-200 bg-rose-50/70"
                        : feedback?.type === LEARNING_FEEDBACK.LOW_CONFIDENCE ||
                            feedback?.type === LEARNING_FEEDBACK.NO_HAND
                          ? "border-amber-200 bg-amber-50/70"
                          : "border-slate-200/80 bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {feedback?.type === LEARNING_FEEDBACK.CORRECT ? (
                      <CheckCircle2
                        className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                    ) : feedback?.type === LEARNING_FEEDBACK.INCORRECT ||
                      feedback?.type === LEARNING_FEEDBACK.ERROR ? (
                      <XCircle
                        className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
                        aria-hidden="true"
                      />
                    ) : feedback?.type === LEARNING_FEEDBACK.LOW_CONFIDENCE ||
                      feedback?.type === LEARNING_FEEDBACK.NO_HAND ? (
                      <AlertTriangle
                        className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <HelpCircle
                        className="mt-0.5 h-5 w-5 shrink-0 text-slate-500"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {feedback?.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {feedback?.message}
                      </p>
                    </div>
                  </div>
                </div>
              </Card>
            </>
          ) : (
            <Card
              title="Reference-Based Practice"
              subtitle={`Self-paced practice for ${currentMeta.label}`}
              icon={Info}
              action={<Badge variant="warning">Manual check</Badge>}
            >
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4">
                  <div className="flex items-start gap-3">
                    <Info
                      className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-semibold text-amber-900">
                        {activeCategory === "number"
                          ? "Manual reference practice in Learning"
                          : "Automatic word recognition not available yet"}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-800/90">
                        {activeCategory === "number"
                          ? "Live number recognition (0–9) is supported on the Recognition page, while Learning’s Numbers tab uses self-paced reference practice with manual completion. Frames are not sent to the alphabet model here so feedback stays accurate."
                          : "No trained common-word recognition model is loaded yet. Learning’s Common Words tab uses self-paced video reference practice with manual completion, and frames are not sent to the alphabet model."}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3">
                  <p className="text-xs leading-relaxed text-slate-700">
                    Study the reference{" "}
                    {currentMeta.mediaType === "video" ? "video" : "image"} on
                    the left, practice the sign yourself, and mark it as
                    practised when you feel comfortable.
                  </p>

                  <Button
                    variant={isCurrentCompleted ? "secondary" : "primary"}
                    icon={CheckCircle2}
                    disabled={!currentLesson}
                    onClick={handleTogglePractised}
                    className="w-full"
                  >
                    {isCurrentCompleted
                      ? "Marked as practised (click to undo)"
                      : "Mark as practised"}
                  </Button>
                </div>

                {currentLesson?.source && (
                  <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Source
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {currentLesson.source}
                    </p>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
