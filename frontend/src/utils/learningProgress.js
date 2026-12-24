/**
 * Pure helper utilities for ISL A-Z Learning practice evaluation.
 * Keeps feedback and mastery rules deterministic and testable.
 */

export const LEARNING_FEEDBACK = {
  IDLE: "idle",
  WAITING: "waiting",
  CORRECT: "correct",
  INCORRECT: "incorrect",
  LOW_CONFIDENCE: "low_confidence",
  NO_HAND: "no_hand",
  ERROR: "error",
};

/**
 * Filter Dictionary API entries into playable Learning lessons for a category.
 * - alphabet: all A-Z entries
 * - number: all 0-9 entries
 * - word: ONLY entries with video_available === true and a valid video_url
 */
export function filterPlayableLessons(category, entries) {
  const list = Array.isArray(entries) ? entries : [];
  if (category === "word") {
    return list.filter(
      (item) =>
        item?.category === "word" &&
        item?.video_available === true &&
        Boolean(item?.video_url)
    );
  }
  return list.filter((item) => item?.category === category);
}

/**
 * Evaluate a single live recognition result + smoothed state against the
 * current target lesson letter.
 *
 * Rules:
 * - Mastery (shouldMarkMastered: true) requires a STABLE, CONFIDENT prediction
 *   matching the target letter (never triggered by manual navigation or
 *   low-confidence frames).
 */
export function evaluateLessonAttempt({
  targetLetter,
  latestResult,
  smoothed,
  inferenceError = null,
}) {
  const normalizedTarget = String(targetLetter || "").trim().toUpperCase();

  if (inferenceError) {
    return {
      type: LEARNING_FEEDBACK.ERROR,
      title: "Recognition error",
      message: inferenceError,
      detectedLetter: null,
      confidence: null,
      shouldMarkMastered: false,
    };
  }

  if (!latestResult) {
    return {
      type: LEARNING_FEEDBACK.WAITING,
      title: "Waiting for camera frame",
      message: `Form the ISL sign for letter '${normalizedTarget}' clearly inside the camera view.`,
      detectedLetter: null,
      confidence: null,
      shouldMarkMastered: false,
    };
  }

  if (latestResult.status === "no_hand_detected") {
    return {
      type: LEARNING_FEEDBACK.NO_HAND,
      title: "No hand detected",
      message:
        "Show one or both hands clearly in frame with even lighting, then hold your sign steady.",
      detectedLetter: null,
      confidence: null,
      shouldMarkMastered: false,
    };
  }

  if (latestResult.status === "low_confidence") {
    const conf =
      typeof latestResult.confidence === "number"
        ? latestResult.confidence
        : null;
    const raw = latestResult.raw_prediction || null;
    return {
      type: LEARNING_FEEDBACK.LOW_CONFIDENCE,
      title: "Low confidence — hold steady",
      message: raw
        ? `Top candidate was '${raw}' (${conf !== null ? `${(conf * 100).toFixed(1)}%` : "—"}), below the backend confidence threshold. Adjust lighting and hand angle.`
        : "Prediction confidence is below the backend threshold. Hold the sign steady and retry.",
      detectedLetter: raw,
      confidence: conf,
      shouldMarkMastered: false,
    };
  }

  // Stabilized confident prediction
  if (smoothed?.isStable && smoothed?.label) {
    const detected = String(smoothed.label).trim().toUpperCase();
    const conf =
      typeof smoothed.confidence === "number" ? smoothed.confidence : null;

    if (detected === normalizedTarget) {
      return {
        type: LEARNING_FEEDBACK.CORRECT,
        title: `Correct sign — Letter ${normalizedTarget}!`,
        message: `Stable match confirmed${conf !== null ? ` at ${(conf * 100).toFixed(1)}% average confidence` : ""}.`,
        detectedLetter: detected,
        confidence: conf,
        shouldMarkMastered: true,
      };
    }

    return {
      type: LEARNING_FEEDBACK.INCORRECT,
      title: `Detected '${detected}' instead of '${normalizedTarget}'`,
      message: `Compare your handshape with the ISLRTC reference image for '${normalizedTarget}' and try again.`,
      detectedLetter: detected,
      confidence: conf,
      shouldMarkMastered: false,
    };
  }

  // Latest frame recognized, waiting for stability window to agree
  if (latestResult.status === "recognized") {
    const latestLabel = String(latestResult.prediction || "").trim().toUpperCase();
    const conf =
      typeof latestResult.confidence === "number"
        ? latestResult.confidence
        : null;
    return {
      type: LEARNING_FEEDBACK.WAITING,
      title: "Stabilizing prediction…",
      message: `Latest frame looks like '${latestLabel}'${conf !== null ? ` (${(conf * 100).toFixed(1)}%)` : ""}. Keep holding '${normalizedTarget}' steady to confirm.`,
      detectedLetter: latestLabel || null,
      confidence: conf,
      shouldMarkMastered: false,
    };
  }

  return {
    type: LEARNING_FEEDBACK.WAITING,
    title: "Listening…",
    message: `Show the ISL sign for letter '${normalizedTarget}'.`,
    detectedLetter: null,
    confidence: null,
    shouldMarkMastered: false,
  };
}
