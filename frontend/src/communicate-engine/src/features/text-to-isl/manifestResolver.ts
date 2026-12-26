import type {
  ResearchSource,
  SignManifestEntry,
  SignRecord,
} from './types.ts';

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

interface RawManifestFile {
  language?: string;
  research_sources?: ResearchSource[];
  entries?: SignManifestEntry[];
}

const STATIC_MANIFEST_URL = '/signs/manifest.json';

let cachedManifest: ManifestSummary | null = null;
let inflightManifestPromise: Promise<ManifestSummary | null> | null = null;

export function isSafeSignUrl(url: string | null | undefined): url is string {
  if (!url || typeof url !== 'string') return false;
  if (!url.startsWith('/signs/')) return false;
  if (url.includes('..') || url.includes('\\')) return false;
  return true;
}

export function buildManifestSummary(raw: RawManifestFile): ManifestSummary {
  const entries = Array.isArray(raw.entries) ? raw.entries : [];
  const researchSources = Array.isArray(raw.research_sources) ? raw.research_sources : [];
  const filesPresent = entries.filter((entry) => entry.file_present && isSafeSignUrl(entry.media_path)).length;

  return {
    language: raw.language ?? 'ISL',
    totalEntries: entries.length,
    filesPresent,
    needsRecording: Math.max(0, entries.length - filesPresent),
    mediaBackedCount: filesPresent,
    verifiedFingerspellingAvailable: false,
    researchSources,
    entries: entries.map((entry) => ({
      ...entry,
      poster_path: isSafeSignUrl(entry.poster_path) ? entry.poster_path : null,
      file_present: Boolean(entry.file_present && isSafeSignUrl(entry.media_path)),
    })),
  };
}

/**
 * Hydrates the static ISL lexicon with real media URLs, posters, expected paths,
 * and provenance metadata directly from /signs/manifest.json.
 *
 * Used by local/offline fallback so the app still plays real installed MP4 videos
 * from /public/signs/ whenever the backend API is unreachable. Never fabricates
 * media or promotes pending_human_validation entries to verified.
 */
export function hydrateVocabularyFromManifest(
  baseVocabulary: SignRecord[],
  entries: SignManifestEntry[],
): SignRecord[] {
  const byVocabId = new Map<string, SignManifestEntry>();
  const bySignId = new Map<string, SignManifestEntry>();
  const byGloss = new Map<string, SignManifestEntry>();

  for (const entry of entries) {
    if (entry.vocab_id && !byVocabId.has(entry.vocab_id)) {
      byVocabId.set(entry.vocab_id, entry);
    }
    if (entry.sign_id && !bySignId.has(entry.sign_id.toLowerCase())) {
      bySignId.set(entry.sign_id.toLowerCase(), entry);
    }
    if (entry.gloss && !byGloss.has(entry.gloss.toLowerCase())) {
      byGloss.set(entry.gloss.toLowerCase(), entry);
    }
  }

  return baseVocabulary.map((record) => {
    const manifestEntry =
      byVocabId.get(record.id) ??
      bySignId.get(record.id.toLowerCase()) ??
      byGloss.get(record.gloss.toLowerCase());

    if (!manifestEntry) {
      return {
        ...record,
        expectedMediaPath: record.expectedMediaPath ?? `/signs/${record.category}/${record.id}.mp4`,
        posterUrl: null,
      };
    }

    const safeMediaPath = isSafeSignUrl(manifestEntry.media_path)
      ? manifestEntry.media_path
      : `/signs/${record.category}/${record.id}.mp4`;
    const safePosterPath = isSafeSignUrl(manifestEntry.poster_path)
      ? manifestEntry.poster_path
      : null;

    const baseMeta: Partial<SignRecord> = {
      expectedMediaPath: safeMediaPath,
      posterUrl: manifestEntry.file_present ? safePosterPath : null,
      manifestSignId: manifestEntry.sign_id,
      source: manifestEntry.source,
      sourceUrl: manifestEntry.source_url,
      licence: manifestEntry.licence,
      verificationStatus:
        manifestEntry.verification_status === 'verified'
          ? 'verified'
          : manifestEntry.file_present
            ? 'pending_human_validation'
            : 'needs_recording',
    };

    if (!manifestEntry.file_present || !isSafeSignUrl(manifestEntry.media_path)) {
      return {
        ...record,
        ...baseMeta,
        videoUrl: null,
        posterUrl: null,
        gifUrl: null,
        imageUrl: null,
        assetStatus: 'specification_only',
      };
    }

    if (manifestEntry.media_type === 'gif') {
      return {
        ...record,
        ...baseMeta,
        videoUrl: null,
        posterUrl: null,
        gifUrl: safeMediaPath,
        imageUrl: null,
        assetStatus: 'verified_gif',
      };
    }

    if (manifestEntry.media_type === 'image') {
      return {
        ...record,
        ...baseMeta,
        videoUrl: null,
        posterUrl: null,
        gifUrl: null,
        imageUrl: safeMediaPath,
        assetStatus: 'verified_image',
      };
    }

    return {
      ...record,
      ...baseMeta,
      videoUrl: safeMediaPath,
      posterUrl: safePosterPath,
      gifUrl: null,
      imageUrl: null,
      assetStatus: 'verified_video',
    };
  });
}

export function getCachedStaticManifest(): ManifestSummary | null {
  return cachedManifest;
}

export function clearStaticManifestCache(): void {
  cachedManifest = null;
  inflightManifestPromise = null;
}

/**
 * Fetches and caches /signs/manifest.json directly from static public assets.
 * Ensures media playback works even when /api/isl/* is unavailable.
 */
export async function fetchStaticManifest(timeoutMs = 4500): Promise<ManifestSummary | null> {
  if (cachedManifest) return cachedManifest;
  if (inflightManifestPromise) return inflightManifestPromise;

  inflightManifestPromise = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(STATIC_MANIFEST_URL, { signal: controller.signal });
      if (!res.ok) return null;
      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      if (!contentType.includes('application/json')) return null;
      const raw = (await res.json()) as RawManifestFile;
      const summary = buildManifestSummary(raw);
      cachedManifest = summary;
      return summary;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
      inflightManifestPromise = null;
    }
  })();

  return inflightManifestPromise;
}
