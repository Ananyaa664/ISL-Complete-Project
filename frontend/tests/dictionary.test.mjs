import assert from "node:assert/strict";
import test from "node:test";

test("fetchDictionaryEntries builds expected query URLs and handles errors", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];

  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options });
      if (url.includes("q=fail")) {
        return {
          ok: false,
          status: 500,
          headers: { get: () => "application/json" },
          json: async () => ({ error: "Database unavailable" }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        json: async () => ({
          entries: [{ id: "alphabet-m", name: "M", letter: "M" }],
          total: 1,
          counts: { all: 26, alphabet: 26, word: 0 },
        }),
      };
    };

    const { fetchDictionaryEntries } = await import("../src/api/dictionary.js");

    const res1 = await fetchDictionaryEntries({
      query: "palm",
      category: "alphabet",
      letter: "M",
    });
    assert.equal(calls[0].url, "/api/dictionary/entries?q=palm&category=alphabet&letter=M");
    assert.equal(calls[0].options.method, "GET");
    assert.equal(res1.total, 1);

    await fetchDictionaryEntries({ category: "all" });
    assert.equal(calls[1].url, "/api/dictionary/entries");

    await assert.rejects(
      () => fetchDictionaryEntries({ query: "fail" }),
      (err) => err.name === "ApiError" && err.status === 500 && err.message === "Database unavailable"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
