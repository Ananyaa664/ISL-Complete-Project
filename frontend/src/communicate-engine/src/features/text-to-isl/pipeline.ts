import { ISL_VOCABULARY } from '../../data/islVocabulary';
import {
  applyIslGlossOrdering,
  matchClauseTokens,
  type FingerspellingAssetMap,
} from './glossProcessor';
import {
  detectInputLanguages,
  normalizeText,
  splitIntoClauses,
} from './normalizer';
import type {
  SequenceItem,
  SignRecord,
  SupportedLanguage,
  TraceStep,
  TranslationResult,
} from './types';

export const PIPELINE_DISCLAIMER =
  'Rule-based gloss ordering and lexical mapping only. It approximates common ISL tendencies (time-first, SOV, WH-final, negation-final) and is not a validated full ISL grammar engine. Sign media is only displayed when verified video, GIF, or image assets exist under /public/signs/.';

export function processTextToIsl(
  inputText: string,
  selectedLanguage: SupportedLanguage,
  vocabulary: SignRecord[] = ISL_VOCABULARY,
  sourceEngine: 'backend' | 'local' = 'local',
  fingerspellingAssets: FingerspellingAssetMap = {},
): TranslationResult {
  const originalText = inputText.trim();
  const normalizedText = normalizeText(originalText);
  const verifiedFingerspellingAvailable = Object.keys(fingerspellingAssets).length > 0;

  if (!originalText || !normalizedText) {
    return {
      originalText,
      selectedLanguage,
      detectedLanguages: [selectedLanguage],
      isMixedLanguage: false,
      normalizedText: '',
      glossSequence: [],
      sequence: [],
      omittedTokens: [],
      unsupportedTokens: [],
      nonManualCues: [],
      reorderingApplied: [],
      verifiedFingerspellingAvailable,
      coverage: {
        totalTokens: 0,
        mappedCount: 0,
        unsupportedCount: 0,
        mediaBackedCount: 0,
        mediaMissingCount: 0,
      },
      pipelineTrace: [
        {
          step: 1,
          label: 'Input validation',
          detail: 'No translatable text provided.',
        },
      ],
      disclaimer: PIPELINE_DISCLAIMER,
      sourceEngine,
    };
  }

  const clauses = splitIntoClauses(originalText);
  const allTokens = clauses.flatMap((c) => c.tokens);
  const { detectedLanguages, isMixedLanguage } = detectInputLanguages(
    allTokens,
    selectedLanguage,
  );

  const combinedSequence: SequenceItem[] = [];
  const omittedTokens = [];
  const reorderingApplied = new Set<string>();
  const nonManualCues = new Set<string>();

  for (const clause of clauses) {
    const matched = matchClauseTokens(
      clause.tokens,
      selectedLanguage,
      vocabulary,
      clause.raw,
      fingerspellingAssets,
    );
    omittedTokens.push(...matched.omitted);

    const reordered = applyIslGlossOrdering(matched.items, clause.endsWithQuestion);
    for (const note of reordered.reorderingNotes) reorderingApplied.add(note);
    for (const cue of reordered.nonManualCues) nonManualCues.add(cue);

    combinedSequence.push(...reordered.ordered);
  }

  const indexedSequence: SequenceItem[] = combinedSequence.map((item, idx) => ({
    ...item,
    position: idx + 1,
  }));

  const unsupportedTokens = indexedSequence.filter(
    (item) => item.assetStatus === 'unsupported',
  );
  const mappedCount = indexedSequence.length - unsupportedTokens.length;
  const mediaBackedCount = indexedSequence.filter(
    (item) =>
      item.assetStatus === 'verified_video' ||
      item.assetStatus === 'verified_gif' ||
      item.assetStatus === 'verified_image',
  ).length;
  const mediaMissingCount = indexedSequence.length - mediaBackedCount;

  const glossSequence = indexedSequence.map((item) => item.gloss);

  const pipelineTrace: TraceStep[] = [
    {
      step: 1,
      label: 'Original input',
      detail: originalText,
    },
    {
      step: 2,
      label: 'Language & script detection',
      detail: isMixedLanguage
        ? `Mixed scripts detected (${detectedLanguages.join(' + ')}). Selected primary language: ${selectedLanguage.toUpperCase()}.`
        : `Detected script language: ${detectedLanguages[0].toUpperCase()} (selected: ${selectedLanguage.toUpperCase()}).`,
    },
    {
      step: 3,
      label: 'Text normalization',
      detail: `${clauses.length} clause${clauses.length === 1 ? '' : 's'} normalized → "${normalizedText}"`,
    },
    {
      step: 4,
      label: 'Lexical & phrase mapping',
      detail: `${mappedCount} of ${indexedSequence.length} gloss slot${indexedSequence.length === 1 ? '' : 's'} matched the local ISL lexicon${omittedTokens.length > 0 ? `; ${omittedTokens.length} function word${omittedTokens.length === 1 ? '' : 's'} omitted` : ''}.`,
    },
    {
      step: 5,
      label: 'ISL gloss ordering',
      detail:
        reorderingApplied.size > 0
          ? Array.from(reorderingApplied).join(' ')
          : 'Sequence retained in matched phrase order (no clause reordering triggered).',
    },
    {
      step: 6,
      label: 'Sign media asset lookup',
      detail:
        mediaBackedCount > 0
          ? `${mediaBackedCount} verified sign media asset${mediaBackedCount === 1 ? '' : 's'} resolved from /public/signs/; ${mediaMissingCount} slot${mediaMissingCount === 1 ? '' : 's'} missing media files.`
          : '0 verified video, GIF, or image files found in /public/signs/. All mapped entries are honestly reported as missing sign media until real signer recordings are added.',
    },
  ];

  return {
    originalText,
    selectedLanguage,
    detectedLanguages,
    isMixedLanguage,
    normalizedText,
    glossSequence,
    sequence: indexedSequence,
    omittedTokens,
    unsupportedTokens,
    nonManualCues: Array.from(nonManualCues),
    reorderingApplied: Array.from(reorderingApplied),
    verifiedFingerspellingAvailable,
    coverage: {
      totalTokens: indexedSequence.length,
      mappedCount,
      unsupportedCount: unsupportedTokens.length,
      mediaBackedCount,
      mediaMissingCount,
    },
    pipelineTrace,
    disclaimer: PIPELINE_DISCLAIMER,
    sourceEngine,
  };
}
