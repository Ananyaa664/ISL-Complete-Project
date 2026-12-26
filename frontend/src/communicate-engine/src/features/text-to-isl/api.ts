import { ISL_VOCABULARY } from '../../data/islVocabulary.ts';
import { processTextToIsl } from './pipeline.ts';
import {
  fetchStaticManifest,
  hydrateVocabularyFromManifest,
} from './manifestResolver.ts';
import type { ManifestSummary } from './manifestResolver.ts';
import type {
  ExampleSentence,
  SignCategory,
  SignRecord,
  SupportedLanguage,
  TranslationResult,
} from './types.ts';

export type { ManifestSummary } from './manifestResolver.ts';

export interface BackendHealth {
  online: boolean;
  service?: string;
  vocabularyCount?: number;
}

const REQUEST_TIMEOUT_MS = 4500;

function getApiBase(): string {
  const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim() ?? '';
  return configuredBase.replace(/\/+$/, '');
}

function apiUrl(routePath: string): string {
  return `${getApiBase()}${routePath}`;
}

function isJsonResponse(res: Response): boolean {
  return (res.headers.get('content-type') ?? '')
    .toLowerCase()
    .includes('application/json');
}

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function getHydratedLocalVocabulary(): Promise<SignRecord[]> {
  const manifest = await fetchStaticManifest();

  if (!manifest) {
    return ISL_VOCABULARY;
  }

  return hydrateVocabularyFromManifest(
    ISL_VOCABULARY,
    manifest.entries,
  );
}

async function getApiErrorMessage(res: Response): Promise<string> {
  if (!isJsonResponse(res)) {
    return `The server rejected the request (${res.status}).`;
  }

  try {
    const data: unknown = await res.json();

    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      const detail = record.detail ?? record.message ?? record.error;

      if (typeof detail === 'string') return detail;

      if (Array.isArray(detail)) {
        return detail
          .map((item) => {
            if (item && typeof item === 'object' && 'msg' in item) {
              return String((item as { msg: unknown }).msg);
            }
            return String(item);
          })
          .join(', ');
      }
    }
  } catch {
    // Use the standard message below.
  }

  return `The server rejected the request (${res.status}).`;
}

export async function checkBackendHealth(): Promise<BackendHealth> {
  try {
    const res = await fetchWithTimeout(apiUrl('/api/isl/health'));

    if (!res.ok || !isJsonResponse(res)) {
      return { online: false };
    }

    const data = (await res.json()) as {
      service?: string;
      vocabularyCount?: number;
    };

    return {
      online: true,
      service: data.service,
      vocabularyCount: data.vocabularyCount,
    };
  } catch {
    return { online: false };
  }
}

export async function translateTextViaApi(
  text: string,
  language: SupportedLanguage,
): Promise<{
  result: TranslationResult;
  backendUnavailable: boolean;
  validationError?: string;
}> {
  try {
    const res = await fetchWithTimeout(apiUrl('/api/isl/process'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language }),
    });

    if (!res.ok) {
      if (res.status >= 400 && res.status < 500) {
        const validationError = await getApiErrorMessage(res);
        const vocabulary = await getHydratedLocalVocabulary();

        return {
          result: processTextToIsl(text, language, vocabulary, 'local'),
          backendUnavailable: false,
          validationError,
        };
      }

      throw new Error(`API returned ${res.status}`);
    }

    if (!isJsonResponse(res)) {
      throw new Error('The API returned a non-JSON response.');
    }

    const data = (await res.json()) as TranslationResult;

    return {
      result: { ...data, sourceEngine: 'backend' },
      backendUnavailable: false,
    };
  } catch {
    const vocabulary = await getHydratedLocalVocabulary();

    return {
      result: processTextToIsl(text, language, vocabulary, 'local'),
      backendUnavailable: true,
    };
  }
}

export async function fetchVocabulary(params?: {
  q?: string;
  category?: SignCategory | 'all';
}): Promise<SignRecord[] | null> {
  try {
    const search = new URLSearchParams();

    if (params?.q) search.set('q', params.q);
    if (params?.category && params.category !== 'all') {
      search.set('category', params.category);
    }

    const qs = search.toString();
    const res = await fetchWithTimeout(
      apiUrl(`/api/isl/vocabulary${qs ? `?${qs}` : ''}`),
    );

    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as { items?: SignRecord[] };

      if (Array.isArray(data.items)) {
        return data.items;
      }
    }
  } catch {
    // Fall back to the installed local vocabulary.
  }

  const vocabulary = await getHydratedLocalVocabulary();
  const query = params?.q?.trim().toLowerCase();

  return vocabulary.filter((item) => {
    const matchesCategory =
      !params?.category ||
      params.category === 'all' ||
      item.category === params.category;

    const matchesQuery =
      !query ||
      item.id.toLowerCase().includes(query) ||
      item.gloss.toLowerCase().includes(query) ||
      item.canonicalWord.toLowerCase().includes(query) ||
      Object.values(item.phrases)
        .flat()
        .some((phrase) => phrase.toLowerCase().includes(query));

    return matchesCategory && matchesQuery;
  });
}

export async function fetchExamples(
  lang?: SupportedLanguage,
): Promise<ExampleSentence[] | null> {
  try {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    const res = await fetchWithTimeout(
      apiUrl(`/api/isl/examples${qs}`),
    );

    if (!res.ok || !isJsonResponse(res)) return null;

    const data = (await res.json()) as { items?: ExampleSentence[] };
    return Array.isArray(data.items) ? data.items : null;
  } catch {
    return null;
  }
}

export async function fetchSignManifest(): Promise<ManifestSummary | null> {
  try {
    const res = await fetchWithTimeout(apiUrl('/api/isl/manifest'));

    if (res.ok && isJsonResponse(res)) {
      return (await res.json()) as ManifestSummary;
    }
  } catch {
    // Use the static manifest below.
  }

  return fetchStaticManifest();
}

export async function normalizeSpeechTranscript(
  transcript: string,
  language: SupportedLanguage,
): Promise<string> {
  try {
    const res = await fetchWithTimeout(
      apiUrl('/api/isl/speech/normalize'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, language }),
      },
    );

    if (!res.ok || !isJsonResponse(res)) {
      return transcript.trim();
    }

    const data = (await res.json()) as {
      normalizedTranscript?: string;
    };

    return data.normalizedTranscript ?? transcript.trim();
  } catch {
    return transcript.trim();
  }
}
