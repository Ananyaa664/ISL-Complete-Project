import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  fetchRecognitionStatus,
  recognizeFrameBlob,
  recognizeWordSequence,
} from "../src/api/recognition.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("fetchRecognitionStatus omits query param by default and includes mode when passed", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({ ready_for_inference: false }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  await fetchRecognitionStatus();
  await fetchRecognitionStatus("number");

  assert.equal(calls[0].url, "/api/recognition/status");
  assert.equal(calls[1].url, "/api/recognition/status?mode=number");
});

test("recognizeFrameBlob sends frame blob and mode in FormData", async () => {
  let captured = null;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ status: "no_hand_detected" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const blob = new Blob(["fake-jpg"], { type: "image/jpeg" });
  await recognizeFrameBlob(blob, "number");

  assert.equal(captured.url, "/api/recognition/predict");
  assert.equal(captured.options.method, "POST");
  assert.ok(captured.options.body instanceof FormData);
  assert.equal(captured.options.body.get("mode"), "number");
  assert.ok(captured.options.body.get("frame") instanceof Blob);
});

test("recognizeWordSequence posts JSON frames array", async () => {
  let captured = null;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(
      JSON.stringify({ status: "model_not_loaded", mode: "word" }),
      {
        status: 503,
        headers: { "Content-Type": "application/json" },
      }
    );
  };

  await assert.rejects(() => recognizeWordSequence(["frame1", "frame2"]));
  assert.equal(captured.url, "/api/recognition/predict-sequence");
  assert.equal(captured.options.method, "POST");
  assert.deepEqual(JSON.parse(captured.options.body), {
    frames: ["frame1", "frame2"],
  });
});
