import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  Camera,
  Languages,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import Card from "../../components/ui/Card.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import LanguageSelect from "../../components/ui/LanguageSelect.jsx";
import WebcamPanel from "../../components/ui/WebcamPanel.jsx";
import { SUPPORTED_LANGUAGES } from "../../utils/languages.js";

export default function RecognitionPage() {
  const [targetLanguage, setTargetLanguage] = useState("hi");
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [speechNotice, setSpeechNotice] = useState(null);

  const selectedLanguage =
    SUPPORTED_LANGUAGES.find((lang) => lang.code === targetLanguage) ||
    SUPPORTED_LANGUAGES[0];

  const speechSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const handleSpeak = () => {
    setSpeechNotice(
      "No recognized text is available to read aloud yet. Connect the Flask recognition endpoint to enable live speech output."
    );
  };

  const handleStopSpeech = () => {
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeechNotice(null);
  };

  return (
    <div className="space-y-6">
      {/* Main responsive grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Live Webcam Column */}
        <div className="xl:col-span-7 flex flex-col gap-6">
          <Card
            title="Live Webcam Feed"
            subtitle="Preview your camera input ready for real-time ISL landmark detection"
            icon={Camera}
            action={<Badge variant="neutral">Awaiting ML Model</Badge>}
          >
            <WebcamPanel
              title="ISL recognition webcam feed"
              idleTitle="Camera preview is off"
              idleDescription="Click Enable Camera to verify your webcam framing and lighting. Live sign recognition will activate once connected to the Flask ML backend."
              activeStatusLabel="Recognition model not connected"
            />
          </Card>

          {/* Recognized Sign & English Translation */}
          <Card
            title="Recognised Sign & Translation"
            subtitle="Detected sign gloss, English sentence, and selected language translation"
            icon={Languages}
            action={<Badge variant="neutral">No input yet</Badge>}
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  English Translation
                </p>
                <div className="mt-3 min-h-[88px] flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white px-3 py-4 text-center">
                  <p className="text-xs text-slate-500">
                    Waiting for live Flask recognition output. No placeholder
                    text is simulated.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  {selectedLanguage.label} Output
                </p>
                <div className="mt-3 min-h-[88px] flex items-center justify-center rounded-lg border border-dashed border-indigo-200/80 bg-white px-3 py-4 text-center">
                  <p className="text-xs text-slate-500">
                    Translated output in {selectedLanguage.label} will appear
                    here once recognition and translation endpoints are active.
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Right Controls & Telemetry Column */}
        <div className="xl:col-span-5 flex flex-col gap-6">
          {/* Emergency Alert Status */}
          <Card
            title="Emergency Alert Status"
            subtitle="Monitors for urgent ISL help/emergency signs once model is active"
            icon={ShieldAlert}
            action={
              <Badge variant="neutral" dot>
                Standby
              </Badge>
            }
          >
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-200/70 text-slate-600">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Alert monitoring inactive
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Emergency sign detection requires an active Flask
                    recognition pipeline. When triggered, high-priority visual
                    and audio alerts will appear in this panel.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium text-slate-600">Recent alerts</span>
                <span>0 events</span>
              </div>
              <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                No emergency alerts recorded in this session.
              </p>
            </div>
          </Card>

          {/* Confidence Display */}
          <Card
            title="Confidence Score"
            subtitle="Prediction certainty returned by the recognition model"
            icon={Activity}
          >
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                —
              </span>
              <Badge variant="neutral">Awaiting inference</Badge>
            </div>

            <div
              className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={0}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Recognition confidence score"
            >
              <div className="h-full w-0 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300" />
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
              <span>0%</span>
              <span>Threshold: set by backend</span>
              <span>100%</span>
            </div>

            <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
              Confidence percentages are never estimated on the client. Real
              scores will stream here from <code>/api/recognition/predict</code>.
            </p>
          </Card>

          {/* Language & Speech Controls */}
          <Card
            title="Language & Speech Controls"
            subtitle="Choose translation language and configure text-to-speech playback"
            icon={Volume2}
          >
            <div className="space-y-4">
              <LanguageSelect
                id="recognition-language"
                label="Translation & speech language"
                value={targetLanguage}
                onChange={setTargetLanguage}
              />

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  {autoSpeak ? (
                    <Volume2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-slate-700">
                      Auto-speak results
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Speak new translations automatically
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSpeak}
                  onClick={() => setAutoSpeak((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                    autoSpeak ? "bg-indigo-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                      autoSpeak ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="speech-rate" className="font-medium text-slate-600">
                    Speech rate
                  </label>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {speechRate.toFixed(1)}×
                  </span>
                </div>
                <input
                  id="speech-rate"
                  type="range"
                  min="0.6"
                  max="1.6"
                  step="0.1"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="primary" size="sm" icon={Volume2} onClick={handleSpeak}>
                  Speak Output
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Square}
                  onClick={handleStopSpeech}
                >
                  Stop
                </Button>
              </div>

              {speechNotice && (
                <p
                  role="status"
                  className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-800"
                >
                  {speechNotice}
                </p>
              )}

              {!speechSupported && (
                <EmptyState
                  compact
                  title="Browser speech synthesis unavailable"
                  description="Use a modern browser or backend TTS once connected."
                />
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
