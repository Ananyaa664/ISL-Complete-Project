"""Tests for multi-mode ISL recognition API (alphabet, number, word)."""

from __future__ import annotations

import numpy as np
import pytest

from app import create_app
from app.modules.recognition.feature_extractor import TOTAL_FEATURE_SIZE
from app.modules.recognition.train_word_model import (
    SEQUENCE_FEATURE_SIZE,
    summarize_landmark_sequence,
)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """Create a Flask test client with missing model paths so readiness is honest."""
    monkeypatch.setenv("RECOGNITION_MODEL_PATH", str(tmp_path / "missing_alphabet.joblib"))
    monkeypatch.setenv("RECOGNITION_NUMBER_MODEL_PATH", str(tmp_path / "missing_number.joblib"))
    monkeypatch.setenv("RECOGNITION_WORD_MODEL_PATH", str(tmp_path / "missing_word.joblib"))
    app = create_app("testing")
    return app.test_client()


def test_status_defaults_to_alphabet_and_includes_all_modes(client):
    resp = client.get("/api/recognition/status")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["mode"] == "alphabet"
    assert set(data["modes"].keys()) == {"alphabet", "number", "word"}
    assert data["modes"]["alphabet"]["ready_for_inference"] is False
    assert data["modes"]["number"]["ready_for_inference"] is False
    assert data["modes"]["word"]["ready_for_inference"] is False


def test_status_filters_by_mode_and_rejects_invalid_mode(client):
    num_resp = client.get("/api/recognition/status?mode=number")
    assert num_resp.status_code == 200
    assert num_resp.get_json()["mode"] == "number"

    word_resp = client.get("/api/recognition/status?mode=word")
    assert word_resp.status_code == 200
    assert word_resp.get_json()["mode"] == "word"

    bad_resp = client.get("/api/recognition/status?mode=sentence")
    assert bad_resp.status_code == 400
    assert bad_resp.get_json()["code"] == "invalid_mode"


def test_predict_backward_compatible_without_mode_and_rejects_invalid_mode(client):
    resp = client.post("/api/recognition/predict", json={})
    assert resp.status_code == 400
    data = resp.get_json()
    assert data["mode"] == "alphabet"
    assert data["code"] == "missing_frame_field"

    bad = client.post("/api/recognition/predict", json={"mode": "bogus", "frame": "abc"})
    assert bad.status_code == 400
    assert bad.get_json()["code"] == "invalid_mode"


def test_predict_word_mode_returns_503_when_untrained(client):
    resp = client.post("/api/recognition/predict", json={"mode": "word", "frame": "abc"})
    assert resp.status_code == 503
    data = resp.get_json()
    assert data["status"] == "model_not_loaded"
    assert data["mode"] == "word"
    assert data["prediction"] is None


def test_predict_sequence_validation_and_untrained_503(client):
    missing = client.post("/api/recognition/predict-sequence", json={})
    assert missing.status_code == 400
    assert missing.get_json()["code"] == "missing_frames"

    empty = client.post("/api/recognition/predict-sequence", json={"frames": []})
    assert empty.status_code == 400
    assert empty.get_json()["code"] == "empty_sequence"

    untrained = client.post("/api/recognition/predict-sequence", json={"frames": ["a", "b"]})
    assert untrained.status_code == 503
    assert untrained.get_json()["status"] == "model_not_loaded"
    assert untrained.get_json()["mode"] == "word"
    assert untrained.get_json()["prediction"] is None


def test_summarize_landmark_sequence_shape_and_validation():
    seq = np.zeros((5, TOTAL_FEATURE_SIZE), dtype=np.float32)
    seq[-1, 0] = 2.0
    summary = summarize_landmark_sequence(seq)
    assert summary.shape == (SEQUENCE_FEATURE_SIZE,)
    assert summary.dtype == np.float32
    assert summary[2 * TOTAL_FEATURE_SIZE] == pytest.approx(2.0)

    with pytest.raises(ValueError):
        summarize_landmark_sequence(np.zeros((0, TOTAL_FEATURE_SIZE), dtype=np.float32))
    with pytest.raises(ValueError):
        summarize_landmark_sequence(np.zeros((3, 10), dtype=np.float32))
