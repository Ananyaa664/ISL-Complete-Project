import test from 'node:test';
import assert from 'node:assert/strict';
import { ISL_VOCABULARY } from '../../data/islVocabulary';
import { findStrictVoice } from '../speech/voiceSelection';
import { processTextToIsl } from './pipeline';

test('1. Hello. maps to HELLO', () => {
  const result = processTextToIsl('Hello.', 'en');
  assert.deepEqual(result.detectedLanguages, ['en']);
  assert.deepEqual(result.glossSequence, ['HELLO']);
  assert.equal(result.coverage.mappedCount, 1);
  assert.equal(result.coverage.unsupportedCount, 0);
});

test('2. Good morning. matches single phrase GOOD-MORNING', () => {
  const result = processTextToIsl('Good morning.', 'en');
  assert.deepEqual(result.glossSequence, ['GOOD-MORNING']);
  assert.equal(result.sequence[0].isPhraseMatch, true);
  assert.equal(result.coverage.unsupportedCount, 0);
});

test('3. Thank you. matches single phrase THANK-YOU', () => {
  const result = processTextToIsl('Thank you.', 'en');
  assert.deepEqual(result.glossSequence, ['THANK-YOU']);
  assert.equal(result.sequence[0].isPhraseMatch, true);
  assert.equal(result.coverage.unsupportedCount, 0);
});

test('4. My name is Mehak. maps MY + NAME and flags Mehak as unsupported proper name without fake fingerspelling', () => {
  const result = processTextToIsl('My name is Mehak.', 'en');
  assert.deepEqual(result.glossSequence, ['MY', 'NAME', '[UNSUPPORTED: MEHAK]']);
  assert.equal(result.coverage.mappedCount, 2);
  assert.equal(result.coverage.unsupportedCount, 1);
  assert.equal(result.unsupportedTokens[0].sourceText, 'mehak');
  assert.equal(result.unsupportedTokens[0].unsupportedReason, 'proper_name');
  assert.equal(result.unsupportedTokens[0].fingerspellFallback, undefined);
  assert.equal(result.verifiedFingerspellingAvailable, false);
});

test('5–6–8. I need help. aligns with Kannada and Hindi to I → HELP → NEED', () => {
  const en = processTextToIsl('I need help.', 'en');
  const kn = processTextToIsl('ನನಗೆ ಸಹಾಯ ಬೇಕು.', 'kn');
  const hi = processTextToIsl('मुझे मदद चाहिए।', 'hi');

  assert.deepEqual(en.glossSequence, ['I', 'HELP', 'NEED']);
  assert.deepEqual(kn.glossSequence, ['I', 'HELP', 'NEED']);
  assert.deepEqual(hi.glossSequence, ['I', 'HELP', 'NEED']);
  assert.deepEqual(kn.detectedLanguages, ['kn']);
  assert.deepEqual(hi.detectedLanguages, ['hi']);
  assert.equal(en.coverage.unsupportedCount, 0);
  assert.equal(kn.coverage.unsupportedCount, 0);
  assert.equal(hi.coverage.unsupportedCount, 0);
});

test('7. ನಮಸ್ಕಾರ. detects Kannada and maps to HELLO', () => {
  const result = processTextToIsl('ನಮಸ್ಕಾರ.', 'kn');
  assert.deepEqual(result.detectedLanguages, ['kn']);
  assert.deepEqual(result.glossSequence, ['HELLO']);
  assert.equal(result.coverage.mappedCount, 1);
  assert.equal(result.coverage.unsupportedCount, 0);
});

test('Time-first heuristic and filler omission work cleanly', () => {
  const result = processTextToIsl('I am going to school tomorrow', 'en');
  assert.deepEqual(result.glossSequence, ['TOMORROW', 'I', 'SCHOOL', 'GO']);
  const omitted = result.omittedTokens.map((t) => t.text);
  assert.ok(omitted.includes('am'));
  assert.ok(omitted.includes('to'));
});

test('WH-question places question word at end of clause with non-manual cue', () => {
  const result = processTextToIsl('Where is the hospital?', 'en');
  assert.deepEqual(result.glossSequence, ['HOSPITAL', 'WHERE']);
  assert.ok(result.nonManualCues.some((cue) => cue.includes('WH-question')));
});

test('Empty and punctuation-only input returns empty sequence without inventing data', () => {
  assert.equal(processTextToIsl('   ', 'en').glossSequence.length, 0);
  assert.equal(processTextToIsl('?!।.,', 'hi').glossSequence.length, 0);
});

