"""Local OpenCV webcam recorder for ISL emergency-word video clips.

Saves unmirrored MP4 clips into::

    backend/data/raw/isl_words/
        HELP/<unique_filename>.mp4
        DOCTOR/<unique_filename>.mp4
        OTHER/<unique_filename>.mp4
        metadata.csv

Each filename embeds the class, optional ``OTHER`` movement tag, signer ID,
session ID, sequence number, and a short random suffix so clips remain unique
and can be cleanly split by signer during later training/evaluation.

This tool is strictly for local data collection. It never trains a model,
never modifies existing recognition/UI flows, and saves only under the
gitignored ``backend/data/raw/isl_words/`` directory.

Usage (from ``backend/``):
    .venv\\Scripts\\python.exe -m app.modules.recognition.record_word_clips --signer s01
"""

from __future__ import annotations

import argparse
import csv
import re
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence

import cv2
import numpy as np

CLASSES: tuple[str, ...] = ("HELP", "DOCTOR", "OTHER")
OTHER_TAGS: tuple[str, ...] = (
    "waving",
    "resting",
    "moving_hands",
    "ordinary_sign",
    "general",
)
VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}
DEFAULT_OUTPUT_ROOT = Path("data/raw/isl_words")
METADATA_FIELDS = (
    "filename",
    "relative_path",
    "label",
    "other_tag",
    "signer_id",
    "session_id",
    "duration_sec",
    "fps",
    "frame_count",
    "width",
    "height",
    "recorded_at_utc",
)


def sanitize_identifier(value: str, fallback: str = "unknown") -> str:
    """Normalize a signer/session ID into a safe filename token."""
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", (value or "").strip()).strip("_")
    return cleaned.lower() or fallback


def default_session_id() -> str:
    """Return a sortable UTC timestamp string for a recording session."""
    return datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")


def build_clip_filename(
    label: str,
    signer_id: str,
    session_id: str,
    sequence_num: int,
    *,
    other_tag: str | None = None,
    unique_suffix: str | None = None,
) -> str:
    """Build a unique, signer-tagged MP4 filename compatible with train_word_model."""
    normalized_label = (label or "").strip().upper()
    if normalized_label not in CLASSES:
        raise ValueError(f"Unsupported class '{label}'. Valid classes: {', '.join(CLASSES)}.")

    safe_signer = sanitize_identifier(signer_id, fallback="signer")
    safe_session = sanitize_identifier(session_id, fallback="session")
    suffix = sanitize_identifier(unique_suffix or uuid.uuid4().hex[:6], fallback="000000")
    seq = max(1, int(sequence_num))

    parts = [normalized_label]
    if normalized_label == "OTHER" and other_tag:
        parts.append(sanitize_identifier(other_tag, fallback="general"))
    parts.extend([f"signer-{safe_signer}", f"sess-{safe_session}", f"{seq:03d}", suffix])
    return "_".join(parts) + ".mp4"


def count_clips_per_class(
    output_root: Path,
    classes: Sequence[str] = CLASSES,
) -> dict[str, int]:
    """Count saved video clips inside each class subdirectory."""
    counts: dict[str, int] = {}
    for cls in classes:
        cls_dir = output_root / cls
        if not cls_dir.is_dir():
            counts[cls] = 0
            continue
        counts[cls] = sum(
            1
            for entry in cls_dir.iterdir()
            if entry.is_file() and entry.suffix.lower() in VIDEO_EXTENSIONS
        )
    return counts


def save_clip_frames(
    frames: Sequence[np.ndarray],
    output_path: Path,
    fps: float,
) -> int:
    """Write unmirrored BGR frames to an MP4 file and return frames written."""
    if not frames:
        raise ValueError("Cannot save a clip with zero frames.")
    safe_fps = max(5.0, float(fps))
    height, width = frames[0].shape[:2]

    output_path.parent.mkdir(parents=True, exist_ok=True)
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(output_path), fourcc, safe_fps, (width, height))
    if not writer.isOpened():
        raise RuntimeError(f"Failed to open VideoWriter for '{output_path}'.")

    written = 0
    try:
        for frame in frames:
            if frame.shape[:2] != (height, width):
                frame = cv2.resize(frame, (width, height))
            writer.write(frame)
            written += 1
    finally:
        writer.release()

    if not output_path.is_file() or output_path.stat().st_size == 0:
        raise RuntimeError(f"Saved video file is missing or empty: '{output_path}'.")
    return written


