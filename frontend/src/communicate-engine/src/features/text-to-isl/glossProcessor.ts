import { ISL_VOCABULARY } from '../../data/islVocabulary';
import type {
  OmittedToken,
  SequenceItem,
  SignRecord,
  SupportedLanguage,
  UnsupportedReason,
} from './types';
import {
  detectTokenScript,
  normalizeSegment,
  scriptToLanguage,
} from './normalizer';

interface PhraseIndexEntry {
  normalizedPhrase: string;
  words: string[];
  language: SupportedLanguage;
  record: SignRecord;
}

export type FingerspellingAssetMap = Record<
  string,
  { url: string; mediaType: 'video' | 'gif' | 'image' }
>;

const OMITTED_FILLERS: Record<string, string> = {
  // English
  is: 'English copula omitted in ISL glossing',
  am: 'English copula omitted in ISL glossing',
  are: 'English copula omitted in ISL glossing',
  was: 'English past copula omitted (tense conveyed via time sign)',
  were: 'English past copula omitted (tense conveyed via time sign)',
  be: 'English auxiliary verb omitted',
  been: 'English auxiliary verb omitted',
  being: 'English auxiliary verb omitted',
  do: 'English dummy auxiliary omitted',
  does: 'English dummy auxiliary omitted',
  did: 'English dummy auxiliary omitted',
  will: 'English future auxiliary omitted (conveyed via time marker)',
  would: 'English modal auxiliary omitted',
  a: 'Article omitted in ISL',
  an: 'Article omitted in ISL',
  the: 'Article omitted in ISL',
  to: 'Preposition omitted where direction/verb conveys link',
  of: 'Function word omitted in ISL glossing',
  for: 'Function word simplified in basic glossing',
  in: 'Locative preposition often represented spatially',
  on: 'Locative preposition often represented spatially',
  at: 'Locative preposition often represented spatially',
  and: 'Conjunction often expressed with pause/shift',
  that: 'Relative/filler word omitted',
  // Hindi
  है: 'Hindi copula (है) omitted in ISL glossing',
  हैं: 'Hindi plural copula (हैं) omitted in ISL glossing',
  हूँ: 'Hindi copula (हूँ) omitted in ISL glossing',
  था: 'Hindi past copula omitted (tense via time sign)',
  थे: 'Hindi past copula omitted (tense via time sign)',
  थी: 'Hindi past copula omitted (tense via time sign)',
  को: 'Hindi case marker (को) omitted in glossing',
  का: 'Hindi possessive marker simplified',
  की: 'Hindi possessive marker simplified',
  के: 'Hindi postposition simplified',
  में: 'Hindi locative marker represented spatially',
  से: 'Hindi postposition omitted in basic glossing',
  पर: 'Hindi locative marker simplified',
  और: 'Conjunction expressed with signing pause',
  रहा: 'Progressive auxiliary merged into verb gloss',
  रही: 'Progressive auxiliary merged into verb gloss',
  रहे: 'Progressive auxiliary merged into verb gloss',
  // Kannada
  ಇದೆ: 'Kannada copula (ಇದೆ) omitted in ISL glossing',
  ಇದ್ದೇನೆ: 'Kannada copula omitted in ISL glossing',
  ಇದ್ದಾರೆ: 'Kannada copula omitted in ISL glossing',
  ಮತ್ತು: 'Conjunction expressed with signing pause',
};

let cachedPhraseIndex: PhraseIndexEntry[] | null = null;

export function buildPhraseIndex(vocabulary: SignRecord[] = ISL_VOCABULARY): PhraseIndexEntry[] {
  if (vocabulary === ISL_VOCABULARY && cachedPhraseIndex) {
    return cachedPhraseIndex;
  }

  const entries: PhraseIndexEntry[] = [];
  const langs: SupportedLanguage[] = ['en', 'hi', 'kn'];

  for (const record of vocabulary) {
    for (const lang of langs) {
      for (const rawPhrase of record.phrases[lang]) {
        const normalizedPhrase = normalizeSegment(rawPhrase);
        if (!normalizedPhrase) continue;
        entries.push({
          normalizedPhrase,
          words: normalizedPhrase.split(/\s+/).filter(Boolean),
          language: lang,
          record,
        });
      }
    }
  }

  entries.sort((a, b) => {
    if (b.words.length !== a.words.length) return b.words.length - a.words.length;
    return b.normalizedPhrase.length - a.normalizedPhrase.length;
  });

  if (vocabulary === ISL_VOCABULARY) {
    cachedPhraseIndex = entries;
  }
  return entries;
}

function resolveAssetStatus(record: SignRecord): SequenceItem['assetStatus'] {
  if (record.videoUrl) return 'verified_video';
  if (record.gifUrl) return 'verified_gif';
  if (record.imageUrl) return 'verified_image';
  return record.assetStatus;
}

