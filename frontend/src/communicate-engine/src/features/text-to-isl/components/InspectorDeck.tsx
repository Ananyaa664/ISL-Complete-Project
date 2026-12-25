import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, VideoOff } from 'lucide-react';
import { fetchSignManifest, type ManifestSummary } from '../api';
import { getVideoPosterUrl } from './ISLSignPlayer';
import type { TranslationResult } from '../types';

interface InspectorDeckProps {
  result: TranslationResult | null;
  activeIndex: number;
  onSelectIndex: (idx: number) => void;
}

type DeckTab = 'visuals' | 'library' | 'missing';
type LibraryCategoryFilter =
  | 'all'
  | 'greetings'
  | 'pronouns'
  | 'family'
  | 'people'
  | 'education'
  | 'emergency'
  | 'communication'
  | 'emotions'
  | 'questions'
  | 'daily';

const LIBRARY_CATEGORIES: { id: LibraryCategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'greetings', label: 'Greetings' },
  { id: 'pronouns', label: 'Pronouns' },
  { id: 'family', label: 'Family' },
  { id: 'people', label: 'People' },
  { id: 'education', label: 'Education' },
  { id: 'emergency', label: 'Medical' },
  { id: 'communication', label: 'Communication' },
  { id: 'emotions', label: 'Emotions' },
  { id: 'questions', label: 'Questions' },
  { id: 'daily', label: 'Daily' },
];

