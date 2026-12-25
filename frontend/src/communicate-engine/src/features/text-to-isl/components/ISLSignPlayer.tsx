import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  VideoOff,
} from 'lucide-react';
import type { SequenceItem } from '../types';

export interface ISLSignPlayerProps {
  item: SequenceItem | null;
  index: number;
  total: number;
  originalText: string;
  isPlaying: boolean;
  speed: number;
  repeatNonce: number;
  verifiedFingerspellingAvailable: boolean;
  onMediaEnded?: () => void;
  onTogglePlay?: () => void;
  onReplayCurrent?: () => void;
}

export function getVideoPosterUrl(videoUrl: string | null | undefined): string | undefined {
  if (!videoUrl || !/\.mp4$/i.test(videoUrl)) return undefined;
  return videoUrl.replace(/\.mp4$/i, '_poster.jpg');
}

/**
 * Visual-first Indian Sign Language (ISL) Media Player.
 * Prioritizes real human-performed MP4/WebM video, GIF, or sign photography.
 * Never renders written gloss lines or text explanations pretending to be signs.
 */
export function ISLSignPlayer({
  item,
  index,
  total,
  isPlaying,
  speed,
  repeatNonce,
  verifiedFingerspellingAvailable,
  onMediaEnded,
  onTogglePlay,
  onReplayCurrent,
}: ISLSignPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setImageLoadError(false);
  }, [item?.signId, item?.imageUrl, item?.gifUrl, index]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !item?.videoUrl) return;
    video.playbackRate = speed;
  }, [item?.videoUrl, speed]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !item?.videoUrl) return;
    if (isPlaying) {
      void video.play().catch(() => {
        // Native controls remain accessible if autoplay is blocked
      });
    } else {
      video.pause();
    }
  }, [isPlaying, item?.videoUrl, index, repeatNonce]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !item?.videoUrl || repeatNonce === 0) return;
    video.currentTime = 0;
  }, [item?.videoUrl, repeatNonce]);

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Fullscreen may be disallowed in embedded frames
    }
  };

  if (!item) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center py-12 max-w-md mx-auto gap-2">
        <h2 className="text-lg font-semibold text-[#111827]">Ready for visual ISL</h2>
        <p className="text-sm text-[#4B5563]">
          Enter an English, Hindi, or Kannada sentence above to play human-performed Indian Sign
          Language signs.
        </p>
      </div>
    );
  }

  const hasVideo = item.assetStatus === 'verified_video' && Boolean(item.videoUrl);
  const hasGif = item.assetStatus === 'verified_gif' && Boolean(item.gifUrl) && !imageLoadError;
  const hasImage =
    item.assetStatus === 'verified_image' && Boolean(item.imageUrl) && !imageLoadError;
  const posterUrl = hasVideo ? getVideoPosterUrl(item.videoUrl) : undefined;

  // 1. Visual Media Available (Video / GIF / Photograph)
  if (hasVideo || hasGif || hasImage) {
    return (
      <div
        ref={containerRef}
        className={`flex-1 flex flex-col justify-between gap-3 ${
          isFullscreen ? 'bg-[#111827] text-white p-6' : ''
        }`}
      >
        <div
          className={`flex items-center justify-between gap-2 text-xs ${
            isFullscreen ? 'text-white/80' : 'text-[#6B7280]'
          }`}
        >
          <span className={`tabular-nums font-medium ${isFullscreen ? 'text-white' : 'text-[#0F5C6E]'}`}>
            {index + 1} / {total}
          </span>
          <div className="flex items-center gap-3">
            <span className={`font-medium ${isFullscreen ? 'text-emerald-300' : 'text-[#0D7A5F]'}`}>
              {item.verificationStatus === 'pending_human_validation'
                ? 'Human ISL clip · pending review'
                : 'Verified ISL media'}
            </span>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Open fullscreen'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                isFullscreen
                  ? 'border-white/25 text-white hover:bg-white/10'
                  : 'border-[#E4E7EC] text-[#4B5563] hover:bg-[#F0F2F5]'
              }`}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div
          className={`rounded-lg border overflow-hidden flex items-center justify-center ${
            isFullscreen
              ? 'border-white/15 bg-black flex-1 min-h-[400px]'
              : 'border-[#E4E7EC] bg-[#111827] w-full max-w-[600px] aspect-video max-h-[336px] mx-auto'
          }`}
        >
          {hasVideo && item.videoUrl ? (
            <video
              ref={videoRef}
              key={`${item.signId}-${index}-${repeatNonce}`}
              src={item.videoUrl}
              poster={posterUrl}
              controls
              playsInline
              muted
              autoPlay={isPlaying}
              onEnded={onMediaEnded}
              className="h-full w-full object-contain"
            />
          ) : (
            <img
              key={`${item.signId}-${index}-${repeatNonce}`}
              src={
                hasGif && item.gifUrl
                  ? repeatNonce > 0
                    ? `${item.gifUrl}?r=${repeatNonce}`
                    : item.gifUrl
                  : item.imageUrl ?? ''
              }
              alt={`Indian Sign Language visual for ${item.canonicalWord}`}
              referrerPolicy="no-referrer"
              onError={() => setImageLoadError(true)}
              className="h-full w-auto object-contain bg-[#F7F8FA]"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h2
              data-testid="active-gloss"
              className={`text-lg font-semibold leading-tight truncate ${
                isFullscreen ? 'text-white' : 'text-[#111827]'
              }`}
            >
              {item.canonicalWord}
            </h2>
            {item.source && (
              <p
                title={item.source}
                className={`text-[11px] truncate ${isFullscreen ? 'text-white/60' : 'text-[#6B7280]'}`}
              >
                {item.sourceUrl ? (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    {item.licence ? `${item.licence} · ` : ''}
                    {item.source}
                  </a>
                ) : (
                  item.source
                )}
              </p>
            )}
          </div>

          {(onTogglePlay || onReplayCurrent) && (
            <div className="flex items-center gap-2 shrink-0">
              {onTogglePlay && (
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause current sign' : 'Play current sign'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F5C6E] px-3 text-xs font-medium text-white hover:bg-[#0B4654] transition-colors"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
              )}
              {onReplayCurrent && (
                <button
                  type="button"
                  onClick={onReplayCurrent}
                  aria-label="Replay current sign"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    isFullscreen
                      ? 'border-white/25 text-white hover:bg-white/10'
                      : 'border-[#D0D5DD] bg-white text-[#111827] hover:bg-[#F0F2F5]'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Replay</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. Visual Sign Unavailable (Out-of-vocabulary or missing human ISL recording)
  const isUnsupported = item.assetStatus === 'unsupported';
  const isProperName = item.unsupportedReason === 'proper_name';
  const expectedPath =
    item.expectedMediaPath ?? `/signs/${item.category}/${item.signId ?? 'unknown'}.mp4`;

  return (
    <div ref={containerRef} className="flex-1 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280]">
        <span className="tabular-nums font-medium text-[#0F5C6E]">
          {index + 1} / {total}
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-[#B45309]">
          {isUnsupported ? <AlertTriangle className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
          <span>{isProperName ? 'No visual sign for name' : 'Visual sign unavailable'}</span>
        </span>
      </div>

      {verifiedFingerspellingAvailable &&
      item.fingerspellAssetUrls &&
      item.fingerspellAssetUrls.length > 0 ? (
        <div className="w-full max-w-[600px] mx-auto rounded-lg border border-[#F3D9B1] bg-[#FEF4E6]/60 p-4 flex flex-wrap justify-center gap-2">
          {item.fingerspellAssetUrls.map((entry, idx) => (
            <div
              key={`${entry.letter}-${idx}`}
              className="rounded-md border border-[#F3D9B1] bg-white p-1.5 text-center"
            >
              {entry.mediaType === 'video' ? (
                <video
                  src={entry.url}
                  muted
                  playsInline
                  loop
                  autoPlay
                  className="h-16 w-16 object-contain rounded"
                />
              ) : (
                <img
                  src={entry.url}
                  alt={`ISL letter ${entry.letter}`}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 object-contain rounded"
                />
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="w-full max-w-[600px] aspect-video max-h-[300px] mx-auto rounded-lg border border-dashed border-[#D0D5DD] bg-[#F7F8FA] flex flex-col items-center justify-center text-center px-6 gap-2.5">
          <div className="h-12 w-12 rounded-full bg-white border border-[#E4E7EC] flex items-center justify-center text-[#9CA3AF]">
            <VideoOff className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2
              data-testid="active-gloss"
              className="text-lg font-semibold text-[#111827]"
            >
              {isUnsupported ? item.sourceText : item.canonicalWord}
            </h2>
            <p className="text-xs text-[#6B7280] max-w-sm">
              {isProperName
                ? 'No verified ISL visual sign or fingerspelling asset is installed for this name.'
                : isUnsupported
                  ? 'No verified ISL visual sign is available for this word.'
                  : 'Verified human-performed ISL video or photo is not installed yet.'}
            </p>
          </div>
          {!isUnsupported && (
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-[#6B7280]">
              <span className="font-mono text-[#4B5563]">{expectedPath}</span>
              {item.sourceUrl && (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#0F5C6E] hover:underline"
                >
                  <span>Source</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
        <span>No fabricated gesture or text substitute is shown.</span>
        <span className="font-medium text-[#B45309]">Recording needed</span>
      </div>
    </div>
  );
}
