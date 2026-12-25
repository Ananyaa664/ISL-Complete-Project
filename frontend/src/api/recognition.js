import { apiRequest } from "./client.js";

/**
 * Fetch honest readiness status for the MediaPipe detector and ISL classifiers.
 * Optionally filter by mode: "alphabet" | "number" | "word".
 */
export async function fetchRecognitionStatus(modeOrSignal, maybeSignal) {
  let mode = null;
  let signal = undefined;
  if (typeof modeOrSignal === "string") {
    mode = modeOrSignal;
    signal = maybeSignal;
  } else {
    signal = modeOrSignal;
  }
  const qs = mode ? `?mode=${encodeURIComponent(mode)}` : "";
  return apiRequest(`/recognition/status${qs}`, {
    method: "GET",
    signal,
  });
}

/**
 * Send a single webcam frame to POST /api/recognition/predict.
 * Accepts either a FormData instance or a JSON payload (e.g. { frame: dataUrl, mode }).
 */
export async function recognizeFrame(payload, signal) {
  return apiRequest("/recognition/predict", {
    method: "POST",
    body: payload,
    signal,
  });
}

/**
 * Send an encoded image Blob as multipart/form-data matching the Flask route's
 * `frame` file field and optional `mode` ("alphabet" | "number" | "word").
 */
export async function recognizeFrameBlob(blob, modeOrSignal, maybeSignal) {
  let mode = "alphabet";
  let signal = undefined;
  if (typeof modeOrSignal === "string") {
    mode = modeOrSignal;
    signal = maybeSignal;
  } else {
    signal = modeOrSignal;
  }

  const formData = new FormData();
  formData.append("frame", blob, "frame.jpg");
  if (mode) {
    formData.append("mode", mode);
  }
  return recognizeFrame(formData, signal);
}

/**
 * Send a temporal sequence of base64 webcam frames for dynamic ISL word recognition.
 */
export async function recognizeWordSequence(frames, signal) {
  return apiRequest("/recognition/predict-sequence", {
    method: "POST",
    body: { frames },
    signal,
  });
}

/**
 * Prepared client helper for future Flask translation endpoint.
 * Not implemented on the backend yet.
 */
export async function translateRecognizedSign(
  { text, targetLanguage },
  signal
) {
  return apiRequest("/translation/translate", {
    method: "POST",
    body: { text, target_language: targetLanguage },
    signal,
  });
}
