/**
 * Stability, allowlist, and cooldown gate for automatic emergency-sign alerts.
 *
 * Guarantees:
 * - Only explicitly configured emergency words (HELP, DOCTOR) can trigger.
 * - OTHER, unknown labels, no_hand_detected, and low_confidence NEVER trigger.
 * - Requires repeated consistent predictions above minConfidence.
 * - Applies a cooldown after triggering OR after dismissal to prevent rapid
 *   repeat alarms while the signer lowers their hands.
 */

export const EMERGENCY_TRIGGER_WORDS = Object.freeze(["HELP", "DOCTOR"]);
const EMERGENCY_WORD_SET = new Set(EMERGENCY_TRIGGER_WORDS);

export function createEmergencyDetector({
  requiredMatches = 2,
  minConfidence = 0.7,
  cooldownMs = 10_000,
} = {}) {
  let candidateLabel = null;
  let consecutiveMatches = 0;
  let confidenceSum = 0;
  let lastTriggerAtMs = -Infinity;
  let lastTriggeredLabel = null;

  const resetStreak = () => {
    candidateLabel = null;
    consecutiveMatches = 0;
    confidenceSum = 0;
  };

  const reset = () => {
    resetStreak();
    lastTriggerAtMs = -Infinity;
    lastTriggeredLabel = null;
  };

  const markDismissed = (nowMs = Date.now()) => {
    resetStreak();
    lastTriggerAtMs = nowMs;
  };

  const push = (response, nowMs = Date.now()) => {
    if (
      !response ||
      response.status !== "recognized" ||
      typeof response.prediction !== "string" ||
      typeof response.confidence !== "number"
    ) {
      resetStreak();
      return {
        shouldTrigger: false,
        label: null,
        confidence: null,
        matches: 0,
        requiredMatches,
        inCooldown: nowMs - lastTriggerAtMs < cooldownMs,
      };
    }

    const normalized = response.prediction.trim().toUpperCase();
    const threshold =
      typeof response.threshold === "number"
        ? Math.max(minConfidence, response.threshold)
        : minConfidence;

    if (!EMERGENCY_WORD_SET.has(normalized) || response.confidence < threshold) {
      resetStreak();
      return {
        shouldTrigger: false,
        label: null,
        confidence: null,
        matches: 0,
        requiredMatches,
        inCooldown: nowMs - lastTriggerAtMs < cooldownMs,
      };
    }

    if (nowMs - lastTriggerAtMs < cooldownMs) {
      resetStreak();
      return {
        shouldTrigger: false,
        label: normalized,
        confidence: response.confidence,
        matches: 0,
        requiredMatches,
        inCooldown: true,
        lastTriggeredLabel,
      };
    }

    if (normalized === candidateLabel) {
      consecutiveMatches += 1;
      confidenceSum += response.confidence;
    } else {
      candidateLabel = normalized;
      consecutiveMatches = 1;
      confidenceSum = response.confidence;
    }

    if (consecutiveMatches >= requiredMatches) {
      const avgConfidence = confidenceSum / consecutiveMatches;
      lastTriggerAtMs = nowMs;
      lastTriggeredLabel = normalized;
      resetStreak();
      return {
        shouldTrigger: true,
        label: normalized,
        confidence: avgConfidence,
        matches: requiredMatches,
        requiredMatches,
        inCooldown: false,
      };
    }

    return {
      shouldTrigger: false,
      label: normalized,
      confidence: response.confidence,
      matches: consecutiveMatches,
      requiredMatches,
      inCooldown: false,
    };
  };

  return { push, markDismissed, reset };
}
