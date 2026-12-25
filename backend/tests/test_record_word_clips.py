"""Tests for the local emergency-sign webcam clip recorder helpers."""

from __future__ import annotations

import csv

import cv2
import numpy as np
import pytest

from app.modules.recognition.record_word_clips import (
    CLASSES,
    append_metadata_row,
    build_clip_filename,
    count_clips_per_class,
    discard_clip,
    sanitize_identifier,
    save_clip_frames,
)


def test_sanitize_identifier_strips_unsafe_characters():
    assert sanitize_identifier("Ananya Test! 01") == "ananya_test_01"
    assert sanitize_identifier("   ") == "unknown"


def test_build_clip_filename_is_unique_and_embeds_signer_session_and_tag():
    f1 = build_clip_filename("HELP", "S01", "20261225_170000", 1, unique_suffix="abc123")
    f2 = build_clip_filename("HELP", "S01", "20261225_170000", 1, unique_suffix="def456")
    assert f1 != f2
    assert f1 == "HELP_signer-s01_sess-20261225_170000_001_abc123.mp4"

    other = build_clip_filename(
        "OTHER",
        "Ananya",
        "sess1",
        3,
        other_tag="waving",
        unique_suffix="999aaa",
    )
    assert other == "OTHER_waving_signer-ananya_sess-sess1_003_999aaa.mp4"

    with pytest.raises(ValueError):
        build_clip_filename("INVALID", "s01", "sess1", 1)


def test_save_count_metadata_and_discard_roundtrip(tmp_path):
    output_root = tmp_path / "isl_words"
    manifest = output_root / "metadata.csv"

    assert count_clips_per_class(output_root) == {cls: 0 for cls in CLASSES}

    frames = [np.full((120, 160, 3), i * 15, dtype=np.uint8) for i in range(8)]
    clip_name = build_clip_filename("HELP", "s01", "sess1", 1, unique_suffix="111111")
    clip_path = output_root / "HELP" / clip_name

    written = save_clip_frames(frames, clip_path, fps=16.0)
    assert written == 8
    assert clip_path.is_file()

    # Verify saved clip is readable by OpenCV VideoCapture (train_word_model compatible)
    cap = cv2.VideoCapture(str(clip_path))
    try:
        assert cap.isOpened()
        assert int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) == 8
    finally:
        cap.release()

    append_metadata_row(
        manifest,
        {
            "filename": clip_name,
            "relative_path": f"HELP/{clip_name}",
            "label": "HELP",
            "other_tag": "",
            "signer_id": "s01",
            "session_id": "sess1",
            "duration_sec": 0.5,
            "fps": 16.0,
            "frame_count": 8,
            "width": 160,
            "height": 120,
            "recorded_at_utc": "2026-12-25T12:00:00+00:00",
        },
    )

    counts = count_clips_per_class(output_root)
    assert counts == {"HELP": 1, "DOCTOR": 0, "OTHER": 0}

    assert discard_clip(clip_path, output_root=output_root, manifest_path=manifest) is True
    assert not clip_path.exists()
    assert count_clips_per_class(output_root) == {"HELP": 0, "DOCTOR": 0, "OTHER": 0}

    with manifest.open("r", newline="", encoding="utf-8") as fh:
        assert list(csv.DictReader(fh)) == []


def test_discard_clip_rejects_path_outside_root(tmp_path):
    output_root = tmp_path / "isl_words"
    output_root.mkdir()
    outside = tmp_path / "keep_me.mp4"
    outside.write_bytes(b"data")

    with pytest.raises(ValueError):
        discard_clip(outside, output_root=output_root)
    assert outside.exists()


def test_save_clip_frames_rejects_empty_frames(tmp_path):
    with pytest.raises(ValueError):
        save_clip_frames([], tmp_path / "empty.mp4", fps=20.0)
