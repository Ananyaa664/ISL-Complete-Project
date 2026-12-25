import { processTextToIsl } from './pipeline';
import type {
  ExampleSentence,
  ResearchSource,
  SignCategory,
  SignManifestEntry,
  SignRecord,
  SupportedLanguage,
  TranslationResult,
} from './types';

export interface ManifestSummary {
  language: string;
  totalEntries: number;
  filesPresent: number;
  needsRecording: number;
  mediaBackedCount: number;
  verifiedFingerspellingAvailable: boolean;
  researchSources: ResearchSource[];
  entries: SignManifestEntry[];
}

export interface BackendHealth {
  online: boolean;
  service?: string;
  vocabularyCount?: number;
}

const REQUEST_TIMEOUT_MS = 4500;

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkBackendHealth(): Promise<BackendHealth> {
  try {
    const res = await fetchWithTimeout('/api/isl/health');
    if (!res.ok) return { online: false };
    const data = (await res.json()) as { service?: string; vocabularyCount?: number };
    return { online: true, service: data.service, vocabularyCount: data.vocabularyCount };
  } catch {
    return { online: false };
  }
}

export async function translateTextViaApi(
  text: string,
  language: SupportedLanguage,
): Promise<{ result: TranslationResult; backendUnavailable: boolean }> {
  try {
    const res = await fetchWithTimeout('/api/isl/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language }),
    });

    if (!res.ok) {
      throw new Error(`API returned ${res.status}`);
    }

    const data = (await res.json()) as TranslationResult;
    return {
      result: { ...data, sourceEngine: 'backend' },
      backendUnavailable: false,
    };
  } catch {
    // Graceful, transparent offline fallback using the exact same pure pipeline
    const localResult = processTextToIsl(text, language, undefined, 'local');
    return {
      result: localResult,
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
    if (params?.category && params.category !== 'all') search.set('category', params.category);
    const qs = search.toString();
    const res = await fetchWithTimeout(`/api/isl/vocabulary${qs ? `?${qs}` : ''}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { items: SignRecord[] };
    return data.items;
  } catch {
    return null;
  }
}

export async function fetchExamples(lang?: SupportedLanguage): Promise<ExampleSentence[] | null> {
  try {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    const res = await fetchWithTimeout(`/api/isl/examples${qs}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { items: ExampleSentence[] };
    return data.items;
  } catch {
    return null;
  }
}

export async function fetchSignManifest(): Promise<ManifestSummary | null> {
  try {
    const res = await fetchWithTimeout('/api/isl/manifest');
    if (!res.ok) return null;
    return (await res.json()) as ManifestSummary;
  } catch {
    return null;
  }
}

export async function normalizeSpeechTranscript(
  transcript: string,
  language: SupportedLanguage,
): Promise<string> {
  try {
    const res = await fetchWithTimeout('/api/isl/speech/normalize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript, language }),
    });
    if (!res.ok) return transcript.trim();
    const data = (await res.json()) as { normalizedTranscript?: string };
    return data.normalizedTranscript ?? transcript.trim();
  } catch {
    return transcript.trim();
  }
}
