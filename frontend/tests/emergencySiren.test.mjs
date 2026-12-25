import assert from "node:assert/strict";
import { test } from "node:test";
import { createEmergencySiren } from "../src/utils/emergencySiren.js";

function createFakeAudioContextClass({
  state = "running",
  resumeBehavior = "resolve",
  throwOnConstruct = false,
} = {}) {
  const instances = [];

  class FakeAudioContext {
    constructor() {
      if (throwOnConstruct) {
        throw new Error("Audio blocked");
      }
      this.state = state;
      this.currentTime = 0;
      this.destination = { id: "dest" };
      this.closed = false;
      this.oscillators = [];
      this.gains = [];
      instances.push(this);
    }

    createOscillator() {
      const osc = {
        type: "",
        started: false,
        stopped: false,
        disconnected: false,
        frequency: {
          value: 440,
          setValueAtTime(v) {
            this.value = v;
          },
          linearRampToValueAtTime(v) {
            this.value = v;
          },
          cancelScheduledValues() {},
        },
        connect() {},
        disconnect() {
          this.disconnected = true;
        },
        start() {
          this.started = true;
        },
        stop() {
          this.stopped = true;
        },
      };
      this.oscillators.push(osc);
      return osc;
    }

    createGain() {
      const gain = {
        disconnected: false,
        gain: {
          value: 1,
          setValueAtTime(v) {
            this.value = v;
          },
        },
        connect() {},
        disconnect() {
          this.disconnected = true;
        },
      };
      this.gains.push(gain);
      return gain;
    }

    resume() {
      if (resumeBehavior === "reject") {
        return Promise.reject(new Error("Autoplay blocked"));
      }
      if (resumeBehavior === "stay_suspended") {
        return Promise.resolve();
      }
      this.state = "running";
      return Promise.resolve();
    }

    close() {
      this.closed = true;
      this.state = "closed";
      return Promise.resolve();
    }
  }

  return { FakeAudioContext, instances };
}

test("emergencySiren starts once, prevents overlapping sirens, and stops cleanly", () => {
  const { FakeAudioContext, instances } = createFakeAudioContextClass();
  const siren = createEmergencySiren({
    getAudioContextCtor: () => FakeAudioContext,
    sweepIntervalMs: 10000,
  });

  assert.equal(siren.isPlaying(), false);

  const first = siren.start();
  assert.equal(first.status, "playing");
  assert.equal(siren.isPlaying(), true);
  assert.equal(instances.length, 1);
  assert.equal(instances[0].oscillators.length, 1);
  assert.equal(instances[0].oscillators[0].started, true);

  // Repeated trigger must not create another AudioContext or oscillator
  const second = siren.start();
  assert.equal(second.status, "already_playing");
  assert.equal(instances.length, 1);
  assert.equal(instances[0].oscillators.length, 1);

  siren.stop();
  assert.equal(siren.isPlaying(), false);
  assert.equal(instances[0].oscillators[0].stopped, true);
  assert.equal(instances[0].oscillators[0].disconnected, true);
  assert.equal(instances[0].gains[0].disconnected, true);
  assert.equal(instances[0].closed, true);

  // Can be triggered again cleanly after dismissal
  const third = siren.start();
  assert.equal(third.status, "playing");
  assert.equal(instances.length, 2);
  siren.stop();
});

test("emergencySiren handles unavailable Web Audio API gracefully", () => {
  const siren = createEmergencySiren({ getAudioContextCtor: () => null });
  const result = siren.start();
  assert.equal(result.status, "unavailable");
  assert.match(result.message, /unavailable/i);
  assert.equal(siren.isPlaying(), false);
  siren.stop();
});

test("emergencySiren handles constructor errors gracefully", () => {
  const { FakeAudioContext } = createFakeAudioContextClass({
    throwOnConstruct: true,
  });
  const siren = createEmergencySiren({
    getAudioContextCtor: () => FakeAudioContext,
  });
  const result = siren.start();
  assert.equal(result.status, "blocked");
  assert.match(result.message, /blocked/i);
  assert.equal(siren.isPlaying(), false);
});

test("emergencySiren notifies onBlocked and stops when suspended resume is rejected", async () => {
  let blockedMessage = null;
  const { FakeAudioContext, instances } = createFakeAudioContextClass({
    state: "suspended",
    resumeBehavior: "reject",
  });
  const siren = createEmergencySiren({
    getAudioContextCtor: () => FakeAudioContext,
    sweepIntervalMs: 10000,
    onBlocked: (msg) => {
      blockedMessage = msg;
    },
  });

  const result = siren.start();
  assert.equal(result.status, "playing");
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(siren.isPlaying(), false);
  assert.equal(instances[0].closed, true);
  assert.match(blockedMessage || "", /blocked/i);
});
