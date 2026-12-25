import { useCallback, useEffect, useState } from 'react';
import { LANGUAGE_META, type SupportedLanguage } from '../text-to-isl/types';
import { findStrictVoice } from './voiceSelection';

export function useTextToSpeech(language: SupportedLanguage) {
  const [isSupported] = useState<boolean>(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupported) {
      setVoicesLoaded(true);
      return;
    }

    const loadVoices = () => {
      try {
        const list = window.speechSynthesis.getVoices();
        setVoices(list);
        if (list.length > 0) setVoicesLoaded(true);
      } catch {
        setVoices([]);
        setVoicesLoaded(true);
      }
    };

    loadVoices();
    const timer = setTimeout(() => setVoicesLoaded(true), 400);
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      clearTimeout(timer);
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [isSupported]);

  useEffect(() => {
    setNotice(null);
    if (isSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    setIsSpeaking(false);
  }, [isSupported, language]);

  const stop = useCallback(() => {
    if (!isSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
    setIsSpeaking(false);
  }, [isSupported]);

  const speak = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      setNotice(null);

      if (!cleaned) {
        setNotice('Enter or capture text first before reading aloud.');
        return;
      }

      if (!isSupported) {
        setNotice('Text-to-speech is not supported in this browser.');
        return;
      }

      const langMeta = LANGUAGE_META[language];
      const available = voices.length > 0 ? voices : window.speechSynthesis.getVoices();
      const match = findStrictVoice(available, language);

      // Strict language guarantee: NEVER fall back to an English or unrelated voice
      // when the requested Kannada, Hindi, or English voice is unavailable.
      if (!match.voice) {
        setIsSpeaking(false);
        if (available.length === 0) {
          setNotice(
            `No speech synthesis voices are installed in this browser/device for ${langMeta.label} (${langMeta.speechLocale}). Playback was blocked instead of using a fallback voice.`,
          );
        } else {
          setNotice(
            `No ${langMeta.label} (${langMeta.speechLocale}) voice is installed on this device. Install a ${langMeta.label} OS/browser voice pack to enable spoken output — audio was not played with an English voice.`,
          );
        }
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.lang = match.matchedLocale ?? langMeta.speechLocale;
        utterance.voice = match.voice;
        utterance.rate = 0.95;

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => {
          setIsSpeaking(false);
          setNotice(
            `Could not play spoken ${langMeta.label} (${langMeta.speechLocale}) audio in this browser.`,
          );
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        setNotice(`Unable to start ${langMeta.label} speech synthesis in this environment.`);
      }
    },
    [isSupported, language, voices],
  );

  const voiceMatch = findStrictVoice(voices, language);

  return {
    isSupported,
    voicesLoaded,
    isSpeaking,
    hasVoiceForLanguage: voiceMatch.voice !== null,
    matchedVoiceName: voiceMatch.voice?.name ?? null,
    matchedVoiceLocale: voiceMatch.matchedLocale,
    totalInstalledVoices: voices.length,
    notice,
    speak,
    stop,
    clearNotice: () => setNotice(null),
  };
}
