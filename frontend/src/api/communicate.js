import { apiRequest } from "./client.js";

/**
 * Prepared client helpers for future Flask text-to-ISL and speech endpoints.
 * These endpoints are not implemented on the backend yet.
 */
export async function convertTextToIsl({ text, language }, signal) {
  return apiRequest("/text-to-isl/convert", {
    method: "POST",
    body: { text, language },
    signal,
  });
}
