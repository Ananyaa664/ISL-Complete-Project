import { useState } from "react";
import {
  BookOpenCheck,
  Camera,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  MessageSquare,
  Type,
  XCircle,
} from "lucide-react";
import Card from "../../components/ui/Card.jsx";
import Badge from "../../components/ui/Badge.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import MediaStage from "../../components/ui/MediaStage.jsx";
import WebcamPanel from "../../components/ui/WebcamPanel.jsx";

const LEARNING_CATEGORIES = [
  {
    id: "alphabets",
    label: "Alphabets",
    description: "Finger-spelling A–Z handshapes and orientation",
    icon: Type,
  },
  {
    id: "basic-words",
    label: "Basic Words",
    description: "Everyday greetings, numbers, and common nouns",
    icon: BookOpenCheck,
  },
  {
    id: "sentences",
    label: "Sentences",
    description: "Short conversational phrases and ISL grammar flow",
    icon: MessageSquare,
  },
];

export default function LearningPage() {
  const [activeCategory, setActiveCategory] = useState("alphabets");

  const currentCategory =
    LEARNING_CATEGORIES.find((item) => item.id === activeCategory) ||
    LEARNING_CATEGORIES[0];

  return (
    <div className="space-y-6">
      {/* Category selector bar */}
      <Card noPadding>
        <div
          role="tablist"
          aria-label="ISL learning categories"
          className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0"
        >
          {LEARNING_CATEGORIES.map(({ id, label, description, icon: Icon }) => {
            const isSelected = activeCategory === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => setActiveCategory(id)}
                className={`flex items-start gap-3.5 px-5 py-4 text-left transition-all cursor-pointer ${
                  isSelected
                    ? "bg-gradient-to-br from-indigo-50/90 to-violet-50/60 text-indigo-900"
                    : "bg-white text-slate-600 hover:bg-slate-50/80"
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    isSelected
                      ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{label}</span>
                    {isSelected && <Badge variant="primary">Selected</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Main split workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Learning Content Display */}
        <div className="xl:col-span-6 flex flex-col gap-6">
          <Card
            title={`${currentCategory.label} — Lesson Content`}
            subtitle={currentCategory.description}
            icon={GraduationCap}
            action={<Badge variant="neutral">0 lessons loaded</Badge>}
          >
            <MediaStage
              type="video"
              emptyTitle={`No ${currentCategory.label.toLowerCase()} lessons loaded`}
              emptyDescription="Lesson cards and verified ISL demonstration videos will appear here once connected to GET /api/learning/lessons on the Flask backend."
              aspectClass="aspect-video"
            />

            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/60">
              <EmptyState
                compact
                icon={currentCategory.icon}
                title={`Waiting for ${currentCategory.label.toLowerCase()} curriculum`}
                description="Select lessons, step-by-step handshape guidance, and practice prompts will populate this area once backend content is added."
              />
            </div>
          </Card>
        </div>

        {/* Webcam Practice & Feedback */}
        <div className="xl:col-span-6 flex flex-col gap-6">
          <Card
            title="Webcam Practice Area"
            subtitle="Preview your hand posture alongside the active lesson"
            icon={Camera}
            action={<Badge variant="neutral">Practice Mode Idle</Badge>}
          >
            <WebcamPanel
              title="ISL practice webcam feed"
              idleTitle="Practice camera is off"
              idleDescription="Enable your webcam to practice hand positioning. Automated correctness checking will activate once the Flask evaluation model is connected."
              activeStatusLabel="Evaluation model not connected"
            />
          </Card>

          <Card
            title="Practice Feedback"
            subtitle="Real-time correct or incorrect evaluation returned for your signed attempt"
            icon={HelpCircle}
            action={<Badge variant="neutral">No attempt yet</Badge>}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200/60 bg-emerald-50/40 p-3.5 opacity-70">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold text-emerald-800">
                    Correct Sign
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-700/80">
                    Appears when your attempt matches the target lesson sign.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-rose-200/60 bg-rose-50/40 p-3.5 opacity-70">
                <XCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold text-rose-800">
                    Needs Adjustment
                  </p>
                  <p className="mt-0.5 text-[11px] text-rose-700/80">
                    Appears with guidance when the backend detects a mismatch.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
              No practice evaluation is currently active. Feedback is never
              simulated — it will connect to{" "}
              <code>POST /api/learning/evaluate</code>.
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
