import { apiRequest } from "./client.js";

/**
 * Fetch honest readiness status for the MediaPipe detector and ISL classifier.
 */
export async function fetchRecognitionStatus(signal) {
  return apiRequest("/recognition/status", {
    method: "GET",
    signal,
  });
}

/**
 * Send a single webcam frame to POST /api/recognition/predict.
 * Accepts either a FormData instance or a JSON payload (e.g. { frame: dataUrl }).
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
 * `frame` file field.
 */
export async function recognizeFrameBlob(blob, signal) {
  const formData = new FormData();
  formData.append("frame", blob, "frame.jpg");
  return recognizeFrame(formData, signal);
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