test('Verified media priority resolves video > GIF > image and unlocks fingerspelling only when mounted', () => {
  const customVocab = ISL_VOCABULARY.map((rec) => {
    if (rec.id === 'isl_pro_my') {
      return { ...rec, gifUrl: '/signs/my.gif', assetStatus: 'verified_gif' as const };
    }
    if (rec.id === 'isl_phrase_my_name') {
      return { ...rec, videoUrl: '/signs/name.mp4', assetStatus: 'verified_video' as const };
    }
    return rec;
  });

  const result = processTextToIsl('My name is Mehak.', 'en', customVocab, 'backend', {
    M: { url: '/signs/fingerspelling/M.png', mediaType: 'image' },
    E: { url: '/signs/fingerspelling/E.png', mediaType: 'image' },
    H: { url: '/signs/fingerspelling/H.png', mediaType: 'image' },
    A: { url: '/signs/fingerspelling/A.png', mediaType: 'image' },
    K: { url: '/signs/fingerspelling/K.png', mediaType: 'image' },
  });

  assert.equal(result.sequence[0].assetStatus, 'verified_gif');
  assert.equal(result.sequence[1].assetStatus, 'verified_video');
  assert.equal(result.coverage.mediaBackedCount, 2);
  assert.equal(result.coverage.mediaMissingCount, 1);
  assert.equal(result.verifiedFingerspellingAvailable, true);
  assert.equal(result.unsupportedTokens[0].fingerspellAssetUrls?.length, 5);
});

test('Strict TTS voice matching never falls back to English for Kannada or Hindi', () => {
  const englishOnly = [
    { name: 'Google US English', lang: 'en-US' },
    { name: 'Samantha', lang: 'en-GB' },
  ];
  assert.equal(findStrictVoice(englishOnly, 'kn').voice, null);
  assert.equal(findStrictVoice(englishOnly, 'hi').voice, null);
  assert.equal(findStrictVoice(englishOnly, 'en').voice?.lang, 'en-US');

  const withIndic = [
    ...englishOnly,
    { name: 'Google ಕನ್ನಡ', lang: 'kn-IN' },
    { name: 'Google हिन्दी', lang: 'hi-IN' },
  ];
  assert.equal(findStrictVoice(withIndic, 'kn').matchedLocale, 'kn-IN');
  assert.equal(findStrictVoice(withIndic, 'hi').matchedLocale, 'hi-IN');
});

test('Manifest metadata propagates cleanly onto translated SequenceItem', () => {
  const enriched = ISL_VOCABULARY.map((rec) =>
    rec.id === 'isl_greet_good_morning'
      ? {
          ...rec,
          expectedMediaPath: '/signs/greetings/isl_greet_good_morning.mp4',
          manifestSignId: 'isl_greet_good_morning',
          source: 'AI4Bharat INCLUDE (Zenodo 4010759)',
          sourceUrl: 'https://zenodo.org/records/4010759',
          licence: 'CC BY 4.0',
          verificationStatus: 'needs_recording' as const,
        }
      : rec,
  );
  const res = processTextToIsl('Good morning.', 'en', enriched, 'backend');
  assert.equal(res.sequence[0].expectedMediaPath, '/signs/greetings/isl_greet_good_morning.mp4');
  assert.equal(res.sequence[0].manifestSignId, 'isl_greet_good_morning');
  assert.equal(res.sequence[0].source, 'AI4Bharat INCLUDE (Zenodo 4010759)');
  assert.equal(res.sequence[0].sourceUrl, 'https://zenodo.org/records/4010759');
  assert.equal(res.sequence[0].licence, 'CC BY 4.0');
  assert.equal(res.sequence[0].verificationStatus, 'needs_recording');
});

test('All 15 English, Hindi, and Kannada test sentences align cleanly without duplicates or missing inflections', () => {
  const cases: Array<[string, 'en' | 'hi' | 'kn', string[]]> = [
    ['I want water.', 'en', ['I', 'WATER', 'NEED']],
    ['Please help me.', 'en', ['I', 'HELP', 'PLEASE']],
    ['I am going to school.', 'en', ['I', 'SCHOOL', 'GO']],
    ['Where is the hospital?', 'en', ['HOSPITAL', 'WHERE']],
    ['I want to eat food.', 'en', ['I', 'EAT', 'NEED']],
    ['मुझे पानी चाहिए।', 'hi', ['I', 'WATER', 'NEED']],
    ['कृपया मेरी मदद करें।', 'hi', ['MY', 'HELP', 'PLEASE']],
    ['मैं स्कूल जा रहा हूँ।', 'hi', ['I', 'SCHOOL', 'GO']],
    ['अस्पताल कहाँ है?', 'hi', ['HOSPITAL', 'WHERE']],
    ['मुझे खाना चाहिए।', 'hi', ['I', 'EAT', 'NEED']],
    ['ನನಗೆ ನೀರು ಬೇಕು.', 'kn', ['I', 'WATER', 'NEED']],
    ['ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ.', 'kn', ['I', 'HELP', 'PLEASE']],
    ['ನಾನು ಶಾಲೆಗೆ ಹೋಗುತ್ತಿದ್ದೇನೆ.', 'kn', ['I', 'SCHOOL', 'GO']],
    ['ಆಸ್ಪತ್ರೆ ಎಲ್ಲಿದೆ?', 'kn', ['HOSPITAL', 'WHERE']],
    ['ನನಗೆ ಆಹಾರ ಬೇಕು.', 'kn', ['I', 'EAT', 'NEED']],
  ];
  for (const [text, lang, expected] of cases) {
    const res = processTextToIsl(text, lang);
    assert.deepEqual(res.glossSequence, expected, `${lang}: ${text}`);
    assert.equal(res.coverage.unsupportedCount, 0, `unexpected unsupported in ${text}`);
  }
});