def append_metadata_row(manifest_path: Path, row: dict[str, object]) -> None:
    """Append a single clip metadata entry to metadata.csv."""
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    exists = manifest_path.is_file() and manifest_path.stat().st_size > 0
    with manifest_path.open("a", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=METADATA_FIELDS)
        if not exists:
            writer.writeheader()
        writer.writerow({field: row.get(field, "") for field in METADATA_FIELDS})


def remove_metadata_row(manifest_path: Path, filename: str) -> bool:
    """Remove the metadata.csv row matching ``filename``, if present."""
    if not manifest_path.is_file():
        return False

    with manifest_path.open("r", newline="", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        rows = list(reader)

    remaining = [row for row in rows if row.get("filename") != filename]
    if len(remaining) == len(rows):
        return False

    with manifest_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=METADATA_FIELDS)
        writer.writeheader()
        writer.writerows(remaining)
    return True


def discard_clip(
    clip_path: Path,
    *,
    output_root: Path,
    manifest_path: Path | None = None,
) -> bool:
    """Delete a saved clip safely (only inside ``output_root``) and update metadata."""
    resolved_root = output_root.resolve()
    resolved_clip = clip_path.resolve()
    try:
        resolved_clip.relative_to(resolved_root)
    except ValueError as exc:
        raise ValueError(f"Refusing to delete path outside dataset root: {clip_path}") from exc

    removed = False
    if resolved_clip.is_file():
        resolved_clip.unlink()
        removed = True

    if manifest_path is not None:
        remove_metadata_row(manifest_path, resolved_clip.name)

    return removed


