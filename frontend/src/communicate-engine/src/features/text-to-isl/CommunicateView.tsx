import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, RotateCcw } from 'lucide-react';
import { EXAMPLE_SENTENCES } from '../../data/exampleSentences';
import { SpeechPanel } from '../speech/components/SpeechPanel';
import { useSpeechRecognition } from '../speech/useSpeechRecognition';
import { useTextToSpeech } from '../speech/useTextToSpeech';
import { normalizeSpeechTranscript, translateTextViaApi } from './api';
import { InspectorDeck } from './components/InspectorDeck';
import { SignStage } from './components/SignStage';
import { processTextToIsl } from './pipeline';
import {
  LANGUAGE_META,
  type PlaybackMode,
  type SupportedLanguage,
  type TranslationResult,
} from './types';

const DEFAULT_LANGUAGE: SupportedLanguage = 'en';
const DEFAULT_TEXT = 'Good morning, how are you?';
const BASE_SIGN_DURATION_MS = 1800;

export function CommunicateView() {
  const [language, setLanguage] = useState<SupportedLanguage>(DEFAULT_LANGUAGE);
  const [inputText, setInputText] = useState<string>(DEFAULT_TEXT);
  const [selectedExampleId, setSelectedExampleId] = useState<string>('ex_en_greet');
  const [result, setResult] = useState<TranslationResult>(() =>
    processTextToIsl(DEFAULT_TEXT, DEFAULT_LANGUAGE, undefined, 'local'),
  );
  const [isTranslating, setIsTranslating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [backendOffline, setBackendOffline] = useState(false);

  // Playback state
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('sentence');
  const [speed, setSpeed] = useState<number>(1);
  const [repeatNonce, setRepeatNonce] = useState(0);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const speech = useSpeechRecognition(language);
  const tts = useTextToSpeech(language);

  const languageExamples = useMemo(
    () => EXAMPLE_SENTENCES.filter((item) => item.language === language),
    [language],
  );

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const runTranslation = useCallback(
    async (textToProcess: string, lang: SupportedLanguage) => {
      clearTimer();
      setIsPlaying(false);
      const trimmed = textToProcess.trim();

      if (!trimmed) {
        setValidationError('Please enter a word or sentence before translating to ISL.');
        return;
      }

      setValidationError(null);
      setIsTranslating(true);

      const {
        result: nextResult,
        backendUnavailable,
        validationError: apiValidationError,
      } = await translateTextViaApi(trimmed, lang);

      setBackendOffline(backendUnavailable);
      setResult(nextResult);
      setActiveIndex(0);
      setIsTranslating(false);

      if (apiValidationError) {
        setValidationError(apiValidationError);
        return;
      }

      if (nextResult.sequence.length === 0) {
        setValidationError('No translatable words found. Try adding letters or words.');
      } else if (nextResult.coverage.mediaBackedCount > 0) {
        setIsPlaying(true);
      }
    },
    [clearTimer],
  );

  // Sync initial default translation through backend API once on mount
  useEffect(() => {
    let cancelled = false;
    translateTextViaApi(DEFAULT_TEXT, DEFAULT_LANGUAGE).then(
      ({ result: apiResult, backendUnavailable }) => {
        if (cancelled) return;
        setResult(apiResult);
        setBackendOffline(backendUnavailable);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  // Playback loop honoring mode (sentence vs word) and speed multiplier.
  // When an item has a verified videoUrl, the video element's onEnded callback drives advancement.
  useEffect(() => {
    clearTimer();
    if (!isPlaying || result.sequence.length === 0) {
      return;
    }

    const activeItem = result.sequence[activeIndex];
    if (activeItem?.assetStatus === 'verified_video' && activeItem.videoUrl) {
      return;
    }

    const delayMs = Math.max(450, Math.round(BASE_SIGN_DURATION_MS / speed));

    if (playbackMode === 'word') {
      timerRef.current = setTimeout(() => {
        setIsPlaying(false);
      }, delayMs);
      return clearTimer;
    }

    if (activeIndex >= result.sequence.length - 1) {
      timerRef.current = setTimeout(() => {
        setIsPlaying(false);
      }, delayMs);
      return clearTimer;
    }

    timerRef.current = setTimeout(() => {
      setActiveIndex((prev) => Math.min(prev + 1, result.sequence.length - 1));
    }, delayMs);

    return clearTimer;
  }, [activeIndex, clearTimer, isPlaying, playbackMode, repeatNonce, result.sequence, speed]);

  const handleMediaEnded = useCallback(() => {
    if (playbackMode === 'word') {
      setIsPlaying(false);
      return;
    }
    if (activeIndex >= result.sequence.length - 1) {
      setIsPlaying(false);
      return;
    }
    setActiveIndex((prev) => Math.min(prev + 1, result.sequence.length - 1));
  }, [activeIndex, playbackMode, result.sequence.length]);

  const handleLanguageChange = (nextLang: SupportedLanguage) => {
    if (nextLang === language) return;
    if (speech.status === 'listening') {
      speech.stopListening();
    }
    tts.stop();
    setLanguage(nextLang);
    setSelectedExampleId('');
    setValidationError(null);
  };

  const handleSelectExample = (exampleId: string) => {
    setSelectedExampleId(exampleId);
    const chosen = EXAMPLE_SENTENCES.find((e) => e.id === exampleId);
    if (!chosen) return;
    setInputText(chosen.text);
    setValidationError(null);
    void runTranslation(chosen.text, chosen.language);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void runTranslation(inputText, language);
  };

  const handleApplySpeechTranscript = async () => {
    const raw = speech.finalTranscript.trim();
    if (!raw) return;
    if (speech.status === 'listening') {
      speech.stopListening();
    }
    const normalized = await normalizeSpeechTranscript(raw, language);
    if (!normalized) {
      setValidationError('No translatable words were recognized in the speech transcript.');
      return;
    }
    setInputText(raw);
    setSelectedExampleId('');
    void runTranslation(raw, language);
  };

  const handleClearInput = () => {
    clearTimer();
    setIsPlaying(false);
    setInputText('');
    setSelectedExampleId('');
    setValidationError(null);
    tts.stop();
  };

  const handleTogglePlay = () => {
    if (result.sequence.length === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (playbackMode === 'sentence' && activeIndex >= result.sequence.length - 1) {
      setActiveIndex(0);
    }
    setIsPlaying(true);
  };

  const handlePrev = () => {
    setIsPlaying(false);
    setActiveIndex((prev) => Math.max(prev - 1, 0));
  };

  const handleNext = () => {
    setIsPlaying(false);
    setActiveIndex((prev) => Math.min(prev + 1, Math.max(result.sequence.length - 1, 0)));
  };

  const handleRepeatSign = () => {
    if (result.sequence.length === 0) return;
    setRepeatNonce((n) => n + 1);
    setIsPlaying(true);
  };

  const handleReplaySentence = () => {
    if (result.sequence.length === 0) return;
    setActiveIndex(0);
    setPlaybackMode('sentence');
    setRepeatNonce((n) => n + 1);
    setIsPlaying(true);
  };

  const handleSelectIndex = (idx: number) => {
    setIsPlaying(false);
    setActiveIndex(idx);
  };

  const langMeta = LANGUAGE_META[language];

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-4">
      {/* Page Title & concise framing */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
        <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#111827] whitespace-nowrap">
            Visual Indian Sign Language
          </h1>
          <p className="text-xs sm:text-sm text-[#4B5563]">
            Enter English, Hindi, or Kannada to play human-performed ISL signs.
          </p>
        </div>

        {result.sequence.length > 0 && (
          <div className="text-xs text-[#6B7280] tabular-nums whitespace-nowrap shrink-0">
            <span className="font-medium text-[#0D7A5F]">
              {result.coverage.mediaBackedCount} visual{result.coverage.mediaBackedCount === 1 ? '' : 's'} ready
            </span>
            <span className="mx-1.5" aria-hidden="true">Â·</span>
            <span
              className={
                result.coverage.mediaMissingCount > 0 ? 'font-medium text-[#B45309]' : 'text-[#6B7280]'
              }
            >
              {result.coverage.mediaMissingCount} unavailable
            </span>
          </div>
        )}
      </div>

      {backendOffline && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-[#F3D9B1] bg-[#FEF4E6] px-4 py-2.5 text-xs text-[#92400E]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Backend API is currently unreachable. Running the same processing pipeline locally so
            you can continue translating and playing back signs.
          </span>
        </div>
      )}

      {/* Composer Card (Language + Example + Input + Translate + Speech/TTS) */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Language segmented control */}
          <div
            role="group"
            aria-label="Input language"
            className="inline-flex items-center rounded-lg bg-[#F0F2F5] p-1 self-start"
          >
            {(['en', 'hi', 'kn'] as const).map((code) => {
              const meta = LANGUAGE_META[code];
              const isSelected = language === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleLanguageChange(code)}
                  aria-pressed={isSelected}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                    isSelected
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  } ${meta.scriptClass}`}
                >
                  {meta.nativeLabel}
                </button>
              );
            })}
          </div>

          {/* Example sentence selector */}
          <div className="flex items-center gap-2 min-w-0">
            <label htmlFor="example-select" className="text-xs font-medium text-[#6B7280] whitespace-nowrap shrink-0">
              Example
            </label>
            <select
              id="example-select"
              value={selectedExampleId}
              onChange={(e) => handleSelectExample(e.target.value)}
              className="h-9 min-w-0 w-full sm:w-auto sm:min-w-[240px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-xs text-[#111827] focus:border-[#0F5C6E] focus:outline-none"
            >
              <option value="">Choose a sample sentence...</option>
              {languageExamples.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.label} â€” {ex.text}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="isl-input-text" className="sr-only">
            Sentence or phrase in {langMeta.label} to translate to ISL
          </label>
          <textarea
            id="isl-input-text"
            rows={1}
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              setSelectedExampleId('');
              if (validationError) setValidationError(null);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void runTranslation(inputText, language);
              }
            }}
            placeholder={langMeta.placeholder}
            className={`w-full min-h-[46px] resize-y rounded-lg border border-[#D0D5DD] bg-[#FCFDFF] px-4 py-2.5 text-[15px] leading-relaxed text-[#111827] placeholder:text-[#6B7280] focus:border-[#0F5C6E] focus:bg-white focus:outline-none ${langMeta.scriptClass}`}
          />

          {validationError && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs font-medium text-[#B91C1C]"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-[#6B7280]">
              {result.isMixedLanguage
                ? `Mixed scripts detected: ${result.detectedLanguages.map((l) => l.toUpperCase()).join(' + ')}`
                : 'Supports mixed English, Hindi, and Kannada words in one sentence.'}
            </div>

            <div className="flex items-center gap-2">
              {inputText.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearInput}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3.5 text-xs font-medium text-[#4B5563] hover:bg-[#F0F2F5] hover:text-[#111827] transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}

              <button
                type="submit"
                disabled={isTranslating}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0F5C6E] px-5 text-sm font-medium text-white hover:bg-[#0B4654] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{isTranslating ? 'Translating...' : 'Translate to ISL'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Speech-to-ISL & separate Text-to-Speech controls */}
        <SpeechPanel
          language={language}
          speechSupported={speech.isSupported}
          speechStatus={speech.status}
          activeLocale={speech.activeLocale}
          interimTranscript={speech.interimTranscript}
          finalTranscript={speech.finalTranscript}
          onChangeTranscript={speech.setFinalTranscript}
          speechError={speech.error}
          onStartSpeech={speech.startListening}
          onStopSpeech={speech.stopListening}
          onClearSpeech={speech.clearTranscript}
          onApplyAndTranslate={handleApplySpeechTranscript}
          ttsSupported={tts.isSupported}
          isSpeaking={tts.isSpeaking}
          hasVoiceForLanguage={tts.hasVoiceForLanguage}
          matchedVoiceName={tts.matchedVoiceName}
          ttsNotice={tts.notice}
          onSpeakText={() => tts.speak(inputText || speech.finalTranscript)}
          onStopSpeaking={tts.stop}
        />
      </form>

      {/* Main 2-Zone Sandbox: Interactive Sign Stage + Inspector Deck */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_390px] gap-5 items-start">
        <div className="min-w-0">
          <SignStage
            sequence={result.sequence}
            currentIndex={activeIndex}
            isPlaying={isPlaying}
            playbackMode={playbackMode}
            speed={speed}
            repeatNonce={repeatNonce}
            originalText={result.originalText}
            nonManualCues={result.nonManualCues}
            verifiedFingerspellingAvailable={result.verifiedFingerspellingAvailable}
            onMediaEnded={handleMediaEnded}
            onTogglePlay={handleTogglePlay}
            onPrev={handlePrev}
            onNext={handleNext}
            onRepeatSign={handleRepeatSign}
            onReplaySentence={handleReplaySentence}
            onSelectIndex={handleSelectIndex}
            onChangeMode={setPlaybackMode}
            onChangeSpeed={setSpeed}
          />
        </div>

        <div className="min-w-0">
          <InspectorDeck
            result={result}
            activeIndex={activeIndex}
            onSelectIndex={handleSelectIndex}
          />
        </div>
      </div>
    </div>
  );
}
