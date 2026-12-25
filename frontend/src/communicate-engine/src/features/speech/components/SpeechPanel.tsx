import { AlertCircle, ArrowRight, Mic, MicOff, Trash2, Volume2, VolumeX } from 'lucide-react';
import { LANGUAGE_META, type SupportedLanguage } from '../../text-to-isl/types';
import type { SpeechStatus } from '../useSpeechRecognition';

interface SpeechPanelProps {
  language: SupportedLanguage;
  speechSupported: boolean;
  speechStatus: SpeechStatus;
  activeLocale: string;
  interimTranscript: string;
  finalTranscript: string;
  onChangeTranscript: (value: string) => void;
  speechError: string | null;
  onStartSpeech: () => void;
  onStopSpeech: () => void;
  onClearSpeech: () => void;
  onApplyAndTranslate: () => void;
  ttsSupported: boolean;
  isSpeaking: boolean;
  hasVoiceForLanguage: boolean;
  matchedVoiceName: string | null;
  ttsNotice: string | null;
  onSpeakText: () => void;
  onStopSpeaking: () => void;
}

export function SpeechPanel({
  language,
  speechSupported,
  speechStatus,
  activeLocale,
  interimTranscript,
  finalTranscript,
  onChangeTranscript,
  speechError,
  onStartSpeech,
  onStopSpeech,
  onClearSpeech,
  onApplyAndTranslate,
  ttsSupported,
  isSpeaking,
  hasVoiceForLanguage,
  matchedVoiceName,
  ttsNotice,
  onSpeakText,
  onStopSpeaking,
}: SpeechPanelProps) {
  const langMeta = LANGUAGE_META[language];
  const isListening = speechStatus === 'listening';
  const isRequesting = speechStatus === 'requesting';
  const hasTranscript = Boolean(finalTranscript.trim() || interimTranscript.trim());

  return (
    <div className="pt-3 border-t border-[#E4E7EC] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {!isListening ? (
            <button
              type="button"
              onClick={onStartSpeech}
              disabled={isRequesting}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F0F2F5] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Mic className="h-4 w-4 text-[#0F5C6E]" />
              <span>{isRequesting ? 'Requesting mic...' : 'Start speech'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopSpeech}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <MicOff className="h-4 w-4" />
              <span>Stop listening</span>
            </button>
          )}

          {hasTranscript && (
            <button
              type="button"
              onClick={onClearSpeech}
              aria-label="Clear captured speech transcript"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:bg-[#F0F2F5] hover:text-[#111827] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear speech</span>
            </button>
          )}

          <span className="text-xs text-[#6B7280]">
            {isListening
              ? `Listening · ${langMeta.label} (${activeLocale})`
              : speechSupported
                ? `Mic input ready · ${activeLocale}`
                : `Mic recognition unavailable · ${activeLocale}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="hidden md:inline text-xs text-[#6B7280]">
            {!ttsSupported
              ? 'TTS unsupported'
              : hasVoiceForLanguage
                ? `${langMeta.label} voice ready${matchedVoiceName ? ` (${matchedVoiceName})` : ''}`
                : `No ${langMeta.label} (${langMeta.speechLocale}) voice installed`}
          </span>

          {!isSpeaking ? (
            <button
              type="button"
              onClick={onSpeakText}
              disabled={!ttsSupported}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F0F2F5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Volume2 className="h-4 w-4 text-[#0F5C6E]" />
              <span>Read aloud</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex items-center gap-2 rounded-lg border border-[#0F5C6E] bg-[#E8F3F5] px-3 py-1.5 text-xs font-medium text-[#0F5C6E] hover:bg-[#D5E9ED] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <VolumeX className="h-4 w-4" />
              <span>Stop speech</span>
            </button>
          )}
        </div>
      </div>

      {speechError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[#F3C6C6] bg-[#FDECEC] px-3.5 py-2.5 text-xs text-[#991B1B]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{speechError}</span>
        </div>
      )}

      {ttsNotice && (
        <div
          role="status"
          data-testid="tts-notice"
          className="flex items-start gap-2.5 rounded-lg border border-[#F3D9B1] bg-[#FEF4E6] px-3.5 py-2.5 text-xs text-[#92400E]"
        >
          <Volume2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{ttsNotice}</span>
        </div>
      )}

      {(hasTranscript || isListening) && (
        <div className="rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="speech-transcript-input"
              className="text-xs font-medium text-[#374151]"
            >
              Recognized {langMeta.label} transcript ({activeLocale}) — edit before translating
            </label>
            <button
              type="button"
              onClick={onApplyAndTranslate}
              disabled={!finalTranscript.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0B4654] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Translate transcript</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <input
            id="speech-transcript-input"
            type="text"
            value={finalTranscript}
            onChange={(e) => onChangeTranscript(e.target.value)}
            placeholder={
              interimTranscript
                ? `Hearing: "${interimTranscript}"`
                : `Speak clearly in ${langMeta.label} or edit transcript here...`
            }
            className={`w-full rounded-md border border-[#D0D5DD] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#0F5C6E] focus:outline-none ${langMeta.scriptClass}`}
          />
          {interimTranscript && (
            <p className="text-xs text-[#4B5563]">
              Live preview: <span className={langMeta.scriptClass}>{interimTranscript}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