function detectUnsupportedReason(
  token: string,
  index: number,
  tokens: string[],
  rawClause: string,
): UnsupportedReason {
  const prev = index > 0 ? tokens[index - 1] : '';
  const prev2 = index > 1 ? tokens[index - 2] : '';

  // Contextual name introductions across English, Hindi, and Kannada
  if (
    (prev2 === 'name' && prev === 'is') ||
    prev === 'name' ||
    prev === 'called' ||
    prev === 'नाम' ||
    prev === 'ಹೆಸರು'
  ) {
    return 'proper_name';
  }

  // Capitalized non-initial Latin word clue from original text
  if (index > 0 && /^[a-z]+$/.test(token)) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const properPattern = new RegExp(`\\b[A-Z]${escaped.slice(1)}\\b`);
    if (properPattern.test(rawClause)) {
      return 'proper_name';
    }
  }

  return 'out_of_vocabulary';
}

export function matchClauseTokens(
  tokens: string[],
  selectedLanguage: SupportedLanguage,
  vocabulary: SignRecord[] = ISL_VOCABULARY,
  rawClause = '',
  fingerspellingAssets: FingerspellingAssetMap = {},
): { items: SequenceItem[]; omitted: OmittedToken[] } {
  const index = buildPhraseIndex(vocabulary);
  const items: SequenceItem[] = [];
  const omitted: OmittedToken[] = [];
  const hasVerifiedFingerspelling = Object.keys(fingerspellingAssets).length > 0;

  let i = 0;
  while (i < tokens.length) {
    let matched: PhraseIndexEntry | null = null;

    for (const entry of index) {
      const len = entry.words.length;
      if (i + len > tokens.length) continue;

      let allMatch = true;
      for (let k = 0; k < len; k += 1) {
        if (tokens[i + k] !== entry.words[k]) {
          allMatch = false;
          break;
        }
      }

      if (allMatch) {
        matched = entry;
        break;
      }
    }

    if (matched) {
      const sourceText = tokens.slice(i, i + matched.words.length).join(' ');
      items.push({
        position: 0,
        signId: matched.record.id,
        gloss: matched.record.gloss,
        sourceText,
        sourceLanguage: matched.language,
        canonicalWord: matched.record.canonicalWord,
        category: matched.record.category,
        role: matched.record.role,
        videoUrl: matched.record.videoUrl ?? null,
        gifUrl: matched.record.gifUrl ?? null,
        imageUrl: matched.record.imageUrl ?? null,
        assetStatus: resolveAssetStatus(matched.record),
        articulation: matched.record.articulation,
        isPhraseMatch: matched.words.length > 1,
        expectedMediaPath: matched.record.expectedMediaPath,
        manifestSignId: matched.record.manifestSignId,
        source: matched.record.source,
        sourceUrl: matched.record.sourceUrl,
        licence: matched.record.licence,
        verificationStatus: matched.record.verificationStatus,
        notes: matched.record.notes,
      });
      i += matched.words.length;
      continue;
    }

    const single = tokens[i];
    const omissionReason = OMITTED_FILLERS[single];
    if (omissionReason) {
      omitted.push({ text: single, reason: omissionReason });
      i += 1;
      continue;
    }

    const script = detectTokenScript(single);
    const detectedLang = scriptToLanguage(script, selectedLanguage);
    const unsupportedReason = detectUnsupportedReason(single, i, tokens, rawClause);

    const canSpellLatin = script === 'latin' && /^[a-z0-9-]+$/i.test(single);
    const letters = canSpellLatin
      ? single
          .replace(/-/g, '')
          .toUpperCase()
          .split('')
          .filter(Boolean)
      : undefined;

    // Only expose fingerspelling asset sequence when verified ISL fingerspelling files exist
    const matchedLetterAssets =
      hasVerifiedFingerspelling && letters
        ? letters
            .map((letter) => {
              const entry = fingerspellingAssets[letter];
              return entry ? { letter, url: entry.url, mediaType: entry.mediaType } : null;
            })
            .filter(
              (entry): entry is { letter: string; url: string; mediaType: 'video' | 'gif' | 'image' } =>
                entry !== null,
            )
        : undefined;

    const note =
      unsupportedReason === 'proper_name'
        ? hasVerifiedFingerspelling && matchedLetterAssets && matchedLetterAssets.length === (letters?.length ?? 0)
          ? `No single lexical sign exists for the proper name "${single}". Verified ISL fingerspelling assets are available for optional spelling.`
          : `Proper name "${single}" has no lexical sign asset in this vocabulary. Verified ISL fingerspelling assets are not installed, so no alphabet image substitute is shown.`
        : hasVerifiedFingerspelling && matchedLetterAssets && matchedLetterAssets.length > 0
          ? `No lexical sign entry for "${single}". Verified ISL fingerspelling assets are available as an optional fallback.`
          : `No verified ISL sign asset exists for "${single}" in the current vocabulary.`;

    items.push({
      position: 0,
      signId: null,
      gloss: `[UNSUPPORTED: ${single.toUpperCase()}]`,
      sourceText: single,
      sourceLanguage: detectedLang,
      canonicalWord: single,
      category: 'unknown',
      role: 'unknown',
      videoUrl: null,
      gifUrl: null,
      imageUrl: null,
      assetStatus: 'unsupported',
      articulation: null,
      isPhraseMatch: false,
      unsupportedReason,
      // Keep letter breakdown purely as optional metadata when verified assets exist
      fingerspellFallback:
        matchedLetterAssets && matchedLetterAssets.length > 0 ? letters : undefined,
      fingerspellAssetUrls:
        matchedLetterAssets && matchedLetterAssets.length > 0 ? matchedLetterAssets : undefined,
      notes: note,
    });
    i += 1;
  }

  return { items, omitted };
}