export function InspectorDeck({ result, activeIndex, onSelectIndex }: InspectorDeckProps) {
  const [activeTab, setActiveTab] = useState<DeckTab>('visuals');
  const [manifest, setManifest] = useState<ManifestSummary | null>(null);
  const [manifestError, setManifestError] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<LibraryCategoryFilter>('all');

  useEffect(() => {
    let active = true;
    fetchSignManifest().then((data) => {
      if (!active) return;
      if (data) {
        setManifest(data);
        setManifestError(false);
      } else {
        setManifestError(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const filteredEntries = useMemo(() => {
    if (!manifest) return [];
    if (categoryFilter === 'all') return manifest.entries;
    return manifest.entries.filter((entry) => entry.category === categoryFilter);
  }, [manifest, categoryFilter]);

  const sequence = result?.sequence ?? [];
  const missingItems = useMemo(
    () =>
      sequence.filter(
        (it) =>
          it.assetStatus !== 'verified_video' &&
          it.assetStatus !== 'verified_gif' &&
          it.assetStatus !== 'verified_image',
      ),
    [sequence],
  );
  const libraryCount = manifest?.filesPresent ?? 85;

  return (
    <section
      aria-label="Visual sign assets"
      className="rounded-xl border border-[#E4E7EC] bg-white flex flex-col min-h-[280px] max-h-[600px]"
    >
      <div
        role="tablist"
        aria-label="Asset sections"
        className="flex items-center border-b border-[#E4E7EC] px-2 pt-1.5 gap-1"
      >
        {(
          [
            { id: 'visuals', label: 'Visuals', count: sequence.length },
            { id: 'library', label: 'Library', count: libraryCount },
            { id: 'missing', label: 'Missing', count: missingItems.length },
          ] as const
        ).map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isSelected
                  ? 'border-[#0F5C6E] text-[#0F5C6E]'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`ml-1.5 tabular-nums ${
                  tab.id === 'missing' && tab.count > 0
                    ? 'text-[#B45309]'
                    : isSelected
                      ? 'text-[#0F5C6E]/80'
                      : 'text-[#9CA3AF]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
        {activeTab === 'library' ? (
          manifestError ? (
            <div className="py-10 text-center text-xs text-[#6B7280]">
              Unable to load the visual asset library right now.
            </div>
          ) : !manifest ? (
            <div className="py-10 text-center text-xs text-[#6B7280]">
              Loading visual asset library…
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="pb-2.5 border-b border-[#E4E7EC] space-y-2">
                <div className="flex items-baseline justify-between gap-2 text-[11px] text-[#6B7280] tabular-nums">
                  <span className="font-semibold text-[#111827]">Human ISL video library</span>
                  <span>
                    {manifest.filesPresent} videos · {manifest.needsRecording} needed
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter category">
                  {LIBRARY_CATEGORIES.map((cat) => {
                    const selected = categoryFilter === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id)}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                          selected
                            ? 'border-[#0F5C6E] bg-[#E8F3F5] text-[#0F5C6E]'
                            : 'border-[#E4E7EC] text-[#4B5563] hover:bg-[#F7F8FA]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2" role="list" aria-label="Sign manifest entries">
                {filteredEntries.map((entry) => {
                  const poster = entry.file_present ? getVideoPosterUrl(entry.media_path) : undefined;
                  return (
                    <div
                      key={entry.sign_id}
                      role="listitem"
                      className="flex items-center gap-2.5 rounded-lg border border-[#E4E7EC] p-2"
                    >
                      <div className="h-10 w-[72px] shrink-0 rounded overflow-hidden bg-[#F3F4F6] flex items-center justify-center">
                        {poster ? (
                          <img
                            src={poster}
                            alt={entry.display_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <VideoOff className="h-3.5 w-3.5 text-[#9CA3AF]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[#111827] truncate">
                          {entry.display_name}
                        </div>
                        <div className="text-[10px] text-[#6B7280] truncate">
                          {entry.file_present ? entry.licence : 'Recording needed'}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[10px] font-medium ${
                          entry.file_present ? 'text-[#0D7A5F]' : 'text-[#B45309]'
                        }`}
                      >
                        {entry.file_present ? 'Video' : 'Missing'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {manifest.researchSources.length > 0 && (
                <div className="pt-3 border-t border-[#E4E7EC] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#111827]">
                    Authentic ISL sources
                  </div>
                  <ul className="space-y-1">
                    {manifest.researchSources.map((src) => (
                      <li key={src.id} className="text-[11px] text-[#4B5563]">
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#0F5C6E] hover:underline"
                        >
                          <span>{src.name}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )
        ) : sequence.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#6B7280]">
            Enter a sentence to preview matching ISL video assets.
          </div>
        ) : activeTab === 'visuals' ? (
          <div className="space-y-2.5">
            <div className="text-[11px] text-[#6B7280] tabular-nums">
              {result?.coverage.mediaBackedCount ?? 0} video
              {(result?.coverage.mediaBackedCount ?? 0) === 1 ? '' : 's'} ready ·{' '}
              {missingItems.length} unavailable
            </div>
            <div className="space-y-2" role="list">
              {sequence.map((item, idx) => {
                const isActive = idx === activeIndex;
                const isUnsupported = item.assetStatus === 'unsupported';
                const poster =
                  item.assetStatus === 'verified_video'
                    ? getVideoPosterUrl(item.videoUrl)
                    : item.assetStatus === 'verified_gif'
                      ? item.gifUrl ?? undefined
                      : item.assetStatus === 'verified_image'
                        ? item.imageUrl ?? undefined
                        : undefined;
                const hasMedia = Boolean(poster);
                const label = isUnsupported ? item.sourceText : item.canonicalWord;

                return (
                  <button
                    key={`${item.position}-${idx}`}
                    type="button"
                    role="listitem"
                    onClick={() => onSelectIndex(idx)}
                    className={`w-full flex items-center gap-2.5 rounded-lg border p-2 text-left transition-colors ${
                      isActive
                        ? 'border-[#0F5C6E] bg-[#E8F3F5]/60'
                        : 'border-[#E4E7EC] hover:bg-[#F7F8FA]'
                    }`}
                  >
                    <div className="relative h-11 w-[78px] shrink-0 rounded overflow-hidden bg-[#F3F4F6] flex items-center justify-center">
                      {hasMedia ? (
                        <img
                          src={poster}
                          alt={label}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <VideoOff className="h-4 w-4 text-[#9CA3AF]" />
                      )}
                      <span className="absolute top-0.5 left-0.5 rounded bg-[#111827]/75 px-1 text-[9px] font-mono text-white tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[#111827] truncate">{label}</div>
                      <div className="text-[11px] text-[#6B7280] truncate">{item.sourceText}</div>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-medium ${
                        hasMedia ? 'text-[#0D7A5F]' : 'text-[#B45309]'
                      }`}
                    >
                      {hasMedia ? 'Ready' : 'Missing'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : missingItems.length === 0 ? (
          <div className="py-10 flex flex-col items-center text-center gap-2">
            <CheckCircle2 className="h-6 w-6 text-[#0D7A5F]" />
            <div className="text-sm font-medium text-[#111827]">
              All visual signs available
            </div>
            <p className="text-xs text-[#6B7280] max-w-xs">
              Every concept in this sentence has a human-performed ISL video ready to play.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-[#4B5563]">
              These concepts do not have verified ISL videos installed yet. No unrelated video or
              invented gesture is substituted.
            </p>
            <ul className="space-y-2">
              {missingItems.map((item, idx) => (
                <li
                  key={`${item.position}-${idx}`}
                  className="rounded-lg border border-[#F3D9B1] bg-[#FEF4E6]/60 px-3 py-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#92400E]">
                      {item.assetStatus === 'unsupported' ? item.sourceText : item.canonicalWord}
                    </span>
                    <span className="text-[10px] font-medium text-[#92400E]">
                      {item.unsupportedReason === 'proper_name' ? 'Proper name' : 'Recording needed'}
                    </span>
                  </div>
                  {item.expectedMediaPath && (
                    <div className="font-mono text-[10px] text-[#78350F] truncate">
                      {item.expectedMediaPath}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
