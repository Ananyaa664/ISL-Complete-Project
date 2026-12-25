import type { DetectedScript, SupportedLanguage } from './types';

const ENGLISH_CONTRACTIONS: Array<[RegExp, string]> = [
  [/\bi'm\b/gi, 'i am'],
  [/\byou're\b/gi, 'you are'],
  [/\bwe're\b/gi, 'we are'],
  [/\bthey're\b/gi, 'they are'],
  [/\bhe's\b/gi, 'he is'],
  [/\bshe's\b/gi, 'she is'],
  [/\bit's\b/gi, 'it is'],
  [/\bwhat's\b/gi, 'what is'],
  [/\bwhere's\b/gi, 'where is'],
  [/\bwho's\b/gi, 'who is'],
  [/\bhow's\b/gi, 'how is'],
  [/\bdon't\b/gi, 'do not'],
  [/\bdoesn't\b/gi, 'does not'],
  [/\bdidn't\b/gi, 'did not'],
  [/\bcan't\b/gi, 'cannot'],
  [/\bcannot\b/gi, 'cannot'],
  [/\bwon't\b/gi, 'will not'],
  [/\bisn't\b/gi, 'is not'],
  [/\baren't\b/gi, 'are not'],
  [/\bwasn't\b/gi, 'was not'],
  [/\bweren't\b/gi, 'were not'],
];

export interface NormalizedClause {
  raw: string;
  normalized: string;
  tokens: string[];
  endsWithQuestion: boolean;
}

export function detectTokenScript(token: string): DetectedScript {
  if (/[\u0900-\u097F]/.test(token)) return 'devanagari';
  if (/[\u0C80-\u0CFF]/.test(token)) return 'kannada';
  if (/^[0-9]+$/.test(token)) return 'numeric';
  if (/[a-zA-Z]/.test(token)) return 'latin';
  return 'other';
}

export function scriptToLanguage(
  script: DetectedScript,
  fallback: SupportedLanguage,
): SupportedLanguage {
  if (script === 'devanagari') return 'hi';
  if (script === 'kannada') return 'kn';
  if (script === 'latin') return 'en';
  return fallback;
}

export function detectInputLanguages(
  tokens: string[],
  selectedLanguage: SupportedLanguage,
): { detectedLanguages: SupportedLanguage[]; isMixedLanguage: boolean } {
  const seen = new Set<SupportedLanguage>();
  for (const token of tokens) {
    const script = detectTokenScript(token);
    if (script === 'devanagari') seen.add('hi');
    else if (script === 'kannada') seen.add('kn');
    else if (script === 'latin') seen.add('en');
  }
  if (seen.size === 0) {
    seen.add(selectedLanguage);
  }
  const detectedLanguages = Array.from(seen);
  return {
    detectedLanguages,
    isMixedLanguage: detectedLanguages.length > 1,
  };
}

export function expandContractions(text: string): string {
  let out = text;
  for (const [pattern, replacement] of ENGLISH_CONTRACTIONS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Strips non-lexical punctuation while preserving Unicode combining marks
 * required for Devanagari and Kannada scripts (matras, viramas, anusvara).
 */
export function normalizeSegment(input: string): string {
  const nfc = input.normalize('NFC');
  const expanded = expandContractions(nfc);
  return expanded
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeText(input: string): string {
  return normalizeSegment(input);
}

export function splitIntoClauses(input: string): NormalizedClause[] {
  const nfc = input.normalize('NFC').trim();
  if (!nfc) return [];

  // Split on sentence delimiters including Devanagari danda (।)
  const parts = nfc.match(/[^.?!।]+[.?!।]?/g) ?? [nfc];
  const clauses: NormalizedClause[] = [];

  for (const part of parts) {
    const raw = part.trim();
    if (!raw) continue;
    const endsWithQuestion = raw.includes('?');
    const normalized = normalizeSegment(raw);
    if (!normalized) continue;
    const tokens = normalized.split(/\s+/).filter(Boolean);
    if (tokens.length > 0) {
      clauses.push({ raw, normalized, tokens, endsWithQuestion });
    }
  }

  return clauses;
}
