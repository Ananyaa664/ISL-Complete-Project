import assert from "node:assert/strict";
import { test } from "node:test";
import { createEmergencyDetector } from "../src/utils/emergencyDetector.js";

test("emergencyDetector ignores OTHER, low_confidence, and no_hand_detected", () => {
  const detector = createEmergencyDetector({ requiredMatches: 2, minConfidence: 0.7 });

  assert.equal(
    detector.push({ status: "recognized", prediction: "OTHER", confidence: 0.99 }, 1000).shouldTrigger,
    false
  );
  assert.equal(
    detector.push({ status: "low_confidence", prediction: null, raw_prediction: "HELP", confidence: 0.6 }, 2000).shouldTrigger,
    false
  );
  assert.equal(
    detector.push({ status: "no_hand_detected", prediction: null, confidence: null }, 3000).shouldTrigger,
    false
  );
});

test("emergencyDetector requires repeated consistent HELP/DOCTOR predictions", () => {
  const detector = createEmergencyDetector({
    requiredMatches: 2,
    minConfidence: 0.7,
    cooldownMs: 10_000,
  });

  // First HELP should not trigger yet
  const first = detector.push({ status: "recognized", prediction: "HELP", confidence: 0.8 }, 1000);
  assert.equal(first.shouldTrigger, false);
  assert.equal(first.matches, 1);

  // Switching to DOCTOR resets streak
  const switched = detector.push({ status: "recognized", prediction: "DOCTOR", confidence: 0.9 }, 2000);
  assert.equal(switched.shouldTrigger, false);
  assert.equal(switched.matches, 1);

  // Second consecutive DOCTOR triggers with averaged confidence
  const trigger = detector.push({ status: "recognized", prediction: "DOCTOR", confidence: 0.8 }, 3000);
  assert.equal(trigger.shouldTrigger, true);
  assert.equal(trigger.label, "DOCTOR");
  assert.ok(Math.abs(trigger.confidence - 0.85) < 1e-6);

  // Cooldown blocks repeated triggers
  const blocked1 = detector.push({ status: "recognized", prediction: "DOCTOR", confidence: 0.95 }, 5000);
  const blocked2 = detector.push({ status: "recognized", prediction: "DOCTOR", confidence: 0.95 }, 6000);
  assert.equal(blocked1.shouldTrigger, false);
  assert.equal(blocked2.shouldTrigger, false);
  assert.equal(blocked2.inCooldown, true);

  // After cooldown expires, two consecutive HELP predictions trigger again
  assert.equal(
    detector.push({ status: "recognized", prediction: "HELP", confidence: 0.88 }, 14_000).shouldTrigger,
    false
  );
  const afterCooldown = detector.push(
    { status: "recognized", prediction: "HELP", confidence: 0.92 },
    15_000
  );
  assert.equal(afterCooldown.shouldTrigger, true);
  assert.equal(afterCooldown.label, "HELP");
});

test("emergencyDetector enforces cooldown after dismissal", () => {
  const detector = createEmergencyDetector({
    requiredMatches: 2,
    minConfidence: 0.7,
    cooldownMs: 8_000,
  });

  detector.markDismissed(10_000);
  assert.equal(
    detector.push({ status: "recognized", prediction: "HELP", confidence: 0.99 }, 12_000).inCooldown,
    true
  );
  assert.equal(
    detector.push({ status: "recognized", prediction: "HELP", confidence: 0.99 }, 13_000).shouldTrigger,
    false
  );

  // Allowed again after cooldown
  detector.push({ status: "recognized", prediction: "HELP", confidence: 0.9 }, 19_000);
  assert.equal(
    detector.push({ status: "recognized", prediction: "HELP", confidence: 0.9 }, 20_000).shouldTrigger,
    true
  );
});

test("emergencyDetector resets streak when interrupted by OTHER", () => {
  const detector = createEmergencyDetector({ requiredMatches: 2, minConfidence: 0.7 });

  detector.push({ status: "recognized", prediction: "HELP", confidence: 0.95 }, 1000);
  detector.push({ status: "recognized", prediction: "OTHER", confidence: 0.95 }, 2000);
  const next = detector.push({ status: "recognized", prediction: "HELP", confidence: 0.95 }, 3000);
  assert.equal(next.shouldTrigger, false);
  assert.equal(next.matches, 1);
});
