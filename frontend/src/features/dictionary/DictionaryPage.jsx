import { useState } from "react";
import { BookOpen, Film, Image as ImageIcon, Search, X } from "lucide-react";
import Card from "../../components/ui/Card.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import MediaStage from "../../components/ui/MediaStage.jsx";
import { ALPHABET_LETTERS } from "../../utils/languages.js";

const DICTIONARY_CATEGORIES = [
  { id: "all", label: "All Signs" },
  { id: "alphabet", label: "Alphabets" },
  { id: "word", label: "Words" },
];

export default function DictionaryPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [selectedLetter, setSelectedLetter] = useState(null);
  const [mediaMode, setMediaMode] = useState("video"); // "video" | "image"

  const hasFilters = Boolean(
    searchQuery.trim() || category !== "all" || selectedLetter
  );

  const handleResetFilters = () => {
    setSearchQuery("");
    setCategory("all");
    setSelectedLetter(null);
  };

  return (
    <div className="space-y-6">
      {/* Search & Filter Card */}
      <Card
        title="Search ISL Dictionary"
        subtitle="Filter verified signs by keyword, category, or starting alphabet letter"
        icon={Search}
        action={
          hasFilters ? (
            <Button
              variant="ghost"
              size="sm"
              icon={X}
              onClick={handleResetFilters}
            >
              Reset filters
            </Button>
          ) : null
        }
      >
        <div className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            {/* Search input */}
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search signs by English word or meaning..."
                aria-label="Search ISL dictionary"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-10 text-sm text-slate-800 placeholder:text-slate-400 shadow-xs transition-colors hover:border-slate-300 focus:border-indigo-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search query"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Category pills */}
            <div
              role="group"
              aria-label="Dictionary category filter"
              className="flex shrink-0 items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50 p-1"
            >
              {DICTIONARY_CATEGORIES.map((item) => {
                const isActive = category === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategory(item.id)}
                    aria-pressed={isActive}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200/80"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* A-Z Letter Quick Filter */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Browse by Letter
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ALPHABET_LETTERS.map((letter) => {
                const isSelected = selectedLetter === letter;
                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() =>
                      setSelectedLetter((prev) => (prev === letter ? null : letter))
                    }
                    aria-pressed={isSelected}
                    className={`h-8 w-8 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs"
                        : "border border-slate-200/80 bg-white text-slate-600 hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700"
                    }`}
                  >
                    {letter}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      {/* Results & Detail Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Entry list */}
        <div className="xl:col-span-5">
          <Card
            title="Dictionary Entries"
            subtitle={
              hasFilters
                ? `Filtered: ${[
                    category !== "all" ? category : null,
                    selectedLetter ? `Letter ${selectedLetter}` : null,
                    searchQuery.trim() ? `"${searchQuery.trim()}"` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}`
                : "All indexed Indian Sign Language signs"
            }
            icon={BookOpen}
            action={<Badge variant="neutral">0 entries</Badge>}
            className="h-full"
          >
            <EmptyState
              icon={BookOpen}
              title={
                hasFilters
                  ? "No matching signs loaded yet"
                  : "Dictionary catalog not loaded"
              }
              description="Verified ISL alphabet and word entries will be fetched from GET /api/dictionary/entries once the Flask dictionary backend is ready."
              action={
                hasFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Clear filters
                  </Button>
                ) : null
              }
            />
          </Card>
        </div>

        {/* Selected Sign Preview & Meaning */}
        <div className="xl:col-span-7 flex flex-col gap-6">
          <Card
            title="Sign Image / Video Display"
            subtitle="Visual demonstration for the selected dictionary sign"
            icon={mediaMode === "video" ? Film : ImageIcon}
            action={
              <div
                role="group"
                aria-label="Media display mode"
                className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setMediaMode("video")}
                  aria-pressed={mediaMode === "video"}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    mediaMode === "video"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  Video
                </button>
                <button
                  type="button"
                  onClick={() => setMediaMode("image")}
                  aria-pressed={mediaMode === "image"}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    mediaMode === "image"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Image
                </button>
              </div>
            }
          >
            <MediaStage
              type={mediaMode}
              emptyTitle={
                mediaMode === "video"
                  ? "No sign video selected"
                  : "No sign image selected"
              }
              emptyDescription="Select an entry once the Flask dictionary API is populated. Random sign images or unrelated clips are never displayed."
              aspectClass="aspect-video"
            />
          </Card>

          <Card
            title="Meaning & Description"
            subtitle="Definition, usage notes, and handshape explanation for the selected sign"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Meaning
                </p>
                <p className="mt-2 text-sm text-slate-500">—</p>
                <p className="mt-1 text-xs text-slate-400">
                  Select a verified dictionary entry to view its meaning.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Category
                </p>
                <p className="mt-2 text-sm text-slate-500">—</p>
                <p className="mt-1 text-xs text-slate-400">
                  Alphabet or word classification appears here.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Description &amp; Usage Notes
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Handshape instructions, movement details, and example usage will
                display here once connected to the Flask dictionary dataset.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
