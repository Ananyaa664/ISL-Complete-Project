"""Tests for the reusable ISL sign catalog and Flask Dictionary API."""

from __future__ import annotations

import string
from pathlib import Path

from app import create_app
from app.services.sign_catalog import (
    ALPHABET_IMAGES_DIR,
    ALPHABET_SIGN_DEFINITIONS,
    NUMBER_IMAGES_DIR,
    NUMBER_SIGN_DEFINITIONS,
    SIGN_VIDEOS_DIR,
    WORD_SIGN_DEFINITIONS,
    get_sign_by_id,
    list_all_signs,
)


def test_shared_catalog_has_all_26_islrtc_alphabets_and_images():
    assert len(ALPHABET_SIGN_DEFINITIONS) == 26
    letters = [item.letter for item in ALPHABET_SIGN_DEFINITIONS]
    assert letters == list(string.ascii_uppercase)

    entries = [e for e in list_all_signs() if e["category"] == "alphabet"]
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


def test_shared_catalog_has_all_10_islrtc_numbers_and_images():
    assert len(NUMBER_SIGN_DEFINITIONS) == 10
    digits = [item.letter for item in NUMBER_SIGN_DEFINITIONS]
    assert digits == [str(d) for d in range(10)]

    entries = [e for e in list_all_signs() if e["category"] == "number"]
    assert len(entries) == 10
    for entry in entries:
        assert entry["verified"] is True
        assert "ISLRTC" in entry["source"]
        assert entry["image_available"] is True
        assert entry["image_url"] == f"/api/dictionary/media/numbers/{entry['letter']}.png"
        assert (NUMBER_IMAGES_DIR / f"{entry['letter']}.png").is_file()


def test_shared_catalog_has_15_common_words_with_honest_media_flags():
    assert len(WORD_SIGN_DEFINITIONS) == 15
    entries = {e["name"]: e for e in list_all_signs() if e["category"] == "word"}

    expected_with_video = {
        "Hello", "Goodbye", "Thank you", "Yes", "Sorry", "Help",
        "Doctor", "Water", "Food", "Mother", "Father", "Friend",
    }
    expected_missing = {"No", "Please", "School"}

    assert set(entries.keys()) == expected_with_video | expected_missing
    for name in expected_with_video:
        item = entries[name]
        assert item["verified"] is True
        assert item["video_available"] is True
        assert item["video_url"].startswith("/api/dictionary/media/videos/")
        assert (SIGN_VIDEOS_DIR / item["video_url"].split("/")[-1]).is_file()
        assert "Bridge Connectivity" in item["source"]

    for name in expected_missing:
        item = entries[name]
        assert item["verified"] is False
        assert item["video_available"] is False
        assert item["video_url"] is None
        assert item["image_available"] is False
        assert item["image_url"] is None


def test_missing_image_honestly_reported_as_unavailable(tmp_path: Path):
    entry = get_sign_by_id("A", images_dir=tmp_path, numbers_dir=tmp_path, videos_dir=tmp_path)
    assert entry is not None
    assert entry["image_available"] is False
    assert entry["image_url"] is None


def test_dictionary_entries_endpoint_filters_and_counts():
    app = create_app("development")
    client = app.test_client()

    resp = client.get("/api/dictionary/entries")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["total"] == 51
    assert data["counts"] == {"all": 51, "alphabet": 26, "number": 10, "word": 15}

    # Filter by single letter (alphabet + words starting with M)
    resp_m = client.get("/api/dictionary/entries?letter=m&category=alphabet")
    assert resp_m.status_code == 200
    data_m = resp_m.get_json()
    assert data_m["total"] == 1
    assert data_m["entries"][0]["id"] == "alphabet-m"
    assert data_m["entries"][0]["handedness"] == "two-handed"

    # Filter by number category
    resp_num = client.get("/api/dictionary/entries?category=number")
    assert resp_num.status_code == 200
    assert resp_num.get_json()["total"] == 10

    # Filter by single digit
    resp_5 = client.get("/api/dictionary/entries?category=number&letter=5")
    assert resp_5.status_code == 200
    assert resp_5.get_json()["entries"][0]["id"] == "number-5"

    # Search by query matching description/handshape
    resp_q = client.get("/api/dictionary/entries?q=cheek")
    assert resp_q.status_code == 200
    assert resp_q.get_json()["entries"][0]["letter"] == "I"

    # Search common word
    resp_doc = client.get("/api/dictionary/entries?q=doctor")
    assert resp_doc.status_code == 200
    assert resp_doc.get_json()["entries"][0]["id"] == "word-doctor"

    # Invalid category / letter return 400
    assert client.get("/api/dictionary/entries?category=invalid").status_code == 400
    assert client.get("/api/dictionary/entries?letter=AB").status_code == 400


def test_dictionary_single_entry_and_media_serving(tmp_path: Path):
    app = create_app("development")
    client = app.test_client()

    resp = client.get("/api/dictionary/entries/alphabet-d")
    assert resp.status_code == 200
    assert resp.get_json()["letter"] == "D"

    resp_num = client.get("/api/dictionary/entries/number-7")
    assert resp_num.status_code == 200
    assert resp_num.get_json()["image_url"] == "/api/dictionary/media/numbers/7.png"

    assert client.get("/api/dictionary/entries/nonexistent").status_code == 404

    media_a = client.get("/api/dictionary/media/alphabets/A.png")
    assert media_a.status_code == 200
    assert media_a.data[:8] == b"\x89PNG\r\n\x1a\n"

    media_0 = client.get("/api/dictionary/media/numbers/0.png")
    assert media_0.status_code == 200
    assert media_0.data[:8] == b"\x89PNG\r\n\x1a\n"

    media_vid = client.get("/api/dictionary/media/videos/hello.mp4")
    assert media_vid.status_code == 200
    assert media_vid.mimetype == "video/mp4"

    assert client.get("/api/dictionary/media/alphabets/missing.png").status_code == 404
    assert client.get("/api/dictionary/media/numbers/missing.png").status_code == 404
    assert client.get("/api/dictionary/media/videos/missing.mp4").status_code == 404

    # Missing images dir via config override still serves honest unavailable status
    app.config["DICTIONARY_ALPHABET_IMAGES_DIR"] = str(tmp_path)
    missing_resp = client.get("/api/dictionary/entries/A")
    assert missing_resp.status_code == 200
    assert missing_resp.get_json()["image_available"] is False
    assert missing_resp.get_json()["image_url"] is None
