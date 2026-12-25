import { ChevronLeft, ChevronRight, Pause, Play, Repeat, RotateCcw, VideoOff } from 'lucide-react';
import { ISLSignPlayer, getVideoPosterUrl } from './ISLSignPlayer';
import type { PlaybackMode, SequenceItem } from '../types';

interface SignStageProps {
  sequence: SequenceItem[];
  currentIndex: number;
  isPlaying: boolean;
  playbackMode: PlaybackMode;
  speed: number;
  repeatNonce: number;
  originalText: string;
  nonManualCues: string[];
  verifiedFingerspellingAvailable: boolean;
  onMediaEnded: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRepeatSign: () => void;
  onReplaySentence: () => void;
  onSelectIndex: (idx: number) => void;
  onChangeMode: (mode: PlaybackMode) => void;
  onChangeSpeed: (speed: number) => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.5];

export function SignStage({
  sequence,
  currentIndex,
  isPlaying,
  playbackMode,
  speed,
  repeatNonce,
  originalText,
  verifiedFingerspellingAvailable,
  onMediaEnded,
  onTogglePlay,
  onPrev,
  onNext,
  onRepeatSign,
  onReplaySentence,
  onSelectIndex,
  onChangeMode,
  onChangeSpeed,
}: SignStageProps) {
  const hasItems = sequence.length > 0;
  const safeIndex = hasItems ? Math.min(Math.max(currentIndex, 0), sequence.length - 1) : 0;
  const activeItem = hasItems ? sequence[safeIndex] : null;
  const progressRatio = hasItems ? (safeIndex + 1) / sequence.length : 0;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E4E7EC] bg-white overflow-hidden">
        {/* Visual ISL Player Stage */}
        <div className="min-h-[290px] flex flex-col justify-between p-4 sm:p-5 bg-[#FCFDFF]">
          <ISLSignPlayer
            item={activeItem}
            index={safeIndex}
            total={sequence.length}
            originalText={originalText}
            isPlaying={isPlaying}
            speed={speed}
            repeatNonce={repeatNonce}
            verifiedFingerspellingAvailable={verifiedFingerspellingAvailable}
            onMediaEnded={onMediaEnded}
            onTogglePlay={onTogglePlay}
            onReplayCurrent={onRepeatSign}
          />
        </div>

        {/* Linear progress indicator */}
        <div
          className="h-1 w-full bg-[#E4E7EC] overflow-hidden"
          role="progressbar"
          aria-label="Visual sign playback progress"
          aria-valuemin={0}
          aria-valuemax={sequence.length || 1}
          aria-valuenow={hasItems ? safeIndex + 1 : 0}
        >
          <div
            className="h-full w-full bg-[#0F5C6E] origin-left transition-transform duration-200 ease-out"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>

        {/* Transport controls */}
        <div className="px-4 sm:px-5 py-3 bg-white border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasItems || safeIndex === 0}
              aria-label="Previous sign"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white text-[#111827] hover:bg-[#F0F2F5] disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!hasItems}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3.5 text-sm font-medium text-white hover:bg-[#0B4654] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!hasItems || safeIndex >= sequence.length - 1}
              aria-label="Next sign"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white text-[#111827] hover:bg-[#F0F2F5] disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onRepeatSign}
              disabled={!hasItems}
              aria-label="Repeat current sign"
              title="Repeat current sign"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#4B5563] hover:bg-[#F0F2F5] hover:text-[#111827] disabled:opacity-40 transition-colors"
            >
              <Repeat className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onReplaySentence}
              disabled={!hasItems}
              aria-label="Replay sequence from start"
              title="Replay sequence"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#4B5563] hover:bg-[#F0F2F5] hover:text-[#111827] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Replay</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="inline-flex items-center rounded-lg bg-[#F0F2F5] p-0.5"
              role="group"
              aria-label="Playback mode"
            >
              <button
                type="button"
                onClick={() => onChangeMode('sentence')}
                aria-pressed={playbackMode === 'sentence'}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  playbackMode === 'sentence'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Continuous
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('word')}
                aria-pressed={playbackMode === 'word'}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  playbackMode === 'word'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Single
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs text-[#4B5563]">
              <span className="sr-only">Playback speed</span>
              <select
                value={speed}
                onChange={(e) => onChangeSpeed(Number(e.target.value))}
                aria-label="Playback speed"
                className="h-8 rounded-lg border border-[#D0D5DD] bg-white px-2 text-xs font-medium text-[#111827] tabular-nums focus:border-[#0F5C6E] focus:outline-none"
              >
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}x
                  </option>
                ))}
              </select>
            </label>

            <span
              data-testid="playback-counter"
              className="text-xs font-mono font-medium text-[#374151] tabular-nums min-w-[40px] text-right"
            >
              {hasItems ? `${safeIndex + 1} / ${sequence.length}` : '0 / 0'}
            </span>
          </div>
        </div>
      </div>

      {/* Visual Sign Reel — real human signer video frames & honest unavailable tiles */}
      {hasItems && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#6B7280]">
            <span className="font-medium text-[#374151]">Visual sign sequence</span>
            <span className="tabular-nums truncate max-w-[60%]">
              {originalText ? `"${originalText}"` : ''}
            </span>
          </div>
          <div
            className="flex gap-2.5 overflow-x-auto pb-2"
            role="list"
            aria-label="Visual ISL sign reel"
          >
            {sequence.map((item, idx) => {
              const isActive = idx === safeIndex;
              const isUnsupported = item.assetStatus === 'unsupported';
              const posterUrl =
                item.assetStatus === 'verified_video'
                  ? getVideoPosterUrl(item.videoUrl)
                  : item.assetStatus === 'verified_gif'
                    ? item.gifUrl ?? undefined
                    : item.assetStatus === 'verified_image'
                      ? item.imageUrl ?? undefined
                      : undefined;
              const hasMedia = Boolean(posterUrl);
              const label = isUnsupported ? item.sourceText : item.canonicalWord;

              return (
                <button
                  key={`${item.position}-${item.sourceText}-${idx}`}
                  type="button"
                  role="listitem"
                  onClick={() => onSelectIndex(idx)}
                  aria-current={isActive ? 'step' : undefined}
                  aria-label={`Sign ${idx + 1}: ${label}${hasMedia ? '' : ' (unavailable)'}`}
                  className={`shrink-0 w-[138px] rounded-lg border overflow-hidden text-left transition-all ${
                    isActive
                      ? hasMedia
                        ? 'border-[#0F5C6E] ring-2 ring-[#0F5C6E]/25 bg-white'
                        : 'border-[#B45309] ring-2 ring-[#B45309]/20 bg-[#FEF4E6]/40'
                      : 'border-[#E4E7EC] bg-white hover:border-[#9CA3AF]'
                  }`}
                >
                  <div className="relative h-[78px] w-full bg-[#F3F4F6] flex items-center justify-center overflow-hidden">
                    {hasMedia ? (
                      <img
                        src={posterUrl}
                        alt={label}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-[#9CA3AF]">
                        <VideoOff className="h-4 w-4" />
                        <span className="text-[10px] font-medium text-[#B45309]">Unavailable</span>
                      </div>
                    )}
                    <span className="absolute top-1 left-1 rounded bg-[#111827]/75 px-1.5 py-0.5 text-[10px] font-mono font-medium text-white tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-[11px] font-medium text-[#111827] truncate">{label}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
