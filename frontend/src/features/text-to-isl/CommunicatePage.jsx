import { useState } from "react";
import {
  Film,
  MessageSquareText,
  Mic,
  MicOff,
  RotateCcw,
  Send,
} from "lucide-react";
import Card from "../../components/ui/Card.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import ErrorState from "../../components/ui/ErrorState.jsx";
import LanguageSelect from "../../components/ui/LanguageSelect.jsx";
import MediaStage from "../../components/ui/MediaStage.jsx";
import { convertTextToIsl } from "../../api/communicate.js";
import { SUPPORTED_LANGUAGES } from "../../utils/languages.js";

const MAX_LENGTH = 500;

export default function CommunicatePage() {
  const [text, setText] = useState("");
  const [language, setLanguage] = useState("en");
  const [voiceState, setVoiceState] = useState("idle"); // "idle" | "notice"
  const [voiceMessage, setVoiceMessage] = useState(null);

  const [submitState, setSubmitState] = useState({
    loading: false,
    error: null,
    videoUrl: null,
    glossTokens: [],
  });

  const selectedLanguage =
    SUPPORTED_LANGUAGES.find((lang) => lang.code === language) ||
    SUPPORTED_LANGUAGES[0];

  const speechRecAvailable =
    typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  const handleVoiceToggle = () => {
    if (voiceState === "notice") {
      setVoiceState("idle");
      setVoiceMessage(null);
      return;
    }

    setVoiceState("notice");
    setVoiceMessage(
      speechRecAvailable
        ? "Voice-to-text capture will connect once the Flask speech pipeline is configured. Type your message directly in the meantime."
        : "Your browser does not expose SpeechRecognition. Server-side speech transcription will be available after the Flask speech module is implemented."
    );
  };

  const handleConvert = async (event) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    setSubmitState({
      loading: true,
      error: null,
      videoUrl: null,
      glossTokens: [],
    });

    try {
      const data = await convertTextToIsl({ text: trimmed, language });
      setSubmitState({
        loading: false,
        error: null,
        videoUrl: data?.video_url || null,
        glossTokens: Array.isArray(data?.gloss_tokens) ? data.gloss_tokens : [],
      });
    } catch (error) {
      const message =
        error.status === 404
          ? "The Flask text-to-ISL endpoint (/api/text-to-isl/convert) is not implemented yet. Your UI request is wired and ready."
          : error.message ||
            "Unable to reach the Flask backend. Ensure the backend server is running.";

      setSubmitState({
        loading: false,
        error: message,
        videoUrl: null,
        glossTokens: [],
      });
    }
  };

  const handleClear = () => {
    setText("");
    setVoiceState("idle");
    setVoiceMessage(null);
    setSubmitState({
      loading: false,
      error: null,
      videoUrl: null,
      glossTokens: [],
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Input Column */}
      <div className="xl:col-span-5 flex flex-col gap-6">
        <Card
          title="Compose Message"
          subtitle="Enter text or prepare speech input to translate into ISL signs"
          icon={MessageSquareText}
        >
          <form onSubmit={handleConvert} className="space-y-4">
            <LanguageSelect
              id="communicate-language"
              label="Input language"
              value={language}
              onChange={setLanguage}
            />

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="isl-message-input"
                  className="text-xs font-medium text-slate-600"
                >
                  Message text ({selectedLanguage.label})
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {text.length}/{MAX_LENGTH}
                </span>
              </div>
              <textarea
                id="isl-message-input"
                rows={5}
                maxLength={MAX_LENGTH}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Type a phrase in ${selectedLanguage.label} to convert into ISL...`}
                className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 shadow-xs transition-colors hover:border-slate-300 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {/* Speech input control */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-600">
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Speech input
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Microphone-to-text transcription
                    </p>
                  </div>
                </div>
                <Button
                  variant={voiceState === "notice" ? "subtle" : "secondary"}
                  size="sm"
                  icon={voiceState === "notice" ? MicOff : Mic}
                  onClick={handleVoiceToggle}
                >
                  {voiceState === "notice" ? "Dismiss" : "Voice Input"}
                </Button>
              </div>
              {voiceMessage && (
                <p
                  role="status"
                  className="mt-3 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-xs leading-relaxed text-slate-600"
                >
                  {voiceMessage}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                type="submit"
                variant="primary"
                icon={Send}
                disabled={!text.trim() || submitState.loading}
                className="flex-1 min-w-[160px]"
              >
                {submitState.loading ? "Sending..." : "Convert to ISL"}
              </Button>
              <Button
                variant="secondary"
                icon={RotateCcw}
                onClick={handleClear}
                disabled={!text && !submitState.error && !submitState.videoUrl}
              >
                Clear
              </Button>
            </div>
          </form>
        </Card>

        {/* Gloss / Sequence Area */}
        <Card
          title="ISL Gloss Sequence"
          subtitle="Structured sign token sequence returned by the backend"
          action={
            <Badge variant={submitState.glossTokens.length ? "primary" : "neutral"}>
              {submitState.glossTokens.length} tokens
            </Badge>
          }
        >
          {submitState.glossTokens.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {submitState.glossTokens.map((token, idx) => (
                <Badge key={`${token}-${idx}`} variant="primary">
                  {token}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
              No gloss sequence generated yet. When the Flask text-to-ISL API is
              implemented, ordered sign tokens will be listed here.
            </p>
          )}
        </Card>
      </div>

      {/* Sign Video Output Column */}
      <div className="xl:col-span-7 flex flex-col gap-6">
        <Card
          title="ISL Sign Video Display"
          subtitle="Verified Indian Sign Language clip or avatar playback area"
          icon={Film}
          action={
            <Badge variant={submitState.videoUrl ? "success" : "neutral"}>
              {submitState.videoUrl ? "Video ready" : "No video loaded"}
            </Badge>
          }
        >
          <MediaStage
            type="video"
            src={submitState.videoUrl}
            loading={submitState.loading}
            error={null}
            emptyTitle="No ISL sign video loaded yet"
            emptyDescription="Enter a message and click Convert to ISL once the Flask text-to-ISL backend endpoint is active. Unrelated stock clips are never shown."
            aspectClass="aspect-video"
          />

          {submitState.error && (
            <div className="mt-4">
              <ErrorState
                title="Backend conversion not available yet"
                message={submitState.error}
                onRetry={() => {
                  const fakeEvent = { preventDefault: () => {} };
                  handleConvert(fakeEvent);
                }}
                retryLabel="Retry request"
                compact
              />
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 sm:col-span-2 lg:col-span-1">
              <p className="text-[11px] font-medium text-slate-500">Endpoint</p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-700 break-all">
                <code>POST /api/text-to-isl/convert</code>
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">Source Language</p>
              <p className="mt-0.5 text-xs font-semibold text-slate-700">
                {selectedLanguage.label}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-slate-500">Playback Status</p>
              <p className="mt-0.5 text-xs font-semibold text-slate-700">
                {submitState.videoUrl ? "Ready to play" : "Awaiting media"}
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
