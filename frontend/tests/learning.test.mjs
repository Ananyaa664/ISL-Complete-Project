import assert from "node:assert/strict";
import test from "node:test";
import {
  LEARNING_FEEDBACK,
  evaluateLessonAttempt,
} from "../src/utils/learningProgress.js";

test("evaluateLessonAttempt handles no_hand, low_confidence, and errors without mastering", () => {
  const noHand = evaluateLessonAttempt({
    targetLetter: "A",
    latestResult: { status: "no_hand_detected", hands_detected: 0 },
    smoothed: { isStable: false, label: null, confidence: null },
  });
  assert.equal(noHand.type, LEARNING_FEEDBACK.NO_HAND);
  assert.equal(noHand.shouldMarkMastered, false);

  const lowConf = evaluateLessonAttempt({
    targetLetter: "A",
    latestResult: {
      status: "low_confidence",
      raw_prediction: "A",
      confidence: 0.52,
    },
    smoothed: { isStable: false, label: null, confidence: null },
  });
  assert.equal(lowConf.type, LEARNING_FEEDBACK.LOW_CONFIDENCE);
  assert.equal(lowConf.shouldMarkMastered, false);

  const err = evaluateLessonAttempt({
    targetLetter: "A",
    latestResult: null,
    smoothed: null,
    inferenceError: "Network timeout",
  });
  assert.equal(err.type, LEARNING_FEEDBACK.ERROR);
  assert.equal(err.shouldMarkMastered, false);
});

test("evaluateLessonAttempt requires stable confident match to mark mastered", () => {
  // Single recognized frame (not yet stable) -> wait, do NOT master
  const unstable = evaluateLessonAttempt({
    targetLetter: "B",
    latestResult: { status: "recognized", prediction: "B", confidence: 0.91 },
    smoothed: { isStable: false, label: null, confidence: null },
  });
  assert.equal(unstable.type, LEARNING_FEEDBACK.WAITING);
  assert.equal(unstable.shouldMarkMastered, false);

  // Stable wrong letter -> incorrect, do NOT master
  const wrong = evaluateLessonAttempt({
    targetLetter: "B",
    latestResult: { status: "recognized", prediction: "C", confidence: 0.88 },
    smoothed: { isStable: true, label: "C", confidence: 0.88 },
  });
  assert.equal(wrong.type, LEARNING_FEEDBACK.INCORRECT);
  assert.equal(wrong.shouldMarkMastered, false);

  // Stable matching letter -> correct AND mark mastered
  const correct = evaluateLessonAttempt({
    targetLetter: "B",
    latestResult: { status: "recognized", prediction: "B", confidence: 0.93 },
    smoothed: { isStable: true, label: "B", confidence: 0.91 },
  });
  assert.equal(correct.type, LEARNING_FEEDBACK.CORRECT);
  assert.equal(correct.shouldMarkMastered, true);
});