/**
 * Applies transparent, rule-based ISL ordering approximations within a clause:
 * 1. Greeting / phrase openers first.
 * 2. Time markers move clause-initial (after greeting).
 * 3. Pronouns & nouns/objects appear before core verbs.
 * 4. Modal verbs (e.g., NEED / WANT) follow the core verb/object, aligning
 *    English ("I need help"), Hindi ("मुझे मदद चाहिए"), and Kannada ("ನನಗೆ ಸಹಾಯ ಬೇಕು")
 *    to the consistent sequence: I → HELP → NEED.
 * 5. Negation and WH-question markers move toward clause-final position.
 */
export function applyIslGlossOrdering(
  items: SequenceItem[],
  endsWithQuestion: boolean,
): { ordered: SequenceItem[]; reorderingNotes: string[]; nonManualCues: string[] } {
  if (items.length === 0) {
    return { ordered: [], reorderingNotes: [], nonManualCues: [] };
  }

  const greetings: SequenceItem[] = [];
  const times: SequenceItem[] = [];
  const pronouns: SequenceItem[] = [];
  const core: SequenceItem[] = [];
  const verbs: SequenceItem[] = [];
  const modals: SequenceItem[] = [];
  const negations: SequenceItem[] = [];
  const whQuestions: SequenceItem[] = [];
  const trailingPolite: SequenceItem[] = [];

  for (const item of items) {
    if (item.role === 'greeting' || item.role === 'phrase') {
      greetings.push(item);
    } else if (item.role === 'time') {
      times.push(item);
    } else if (item.role === 'wh_question') {
      whQuestions.push(item);
    } else if (item.role === 'negation') {
      negations.push(item);
    } else if (item.role === 'polite') {
      trailingPolite.push(item);
    } else if (item.role === 'pronoun') {
      pronouns.push(item);
    } else if (item.role === 'modal') {
      modals.push(item);
    } else if (item.role === 'verb') {
      verbs.push(item);
    } else {
      core.push(item);
    }
  }

  const originalGlosses = items.map((it) => it.gloss).join(' ');
  const rawOrdered = [
    ...greetings,
    ...times,
    ...pronouns,
    ...core,
    ...verbs,
    ...modals,
    ...negations,
    ...whQuestions,
    ...trailingPolite,
  ];
  const ordered = rawOrdered.filter(
    (item, idx, arr) =>
      idx === 0 || !item.signId || item.signId !== arr[idx - 1].signId,
  );
  const newGlosses = ordered.map((it) => it.gloss).join(' ');

  const reorderingNotes: string[] = [];
  if (times.length > 0 && items[0]?.role !== 'time' && originalGlosses !== newGlosses) {
    reorderingNotes.push(
      `Time-first heuristic applied: moved ${times.map((t) => t.gloss).join(', ')} toward clause start.`,
    );
  }
  if (whQuestions.length > 0 && originalGlosses !== newGlosses) {
    reorderingNotes.push(
      `WH-final heuristic applied: placed ${whQuestions.map((q) => q.gloss).join(', ')} at clause end.`,
    );
  }
  if (negations.length > 0 && originalGlosses !== newGlosses) {
    reorderingNotes.push(
      `Negation heuristic applied: placed ${negations.map((n) => n.gloss).join(', ')} after core predicate.`,
    );
  }
  if (modals.length > 0 && (verbs.length > 0 || core.length > 0) && originalGlosses !== newGlosses) {
    reorderingNotes.push(
      `SOV modal heuristic applied: placed ${modals.map((m) => m.gloss).join(', ')} after core object/verb.`,
    );
  } else if (verbs.length > 0 && core.length > 0 && originalGlosses !== newGlosses && reorderingNotes.length === 0) {
    reorderingNotes.push(
      `SOV heuristic applied: ordered object/context before ${verbs.map((v) => v.gloss).join(', ')}.`,
    );
  }

  const nonManualCues: string[] = [];
  if (whQuestions.length > 0) {
    nonManualCues.push('WH-question cue: slightly furrow eyebrows and tilt head gently forward.');
  } else if (endsWithQuestion) {
    nonManualCues.push('Yes/No question cue: raise eyebrows and hold brief eye contact at end of clause.');
  }
  if (negations.length > 0) {
    nonManualCues.push('Negation cue: include a clear side-to-side head shake on negative sign.');
  }

  return { ordered, reorderingNotes, nonManualCues };
}
