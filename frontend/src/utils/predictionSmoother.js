/**
 * Short-term sliding-window smoother for genuine ISL recognition outputs.
 *
 * Rules:
 * - Only real backend results with status === "recognized" cast a letter vote.
 * - "no_hand_detected" and "low_confidence" frames record null and never
 *   fabricate or carry over an expired prediction.
 * - Confidence reported for the stabilized letter is the arithmetic mean of
 *   the matching frames' genuine backend confidence scores.
 */
export function createPredictionSmoother({
  windowSize = 5,
  minVotes = 3,
} = {}) {
  const history = [];

  const reset = () => {
    history.length = 0;
  };

  const push = (response) => {
    if (
      response &&
      response.status === "recognized" &&
      typeof response.prediction === "string" &&
      typeof response.confidence === "number"
    ) {
      history.push({
        label: response.prediction,
        confidence: response.confidence,
      });
    } else {
      history.push(null);
    }

    if (history.length > windowSize) {
      history.shift();
    }

    const tally = new Map();
    for (const entry of history) {
      if (!entry) continue;
      const existing = tally.get(entry.label) || { count: 0, confSum: 0 };
      existing.count += 1;
      existing.confSum += entry.confidence;
      tally.set(entry.label, existing);
    }

    let bestLabel = null;
    let bestCount = 0;
    let bestConfSum = 0;

    for (const [label, stats] of tally.entries()) {
      if (stats.count > bestCount) {
        bestLabel = label;
        bestCount = stats.count;
        bestConfSum = stats.confSum;
      }
    }

    if (bestLabel !== null && bestCount >= minVotes) {
      return {
        label: bestLabel,
        confidence: bestConfSum / bestCount,
        votes: bestCount,
        windowSize,
        samplesInWindow: history.length,
        isStable: true,
      };
    }

    return {
      label: null,
      confidence: null,
      votes: bestCount,
      windowSize,
      samplesInWindow: history.length,
      isStable: false,
    };
  };

  return { push, reset };
}
