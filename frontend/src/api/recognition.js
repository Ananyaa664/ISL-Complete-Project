import { apiRequest } from "./client.js";

/**
 * Prepared client helpers for future Flask ISL recognition endpoints.
 * These endpoints are not implemented on the backend yet.
 */
export async function recognizeFrame(payload, signal) {
  return apiRequest("/recognition/predict", {
    method: "POST",
    body: payload,
    signal,
  });
}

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
