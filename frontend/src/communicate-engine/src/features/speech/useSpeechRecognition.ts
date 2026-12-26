import { useCallback, useEffect, useRef, useState } from 'react';
import { LANGUAGE_META, type SupportedLanguage } from '../text-to-isl/types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function mapSpeechError(errorCode: string, locale: string, languageLabel: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow microphone access in your browser site settings and try again.';
    case 'audio-capture':
      return 'No microphone was detected on this device. Connect a microphone or type your sentence directly.';
    case 'no-speech':
      return `No ${languageLabel} speech was detected. Speak clearly near your microphone and try again.`;
    case 'language-not-supported':
      return `${languageLabel} (${locale}) speech recognition is not supported by this browser's speech engine. Try Chrome/Edge or enter ${languageLabel} text directly.`;
    case 'network': {
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (isOffline) {
        return `You appear to be offline. Speech recognition for ${languageLabel} (${locale}) requires an internet connection — reconnect or type your sentence directly.`;
      }
      return `The browser's ${languageLabel} (${locale}) speech service could not be reached (this can happen in restricted networks, firewalls, or embedded frames). You can keep typing your sentence manually.`;
    }
    case 'aborted':
      return 'Listening was stopped before speech finished.';
    default:
      return `${languageLabel} speech recognition encountered an issue (${errorCode}). You can continue typing your sentence manually.`;
  }
}

export type SpeechStatus = 'idle' | 'requesting' | 'listening' | 'error';

export function useSpeechRecognition(language: SupportedLanguage) {
  const [isSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [activeLocale, setActiveLocale] = useState<string>(LANGUAGE_META[language].speechLocale);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const manualStopRef = useRef(false);
  const sessionPrefixRef = useRef('');

  const cleanup = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore teardown errors from already-ended sessions
      }
      recognitionRef.current = null;
    }
  }, []);

  // Reset stale errors and active session when user switches language (e.g. en -> kn)
  useEffect(() => {
    const nextLocale = LANGUAGE_META[language].speechLocale;
    if (recognitionRef.current) {
      manualStopRef.current = true;
      cleanup();
    }
    setActiveLocale(nextLocale);
    setInterimTranscript('');
    setError(null);
    setStatus('idle');
  }, [cleanup, language]);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        cleanup();
      }
    }
    setInterimTranscript('');
    setStatus((prev) => (prev === 'error' ? prev : 'idle'));
  }, [cleanup]);

  const startListening = useCallback(async () => {
    setError(null);
    setInterimTranscript('');
    manualStopRef.current = false;

    const langMeta = LANGUAGE_META[language];
    const locale = langMeta.speechLocale;
    setActiveLocale(locale);

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setStatus('error');
      setError(
        `Speech recognition (${locale}) is not supported in this browser. Try Chrome or Edge on desktop/Android, or enter ${langMeta.label} text manually above.`,
      );
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('error');
      setError(mapSpeechError('network', locale, langMeta.label));
      return;
    }

    setStatus('requesting');

    // Request microphone permission explicitly so denied/missing mic produces clear feedback
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of stream.getTracks()) {
          track.stop();
        }
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('error');
          setError(mapSpeechError('not-allowed', locale, langMeta.label));
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setStatus('error');
          setError(mapSpeechError('audio-capture', locale, langMeta.label));
        } else {
          setStatus('error');
          setError(
            'Unable to access microphone. Verify browser permissions or continue typing your sentence manually.',
          );
        }
        return;
      }
    }

    cleanup();
    sessionPrefixRef.current = finalTranscript.trim();

    try {
      const recognition = new Ctor();
      recognition.lang = locale;
      // continuous=true with full result reconstruction prevents duplicate Indic tokens on Chrome
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setStatus('listening');
      };

      recognition.onresult = (event) => {
        const committedChunks: string[] = [];
        const interimChunks: string[] = [];

        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i];
          const text = item[0]?.transcript?.trim() ?? '';
          if (!text) continue;
          if (item.isFinal) {
            committedChunks.push(text);
          } else {
            interimChunks.push(text);
          }
        }

        const sessionFinal = committedChunks.join(' ').trim();
        const combined = [sessionPrefixRef.current, sessionFinal].filter(Boolean).join(' ');
        setFinalTranscript(combined);
        setInterimTranscript(interimChunks.join(' ').trim());
      };

      recognition.onerror = (event) => {
        if (manualStopRef.current && event.error === 'aborted') {
          setStatus('idle');
          return;
        }
        setStatus('error');
        setError(mapSpeechError(event.error, locale, langMeta.label));
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setInterimTranscript('');
        setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setStatus('error');
      setError(
        `Could not start ${langMeta.label} (${locale}) speech recognition in this environment. You can type directly instead.`,
      );
    }
  }, [cleanup, finalTranscript, language]);

  const clearTranscript = useCallback(() => {
    sessionPrefixRef.current = '';
    setFinalTranscript('');
    setInterimTranscript('');
    setError(null);
    if (status === 'error') {
      setStatus('idle');
    }
  }, [status]);

  return {
    isSupported,
    status,
    activeLocale,
    interimTranscript,
    finalTranscript,
    setFinalTranscript,
    error,
    startListening,
    stopListening,
    clearTranscript,
  };
}
