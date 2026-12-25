import assert from "node:assert/strict";
import test from "node:test";
import {
  LEARNING_FEEDBACK,
  evaluateLessonAttempt,
  filterPlayableLessons,
} from "../src/utils/learningProgress.js";

test("filterPlayableLessons keeps only words with available video assets", () => {
  const entries = [
    { id: "alphabet-a", category: "alphabet", letter: "A", image_available: true, image_url: "/api/dictionary/media/alphabets/A.png" },
    { id: "number-0", category: "number", letter: "0", image_available: true, image_url: "/api/dictionary/media/numbers/0.png" },
    { id: "word-hello", category: "word", name: "Hello", video_available: true, video_url: "/api/dictionary/media/videos/hello.mp4" },
    { id: "word-no", category: "word", name: "No", video_available: false, video_url: null },
    { id: "word-please", category: "word", name: "Please", video_available: false, video_url: null },
    { id: "word-school", category: "word", name: "School", video_available: false, video_url: null },
  ];

  const alphas = filterPlayableLessons("alphabet", entries);
  assert.equal(alphas.length, 1);
  assert.equal(alphas[0].id, "alphabet-a");

  const nums = filterPlayableLessons("number", entries);
  assert.equal(nums.length, 1);
  assert.equal(nums[0].id, "number-0");

  const words = filterPlayableLessons("word", entries);
  assert.equal(words.length, 1);
  assert.equal(words[0].id, "word-hello");
});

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

test("evaluateLessonAttempt compares numeric lesson targets (0-9) accurately", () => {
  const wrong = evaluateLessonAttempt({
    targetLetter: "8",
    latestResult: { status: "recognized", prediction: "3", confidence: 0.85 },
    smoothed: { isStable: true, label: "3", confidence: 0.85 },
  });
  assert.equal(wrong.type, LEARNING_FEEDBACK.INCORRECT);
  assert.equal(wrong.shouldMarkMastered, false);

  const unstable = evaluateLessonAttempt({
    targetLetter: "8",
    latestResult: { status: "recognized", prediction: "8", confidence: 0.92 },
    smoothed: { isStable: false, label: null, confidence: null },
  });
  assert.equal(unstable.type, LEARNING_FEEDBACK.WAITING);
  assert.equal(unstable.shouldMarkMastered, false);

  const correct = evaluateLessonAttempt({
    targetLetter: "8",
    latestResult: { status: "recognized", prediction: "8", confidence: 0.94 },
    smoothed: { isStable: true, label: "8", confidence: 0.92 },
  });
  assert.equal(correct.type, LEARNING_FEEDBACK.CORRECT);
  assert.equal(correct.shouldMarkMastered, true);
});
