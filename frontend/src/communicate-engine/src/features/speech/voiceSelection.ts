import type { SupportedLanguage } from '../text-to-isl/types';

export interface VoiceLike {
  name: string;
  lang: string;
}

export interface VoiceMatchResult<T extends VoiceLike = VoiceLike> {
  voice: T | null;
  matchType: 'exact' | 'language_prefix' | 'none';
  matchedLocale: string | null;
}

const TARGET_LOCALE: Record<SupportedLanguage, string> = {
  en: 'en-in',
  hi: 'hi-in',
  kn: 'kn-in',
};

/**
 * Strictly selects a speech synthesis voice matching the requested language.
 * NEVER falls back to a different language (e.g., never speaks Kannada or Hindi
 * using an English voice).
 */
export function findStrictVoice<T extends VoiceLike>(
  voices: T[],
  language: SupportedLanguage,
): VoiceMatchResult<T> {
  const targetLocale = TARGET_LOCALE[language];
  const baseLang = language.toLowerCase();

  const exact = voices.find((v) => v.lang.toLowerCase().replace('_', '-') === targetLocale);
  if (exact) {
    return {
      voice: exact,
      matchType: 'exact',
      matchedLocale: exact.lang,
    };
  }

  const prefix = voices.find((v) => {
    const normalized = v.lang.toLowerCase().replace('_', '-');
    return normalized === baseLang || normalized.startsWith(`${baseLang}-`);
  });
  if (prefix) {
    return {
      voice: prefix,
      matchType: 'language_prefix',
      matchedLocale: prefix.lang,
    };
  }

  return {
    voice: null,
    matchType: 'none',
    matchedLocale: null,
  };
}
