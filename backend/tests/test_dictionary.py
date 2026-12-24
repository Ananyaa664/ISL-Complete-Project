"""Tests for the reusable ISL sign catalog and Flask Dictionary API."""

from __future__ import annotations

import string
from pathlib import Path

from app import create_app
from app.services.sign_catalog import (
    ALPHABET_IMAGES_DIR,
    ALPHABET_SIGN_DEFINITIONS,
    get_sign_by_id,
    list_all_signs,
)


def test_shared_catalog_has_all_26_islrtc_alphabets_and_images():
    assert len(ALPHABET_SIGN_DEFINITIONS) == 26
    letters = [item.letter for item in ALPHABET_SIGN_DEFINITIONS]
    assert letters == list(string.ascii_uppercase)

    entries = list_all_signs()
    assert len(entries) == 26
    for entry in entries:
        assert entry["verified"] is True
        assert "ISLRTC" in entry["source"]
        assert entry["handedness"] in {"one-handed", "two-handed"}
        assert entry["image_available"] is True
        assert entry["image_url"] == f"/api/dictionary/media/alphabets/{entry['letter']}.png"
        assert (ALPHABET_IMAGES_DIR / f"{entry['letter']}.png").is_file()
        assert entry["video_available"] is False
        assert entry["video_url"] is None


def test_missing_image_honestly_reported_as_unavailable(tmp_path: Path):
    entry = get_sign_by_id("A", images_dir=tmp_path, videos_dir=tmp_path)
    assert entry is not None
    assert entry["image_available"] is False
    assert entry["image_url"] is None


def test_dictionary_entries_endpoint_filters_and_counts():
    app = create_app("development")
    client = app.test_client()

    resp = client.get("/api/dictionary/entries")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["total"] == 26
    assert data["counts"] == {"all": 26, "alphabet": 26, "word": 0}

    # Filter by single letter
    resp_m = client.get("/api/dictionary/entries?letter=m")
    assert resp_m.status_code == 200
    data_m = resp_m.get_json()
    assert data_m["total"] == 1
    assert data_m["entries"][0]["id"] == "alphabet-m"
    assert data_m["entries"][0]["handedness"] == "two-handed"

    # Search by query matching description/handshape
    resp_q = client.get("/api/dictionary/entries?q=cheek")
    assert resp_q.status_code == 200
    data_q = resp_q.get_json()
    assert data_q["total"] == 1
    assert data_q["entries"][0]["letter"] == "I"

    # Category 'word' honestly returns 0 entries without fake words
    resp_word = client.get("/api/dictionary/entries?category=word")
    assert resp_word.status_code == 200
    data_word = resp_word.get_json()
    assert data_word["total"] == 0
    assert data_word["entries"] == []

    # Invalid category / letter return 400
    assert client.get("/api/dictionary/entries?category=invalid").status_code == 400
    assert client.get("/api/dictionary/entries?letter=AB").status_code == 400


def test_dictionary_single_entry_and_media_serving(tmp_path: Path):
    app = create_app("development")
    client = app.test_client()

    resp = client.get("/api/dictionary/entries/alphabet-d")
    assert resp.status_code == 200
    assert resp.get_json()["letter"] == "D"

    resp_by_letter = client.get("/api/dictionary/entries/z")
    assert resp_by_letter.status_code == 200
    assert resp_by_letter.get_json()["id"] == "alphabet-z"

    assert client.get("/api/dictionary/entries/nonexistent").status_code == 404

    media_resp = client.get("/api/dictionary/media/alphabets/A.png")
    assert media_resp.status_code == 200
    assert media_resp.mimetype == "image/png"
    assert media_resp.data[:8] == b"\x89PNG\r\n\x1a\n"

    assert client.get("/api/dictionary/media/alphabets/missing.png").status_code == 404

    # Missing images dir via config override still serves honest unavailable status
    app.config["DICTIONARY_ALPHABET_IMAGES_DIR"] = str(tmp_path)
    missing_resp = client.get("/api/dictionary/entries/A")
    assert missing_resp.status_code == 200
    assert missing_resp.get_json()["image_available"] is False
    assert missing_resp.get_json()["image_url"] is None
