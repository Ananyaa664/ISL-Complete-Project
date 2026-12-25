/**
 * Web Audio API siren controller for the manual Emergency Alert Demo.
 *
 * Guarantees:
 * - Zero audio assets required (synthesizes a two-tone emergency siren).
 * - Single active siren at a time (repeated start() calls never overlap).
 * - Immediate, clean teardown on stop() (oscillator, gain, timer, AudioContext).
 * - Graceful handling when Web Audio is unavailable or blocked by browser policy.
 */

const LOW_FREQ_HZ = 660;
const HIGH_FREQ_HZ = 880;
const SWEEP_INTERVAL_MS = 500;
const DEFAULT_GAIN = 0.18;

function defaultGetAudioContextCtor() {
  if (typeof window === "undefined") return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

export function createEmergencySiren({
  getAudioContextCtor = defaultGetAudioContextCtor,
  gainLevel = DEFAULT_GAIN,
  sweepIntervalMs = SWEEP_INTERVAL_MS,
  onBlocked = null,
} = {}) {
  let audioCtx = null;
  let oscillator = null;
  let gainNode = null;
  let sweepTimer = null;
  let isHighTone = true;
  let active = false;
  let generation = 0;

  const clearSweepTimer = () => {
    if (sweepTimer !== null) {
      clearInterval(sweepTimer);
      sweepTimer = null;
    }
  };

  const stop = () => {
    generation += 1;
    clearSweepTimer();
    active = false;

    const osc = oscillator;
    const gain = gainNode;
    const ctx = audioCtx;
    oscillator = null;
    gainNode = null;
    audioCtx = null;

    if (osc) {
      try {
        osc.stop();
      } catch {
        // Ignore if oscillator was already stopped or never started.
      }
      try {
        osc.disconnect();
      } catch {
        // Ignore disconnect errors during teardown.
      }
    }

    if (gain) {
      try {
        gain.disconnect();
      } catch {
        // Ignore disconnect errors during teardown.
      }
    }

    if (ctx && typeof ctx.close === "function") {
      try {
        const result = ctx.close();
        if (result && typeof result.catch === "function") {
          result.catch(() => {});
        }
      } catch {
        // Ignore close errors during teardown.
      }
    }
  };

  const start = () => {
    if (active) {
      return { status: "already_playing", message: null };
    }

    const AudioCtxCtor = getAudioContextCtor();
    if (!AudioCtxCtor) {
      return {
        status: "unavailable",
        message:
          "Browser audio (Web Audio API) is unavailable in this environment. The visual alert is active without siren sound.",
      };
    }

    const currentGen = ++generation;
    let ctx;
    try {
      ctx = new AudioCtxCtor();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(HIGH_FREQ_HZ, ctx.currentTime);
      gain.gain.setValueAtTime(gainLevel, ctx.currentTime);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      audioCtx = ctx;
      oscillator = osc;
      gainNode = gain;
      isHighTone = true;
      active = true;

      sweepTimer = setInterval(() => {
        if (!active || !audioCtx || !oscillator) return;
        isHighTone = !isHighTone;
        const targetFreq = isHighTone ? HIGH_FREQ_HZ : LOW_FREQ_HZ;
        const now = audioCtx.currentTime;
        try {
          if (typeof oscillator.frequency.linearRampToValueAtTime === "function") {
            oscillator.frequency.cancelScheduledValues?.(now);
            oscillator.frequency.setValueAtTime(oscillator.frequency.value, now);
            oscillator.frequency.linearRampToValueAtTime(targetFreq, now + 0.12);
          } else {
            oscillator.frequency.setValueAtTime(targetFreq, now);
          }
        } catch {
          // Ignore transient scheduling errors if context is closing.
        }
      }, sweepIntervalMs);

      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        const resumeResult = ctx.resume();
        if (resumeResult && typeof resumeResult.then === "function") {
          resumeResult
            .then(() => {
              if (currentGen !== generation) return;
              if (ctx.state === "suspended") {
                stop();
                if (typeof onBlocked === "function") {
                  onBlocked(
                    "Siren audio was blocked by browser autoplay restrictions. Click anywhere on the page or check browser sound permissions."
                  );
                }
              }
            })
            .catch(() => {
              if (currentGen !== generation) return;
              stop();
              if (typeof onBlocked === "function") {
                onBlocked(
                  "Browser blocked siren audio playback. The visual emergency alert remains active."
                );
              }
            });
        }
        return {
          status: "playing",
          message: null,
        };
      }

      return { status: "playing", message: null };
    } catch {
      stop();
      return {
        status: "blocked",
        message:
          "Browser blocked or failed to start siren audio. The visual emergency alert remains active.",
      };
    }
  };

  return {
    start,
    stop,
    isPlaying: () => active,
  };
}
