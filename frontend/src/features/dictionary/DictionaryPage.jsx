import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Film,
  Hand,
  Image as ImageIcon,
  ImageOff,
  Search,
  X,
} from "lucide-react";
import Card from "../../components/ui/Card.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import ErrorState from "../../components/ui/ErrorState.jsx";
import LoadingState from "../../components/ui/LoadingState.jsx";
import MediaStage from "../../components/ui/MediaStage.jsx";
import { fetchDictionaryEntries } from "../../api/dictionary.js";
import { ALPHABET_LETTERS } from "../../utils/languages.js";

const DICTIONARY_CATEGORIES = [
  { id: "all", label: "All Signs" },
  { id: "alphabet", label: "Alphabets" },
  { id: "number", label: "Numbers" },
  { id: "word", label: "Words" },
];

export default function DictionaryPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [selectedLetter, setSelectedLetter] = useState(null);
  const [mediaMode, setMediaMode] = useState("image"); // "image" | "video"

  const [entriesState, setEntriesState] = useState({
    loading: true,
    error: null,
    entries: [],
    counts: { all: 0, alphabet: 0, word: 0 },
    source: "",
  });
  const [selectedId, setSelectedId] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);

  // Light debounce for free-text search while letter/category pills stay immediate
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 150);
    return () => window.clearTimeout(handle);
  }, [searchQuery]);

  const loadEntries = useCallback(
    async (signal) => {
      setEntriesState((prev) => ({ ...prev, loading: true, error: null }));
      try {
        const data = await fetchDictionaryEntries(
          {
            query: debouncedQuery.trim(),
            category,
            letter: selectedLetter,
          },
          signal
        );
        const list = Array.isArray(data?.entries) ? data.entries : [];
        setEntriesState({
          loading: false,
          error: null,
          entries: list,
          counts: data?.counts || {
            all: list.length,
            alphabet: 0,
            number: 0,
            word: 0,
          },
          source: data?.source || "",
        });
        setSelectedId((prevId) => {
          if (prevId && list.some((item) => item.id === prevId)) {
            return prevId;
          }
          return list[0]?.id || null;
        });
      } catch (err) {
        if (err.name === "AbortError") return;
        setEntriesState((prev) => ({
          ...prev,
          loading: false,
          error: err.message || "Unable to load dictionary entries from Flask.",
        }));
      }
    },
    [debouncedQuery, category, selectedLetter]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadEntries(controller.signal);
    return () => controller.abort();
  }, [loadEntries, reloadToken]);

  const hasFilters = Boolean(
    searchQuery.trim() || category !== "all" || selectedLetter
  );

  const handleResetFilters = () => {
    setSearchQuery("");
    setDebouncedQuery("");
    setCategory("all");
    setSelectedLetter(null);
  };

  const selectedEntry = useMemo(
    () => entriesState.entries.find((item) => item.id === selectedId) || null,
    [entriesState.entries, selectedId]
  );

  // Auto-select the available media mode whenever the user picks a different sign
  useEffect(() => {
    if (!selectedEntry) return;
    if (selectedEntry.video_available && !selectedEntry.image_available) {
      setMediaMode("video");
    } else if (selectedEntry.image_available && !selectedEntry.video_available) {
      setMediaMode("image");
    }
  }, [selectedEntry?.id, selectedEntry?.image_available, selectedEntry?.video_available]);

  const activeMediaSrc = selectedEntry
    ? mediaMode === "image"
      ? selectedEntry.image_url
      : selectedEntry.video_url
    : null;

  let emptyMediaTitle =
    mediaMode === "video" ? "No sign video selected" : "No sign image selected";
  let emptyMediaDescription =
    "Select an entry from the list to view its verified ISL reference.";
  let emptyMediaAction = null;

  if (selectedEntry) {
    if (mediaMode === "image" && !selectedEntry.image_url) {
      emptyMediaTitle = `Image unavailable for ${selectedEntry.title}`;
      emptyMediaDescription =
        "No verified reference image is present on disk for this entry.";
    } else if (mediaMode === "video" && !selectedEntry.video_url) {
      emptyMediaTitle = `No sign video available for ${selectedEntry.title}`;
      emptyMediaDescription = selectedEntry.image_available
        ? "Verified sign videos are not added yet. Switch to Image mode to view the official ISLRTC chart illustration."
        : "No verified sign video is available for this entry yet.";
      if (selectedEntry.image_available) {
        emptyMediaAction = (
          <Button
            variant="subtle"
            size="sm"
            icon={ImageIcon}
            onClick={() => setMediaMode("image")}
          >
            View Reference Image
          </Button>
        );
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Search & Filter Card */}
      <Card
        title="Search ISL Dictionary"
        subtitle="Browse A–Z signs and search verified entries by letter, name, or handshape notes"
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
                placeholder="Search by letter (e.g. A), sign name, or handshape (e.g. palm, fist)..."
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
                const count = entriesState.counts?.[item.id];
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
                    {typeof count === "number" ? ` (${count})` : ""}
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
                      setSelectedLetter((prev) =>
                        prev === letter ? null : letter
                      )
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
                : "Verified Indian Sign Language signs"
            }
            icon={BookOpen}
            action={
              <Badge variant={entriesState.entries.length ? "primary" : "neutral"}>
                {entriesState.entries.length}{" "}
                {entriesState.entries.length === 1 ? "entry" : "entries"}
              </Badge>
            }
            className="h-full"
          >
            {entriesState.loading ? (
              <LoadingState
                label="Loading ISL dictionary..."
                detail="Fetching verified entries from /api/dictionary/entries."
              />
            ) : entriesState.error ? (
              <ErrorState
                title="Unable to load dictionary"
                message={entriesState.error}
                onRetry={() => setReloadToken((n) => n + 1)}
                retryLabel="Retry"
                compact
              />
            ) : entriesState.entries.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title={
                  category === "word"
                    ? "No word signs loaded yet"
                    : "No matching signs found"
                }
                description={
                  category === "word"
                    ? `Currently only the ${entriesState.counts?.alphabet || 26} alphabet signs (A–Z) and ${entriesState.counts?.number || 10} number signs (0–9) are available. Word entries have not been added yet.`
                    : "No dictionary signs matched your current search or filter criteria."
                }
                action={
                  hasFilters ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleResetFilters}
                    >
                      Clear filters
                    </Button>
                  ) : null
                }
              />
            ) : (
              <ul
                aria-label="Dictionary signs list"
                className="max-h-[540px] space-y-2 overflow-y-auto pr-1"
              >
                {entriesState.entries.map((entry) => {
                  const isActive = entry.id === selectedEntry?.id;
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(entry.id)}
                        aria-current={isActive ? "true" : undefined}
                        className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                          isActive
                            ? "border-indigo-300 bg-gradient-to-r from-indigo-50/90 to-violet-50/60 ring-1 ring-indigo-200"
                            : "border-slate-200/80 bg-white hover:border-indigo-200 hover:bg-slate-50/70"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                              isActive
                                ? "bg-indigo-600 text-white shadow-xs"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {entry.name}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {entry.title}
                            </p>
                            <p className="truncate text-xs text-slate-500 capitalize">
                              {entry.category} · {entry.handedness}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {entry.video_available ? (
                            <Badge variant={isActive ? "primary" : "violet"}>
                              <Film className="h-3 w-3" aria-hidden="true" />
                              Video
                            </Badge>
                          ) : entry.image_available ? (
                            <Badge variant={isActive ? "primary" : "success"}>
                              <ImageIcon className="h-3 w-3" aria-hidden="true" />
                              Image
                            </Badge>
                          ) : (
                            <Badge variant="warning">
                              <ImageOff className="h-3 w-3" aria-hidden="true" />
                              Pending
                            </Badge>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        {/* Selected Sign Preview & Meaning */}
        <div className="xl:col-span-7 flex flex-col gap-6">
          <Card
            title={
              selectedEntry
                ? `${selectedEntry.title} — Reference ${
                    mediaMode === "video" ? "Video" : "Image"
                  }`
                : "Sign Image / Video Display"
            }
            subtitle={
              selectedEntry
                ? selectedEntry.category === "word"
                  ? `CC BY-SA 4.0 reference video for '${selectedEntry.name}'`
                  : `Official ISLRTC illustration for '${selectedEntry.name}'`
                : "Visual demonstration for the selected dictionary sign"
            }
            icon={mediaMode === "video" ? Film : ImageIcon}
            action={
              <div className="flex items-center gap-2">
                {selectedEntry?.verified && (
                  <Badge variant="success" className="hidden sm:inline-flex">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    {selectedEntry.category === "word"
                      ? "CC BY-SA 4.0"
                      : "ISLRTC Chart"}
                  </Badge>
                )}
                <div
                  role="group"
                  aria-label="Media display mode"
                  className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                >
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
                </div>
              </div>
            }
          >
            <MediaStage
              type={mediaMode}
              src={activeMediaSrc}
              alt={
                selectedEntry
                  ? selectedEntry.category === "word"
                    ? `ISL reference video for ${selectedEntry.title}`
                    : `ISLRTC Indian Sign Language illustration for ${selectedEntry.title}`
                  : "ISL sign demonstration"
              }
              emptyTitle={emptyMediaTitle}
              emptyDescription={emptyMediaDescription}
              emptyAction={emptyMediaAction}
              aspectClass="aspect-video"
            />
          </Card>

          <Card
            title="Meaning & Description"
            subtitle="Definition, handedness, handshape description, and verified source"
            action={
              selectedEntry ? (
                <Badge variant="primary">
                  <Hand className="h-3 w-3" aria-hidden="true" />
                  {selectedEntry.handedness}
                </Badge>
              ) : null
            }
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Meaning
                </p>
                {selectedEntry ? (
                  <p className="mt-2 text-sm font-medium text-slate-800">
                    {selectedEntry.meaning}
                  </p>
                ) : (
                  <>
                    <p className="mt-2 text-sm text-slate-500">—</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Select a dictionary entry to view its meaning.
                    </p>
                  </>
                )}
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Category &amp; Handedness
                </p>
                {selectedEntry ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant="primary" className="capitalize">
                      {selectedEntry.category}
                    </Badge>
                    <Badge variant="violet" className="capitalize">
                      {selectedEntry.handedness}
                    </Badge>
                  </div>
                ) : (
                  <>
                    <p className="mt-2 text-sm text-slate-500">—</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Alphabet, number, or word classification appears here.
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Handshape Description
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                {selectedEntry
                  ? selectedEntry.description
                  : "Handshape instructions and visual description will display here when an entry is selected."}
              </p>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Source
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {selectedEntry?.source ||
                  entriesState.source ||
                  "No entry selected."}
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