def _draw_hud(
    canvas: np.ndarray,
    *,
    selected_class: str,
    other_tag: str,
    signer_id: str,
    session_id: str,
    counts: dict[str, int],
    duration_sec: float,
    status_line: str,
    status_color: tuple[int, int, int] = (255, 255, 255),
    center_text: str | None = None,
    center_color: tuple[int, int, int] = (0, 215, 255),
    progress: float | None = None,
    last_saved_name: str | None = None,
    controls_text: str = "[1] HELP  [2] DOCTOR  [3] OTHER  [T] Tag  [SPACE] Record  [Z] Undo Last  [Q] Quit",
) -> np.ndarray:
    h, w = canvas.shape[:2]
    # Top translucent bar
    overlay = canvas.copy()
    cv2.rectangle(overlay, (0, 0), (w, 92), (24, 24, 36), -1)
    cv2.rectangle(overlay, (0, h - 66), (w, h), (24, 24, 36), -1)
    cv2.addWeighted(overlay, 0.72, canvas, 0.28, 0, canvas)

    class_text = f"Class: {selected_class}"
    if selected_class == "OTHER":
        class_text += f"  (tag: {other_tag})"
    cv2.putText(canvas, class_text, (16, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (120, 230, 255), 2, cv2.LINE_AA)

    counts_text = " | ".join(f"{cls}: {counts.get(cls, 0)}" for cls in CLASSES)
    cv2.putText(
        canvas,
        f"Saved clips -> {counts_text}",
        (16, 56),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.55,
        (180, 255, 190),
        1,
        cv2.LINE_AA,
    )
    cv2.putText(
        canvas,
        f"Signer: {signer_id}  |  Session: {session_id}  |  Clip: {duration_sec:.1f}s (unmirrored saved)",
        (16, 80),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.48,
        (210, 210, 225),
        1,
        cv2.LINE_AA,
    )

    if progress is not None:
        clamped = max(0.0, min(1.0, progress))
        bar_x0, bar_y0, bar_x1, bar_y1 = 16, h - 60, w - 16, h - 50
        cv2.rectangle(canvas, (bar_x0, bar_y0), (bar_x1, bar_y1), (70, 70, 90), -1)
        fill_x1 = int(bar_x0 + (bar_x1 - bar_x0) * clamped)
        cv2.rectangle(canvas, (bar_x0, bar_y0), (fill_x1, bar_y1), (60, 60, 245), -1)

    cv2.putText(canvas, status_line, (16, h - 32), cv2.FONT_HERSHEY_SIMPLEX, 0.56, status_color, 1, cv2.LINE_AA)
    cv2.putText(canvas, controls_text, (16, h - 11), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (220, 220, 235), 1, cv2.LINE_AA)

    if last_saved_name and not center_text:
        cv2.putText(
            canvas,
            f"Last saved: {last_saved_name}",
            (max(16, w - 390), 28),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.40,
            (200, 225, 200),
            1,
            cv2.LINE_AA,
        )

    if center_text:
        font = cv2.FONT_HERSHEY_SIMPLEX
        scale = 2.6 if len(center_text) <= 2 else 1.15
        thickness = 6 if len(center_text) <= 2 else 3
        (tw, th), _ = cv2.getTextSize(center_text, font, scale, thickness)
        tx = max(12, (w - tw) // 2)
        ty = (h + th) // 2
        cv2.putText(canvas, center_text, (tx, ty), font, scale, (0, 0, 0), thickness + 4, cv2.LINE_AA)
        cv2.putText(canvas, center_text, (tx, ty), font, scale, center_color, thickness, cv2.LINE_AA)

    return canvas


def run_recorder(
    *,
    output_root: Path,
    signer_id: str,
    session_id: str,
    camera_index: int = 0,
    countdown_sec: float = 3.0,
    duration_sec: float = 2.5,
    width: int = 640,
    height: int = 480,
) -> None:
    """Launch the interactive OpenCV webcam clip recorder."""
    safe_signer = sanitize_identifier(signer_id, fallback="signer")
    safe_session = sanitize_identifier(session_id, fallback=default_session_id())
    duration_sec = max(2.0, min(3.0, float(duration_sec)))
    countdown_sec = max(1.0, float(countdown_sec))

    output_root.mkdir(parents=True, exist_ok=True)
    for cls in CLASSES:
        (output_root / cls).mkdir(parents=True, exist_ok=True)
    manifest_path = output_root / "metadata.csv"

    cap = cv2.VideoCapture(camera_index, cv2.CAP_DSHOW if hasattr(cv2, "CAP_DSHOW") else 0)
    if not cap.isOpened():
        cap.release()
        cap = cv2.VideoCapture(camera_index)
    if not cap.isOpened():
        raise RuntimeError(
            f"Could not open webcam index {camera_index}. Close any browser tab or app using the camera and retry."
        )

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, int(width))
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, int(height))

    window_name = "ISL Emergency Sign Clip Recorder"
    cv2.namedWindow(window_name, cv2.WINDOW_NORMAL)

    selected_class = "HELP"
    other_tag_idx = 0
    counts = count_clips_per_class(output_root)
    sequence_by_class = {cls: counts[cls] for cls in CLASSES}
    last_saved_path: Path | None = None
    status_line = "Ready. Pick a class [1/2/3] and press SPACE to record."
    status_color = (220, 240, 255)

    # State machine: "idle" | "countdown" | "recording" | "review"
    state = "idle"
    state_started_at = 0.0
    recorded_frames: list[np.ndarray] = []
    recorded_fps = 20.0
    review_idx = 0
    review_last_tick = 0.0

    print(f"Recorder ready — output: {output_root.resolve()}")
    print(f"Signer ID: {safe_signer} | Session ID: {safe_session} | Clip duration: {duration_sec:.1f}s")
    print(f"Existing clip counts: {counts}")
    print("Controls: [1] HELP  [2] DOCTOR  [3] OTHER  [T] Cycle OTHER tag  [SPACE] Record  [Z] Discard last saved  [Q] Quit")

    try:
        while True:
            now = time.monotonic()

            if state == "review":
                frame_interval = 1.0 / max(5.0, recorded_fps)
                if now - review_last_tick >= frame_interval:
                    review_idx = (review_idx + 1) % len(recorded_frames)
                    review_last_tick = now
                display = cv2.flip(recorded_frames[review_idx], 1)
                _draw_hud(
                    display,
                    selected_class=selected_class,
                    other_tag=OTHER_TAGS[other_tag_idx],
                    signer_id=safe_signer,
                    session_id=safe_session,
                    counts=counts,
                    duration_sec=duration_sec,
                    status_line=f"REVIEW ({len(recorded_frames)} frames @ {recorded_fps:.1f} fps) — Save or discard?",
                    status_color=(120, 255, 255),
                    controls_text="[K / ENTER / SPACE] Save clip   |   [D / BACKSPACE / ESC] Discard recording",
                )
                cv2.imshow(window_name, display)
                key = cv2.waitKey(15) & 0xFF

                if key in (ord("k"), ord("K"), 13, 32):
                    sequence_by_class[selected_class] += 1
                    other_tag = OTHER_TAGS[other_tag_idx] if selected_class == "OTHER" else None
                    filename = build_clip_filename(
                        selected_class,
                        safe_signer,
                        safe_session,
                        sequence_by_class[selected_class],
                        other_tag=other_tag,
                    )
                    clip_path = output_root / selected_class / filename
                    written = save_clip_frames(recorded_frames, clip_path, recorded_fps)
                    h_f, w_f = recorded_frames[0].shape[:2]
                    append_metadata_row(
                        manifest_path,
                        {
                            "filename": filename,
                            "relative_path": f"{selected_class}/{filename}",
                            "label": selected_class,
                            "other_tag": other_tag or "",
                            "signer_id": safe_signer,
                            "session_id": safe_session,
                            "duration_sec": round(written / max(1.0, recorded_fps), 2),
                            "fps": round(recorded_fps, 2),
                            "frame_count": written,
                            "width": w_f,
                            "height": h_f,
                            "recorded_at_utc": datetime.now(timezone.utc).isoformat(),
                        },
                    )
                    counts = count_clips_per_class(output_root)
                    last_saved_path = clip_path
                    status_line = f"Saved {selected_class}: {filename} ({written} frames)"
                    status_color = (140, 255, 160)
                    print(f"SAVED: {clip_path} ({written} frames, {recorded_fps:.1f} fps) | Counts: {counts}")
                    recorded_frames = []
                    state = "idle"
                elif key in (ord("d"), ord("D"), 8, 27):
                    recorded_frames = []
                    status_line = "Recording discarded (not saved)."
                    status_color = (120, 200, 255)
                    print("DISCARDED pending recording.")
                    state = "idle"
                continue

            ok, raw_frame = cap.read()
            if not ok or raw_frame is None:
                status_line = "Camera frame read failed — retrying..."
                status_color = (80, 80, 255)
                if (cv2.waitKey(50) & 0xFF) in (ord("q"), ord("Q"), 27):
                    break
                continue

            display = cv2.flip(raw_frame, 1)
            center_text = None
            center_color = (0, 215, 255)
            progress = None

            if state == "countdown":
                elapsed = now - state_started_at
                remaining = countdown_sec - elapsed
                if remaining <= 0:
                    state = "recording"
                    state_started_at = now
                    recorded_frames = []
                    status_line = f"RECORDING {selected_class}... perform the sign clearly!"
                    status_color = (80, 80, 255)
                else:
                    center_text = str(int(np.ceil(remaining)))
                    center_color = (0, 220, 255)
                    status_line = f"Get ready for {selected_class}..."
                    status_color = (0, 220, 255)

            if state == "recording":
                elapsed = now - state_started_at
                recorded_frames.append(raw_frame.copy())
                progress = elapsed / duration_sec
                cv2.circle(display, (display.shape[1] - 30, 114), 11, (40, 40, 245), -1)
                cv2.putText(
                    display,
                    f"REC {elapsed:.1f}/{duration_sec:.1f}s",
                    (display.shape[1] - 155, 120),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.55,
                    (70, 70, 255),
                    2,
                    cv2.LINE_AA,
                )
                if elapsed >= duration_sec:
                    actual_elapsed = max(0.5, elapsed)
                    recorded_fps = max(8.0, min(30.0, len(recorded_frames) / actual_elapsed))
                    if len(recorded_frames) < 5:
                        recorded_frames = []
                        state = "idle"
                        status_line = "Too few frames captured — discarded. Please try again."
                        status_color = (80, 120, 255)
                    else:
                        state = "review"
                        review_idx = 0
                        review_last_tick = now
                        continue

            _draw_hud(
                display,
                selected_class=selected_class,
                other_tag=OTHER_TAGS[other_tag_idx],
                signer_id=safe_signer,
                session_id=safe_session,
                counts=counts,
                duration_sec=duration_sec,
                status_line=status_line,
                status_color=status_color,
                center_text=center_text,
                center_color=center_color,
                progress=progress,
                last_saved_name=last_saved_path.name if last_saved_path else None,
            )
            cv2.imshow(window_name, display)
            key = cv2.waitKey(15) & 0xFF

            if key in (ord("q"), ord("Q"), 27) and state == "idle":
                break
            if state == "countdown" and key == 27:
                state = "idle"
                status_line = "Countdown cancelled."
                status_color = (200, 200, 220)
                continue

            if state != "idle":
                continue

            if key == ord("1"):
                selected_class = "HELP"
                status_line = "Selected HELP — perform the two-handed HELP sign."
                status_color = (120, 230, 255)
            elif key == ord("2"):
                selected_class = "DOCTOR"
                status_line = "Selected DOCTOR — perform the two-handed DOCTOR sign."
                status_color = (120, 230, 255)
            elif key == ord("3"):
                selected_class = "OTHER"
                status_line = f"Selected OTHER ({OTHER_TAGS[other_tag_idx]}) — ordinary signs or hand movement."
                status_color = (120, 230, 255)
            elif key in (ord("t"), ord("T")):
                other_tag_idx = (other_tag_idx + 1) % len(OTHER_TAGS)
                selected_class = "OTHER"
                status_line = f"OTHER movement tag: {OTHER_TAGS[other_tag_idx]}"
                status_color = (120, 230, 255)
            elif key == 32:  # SPACE
                state = "countdown"
                state_started_at = time.monotonic()
            elif key in (ord("z"), ord("Z")):
                if last_saved_path is not None and last_saved_path.exists():
                    deleted_name = last_saved_path.name
                    discard_clip(last_saved_path, output_root=output_root, manifest_path=manifest_path)
                    counts = count_clips_per_class(output_root)
                    status_line = f"Deleted last saved clip: {deleted_name}"
                    status_color = (100, 200, 255)
                    print(f"DELETED last saved clip: {deleted_name} | Counts: {counts}")
                    last_saved_path = None
                else:
                    status_line = "No recent clip from this session to discard."
                    status_color = (200, 200, 220)
    finally:
        cap.release()
        cv2.destroyAllWindows()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Record short local webcam clips for HELP, DOCTOR, and OTHER."
    )
    parser.add_argument(
        "--signer",
        required=True,
        help="Signer ID (e.g., s01, ananya, friend1) for signer-grouped train/test splits.",
    )
    parser.add_argument(
        "--session",
        default=default_session_id(),
        help="Optional session ID (defaults to current UTC timestamp).",
    )
    parser.add_argument(
        "--output-root",
        type=Path,
        default=DEFAULT_OUTPUT_ROOT,
        help="Destination dataset root (default: data/raw/isl_words).",
    )
    parser.add_argument("--camera", type=int, default=0, help="Webcam device index (default: 0).")
    parser.add_argument("--duration", type=float, default=2.5, help="Clip length in seconds (clamped 2.0–3.0).")
    parser.add_argument("--countdown", type=float, default=3.0, help="Countdown seconds before recording (default: 3.0).")
    parser.add_argument("--width", type=int, default=640, help="Requested capture width.")
    parser.add_argument("--height", type=int, default=480, help="Requested capture height.")
    args = parser.parse_args()

    run_recorder(
        output_root=args.output_root,
        signer_id=args.signer,
        session_id=args.session,
        camera_index=args.camera,
        countdown_sec=args.countdown,
        duration_sec=args.duration,
        width=args.width,
        height=args.height,
    )


if __name__ == "__main__":
    main()
