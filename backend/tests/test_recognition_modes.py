"""Tests for multi-mode ISL recognition API (alphabet, number, word)."""

from __future__ import annotations

import base64

import cv2
import numpy as np
import pytest

from app import create_app
from app.modules.recognition.feature_extractor import (
    HandLandmarks,
    LandmarkPoint,
    TOTAL_FEATURE_SIZE,
)
from app.modules.recognition.hand_detector import HandDetectionResult
from app.modules.recognition.pipeline import ISLRecognitionPipeline
from app.modules.recognition.train_word_model import (
    SEQUENCE_FEATURE_SIZE,
    summarize_landmark_sequence,
)


def _tiny_jpeg_data_url() -> str:
    img = np.zeros((32, 32, 3), dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


class _FakeDetector:
    def __init__(self, hand_counts: list[int]):
        self._hand_counts = hand_counts
        self._idx = 0

    def get_status(self):
        return {"ready": True, "message": None}

    def detect(self, rgb_image):
        count = self._hand_counts[self._idx % len(self._hand_counts)]
        self._idx += 1
        h, w = rgb_image.shape[:2]
        hands = []
        for h_i in range(count):
            pts = tuple(
                LandmarkPoint(x=0.1 + i * 0.01 + h_i * 0.2, y=0.2 + i * 0.01, z=0.0)
                for i in range(21)
            )
            hands.append(HandLandmarks(landmarks=pts, handedness="Left" if h_i == 0 else "Right", score=0.95))
        return HandDetectionResult(hands=tuple(hands), image_width=w, image_height=h)


class _FakeWordPredictor:
    def __init__(self, label: str = "HELP", confidence: float = 0.88, feature_size: int = SEQUENCE_FEATURE_SIZE):
        self.loaded = True
        self.confidence_threshold = 0.70
        self._label = label
        self._confidence = confidence
        self._feature_size = feature_size
        self.last_feature_shape = None

    def get_status(self):
        return {
            "loaded": True,
            "feature_size": self._feature_size,
            "confidence_threshold": self.confidence_threshold,
            "num_classes": 3,
            "labels": ["DOCTOR", "HELP", "OTHER"],
            "message": None,
        }

    def predict(self, vec):
        from app.modules.recognition.model_loader import PredictionCandidate, PredictionResult

        self.last_feature_shape = vec.shape
        is_conf = self._confidence >= self.confidence_threshold
        return PredictionResult(
            status="recognized" if is_conf else "low_confidence",
            prediction=self._label if is_conf else None,
            raw_prediction=self._label,
            confidence=self._confidence,
            threshold=self.confidence_threshold,
            top_k=(PredictionCandidate(label=self._label, confidence=self._confidence),),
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
    assert "ISL alphabet model" in data["modes"]["alphabet"]["model"]["message"]
    assert "ISL number model" in data["modes"]["number"]["model"]["message"]
    assert "ISL word model" in data["modes"]["word"]["model"]["message"]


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


def test_predict_sequence_runs_real_summary_inference_and_validates_inputs():
    predictor = _FakeWordPredictor(label="HELP", confidence=0.88)
    pipeline = ISLRecognitionPipeline(
        hand_detector=_FakeDetector([2, 2, 2]),
        predictor=predictor,
        sequence_length=20,
    )
    app = create_app("testing", recognition_pipelines={"word": pipeline})
    client = app.test_client()

    frame = _tiny_jpeg_data_url()
    resp = client.post("/api/recognition/predict-sequence", json={"frames": [frame, frame, frame]})
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["mode"] == "word"
    assert data["status"] == "recognized"
    assert data["prediction"] == "HELP"
    assert data["confidence"] == pytest.approx(0.88)
    assert data["frames_with_hands"] == 3
    assert data["sequence_length"] == 3
    assert predictor.last_feature_shape == (SEQUENCE_FEATURE_SIZE,)

    too_long = client.post("/api/recognition/predict-sequence", json={"frames": [frame] * 61})
    assert too_long.status_code == 400
    assert too_long.get_json()["code"] == "sequence_too_long"

    bad_item = client.post("/api/recognition/predict-sequence", json={"frames": [frame, 123]})
    assert bad_item.status_code == 400
    assert bad_item.get_json()["code"] == "invalid_sequence_frame"


def test_predict_sequence_no_hands_and_feature_mismatch():
    frame = _tiny_jpeg_data_url()

    # Fewer than 2 frames with hands -> no_hand_detected
    no_hand_pipe = ISLRecognitionPipeline(
        hand_detector=_FakeDetector([0, 0, 1]),
        predictor=_FakeWordPredictor(),
    )
    client_no_hand = create_app("testing", recognition_pipelines={"word": no_hand_pipe}).test_client()
    r1 = client_no_hand.post("/api/recognition/predict-sequence", json={"frames": [frame, frame, frame]})
    assert r1.status_code == 200
    assert r1.get_json()["status"] == "no_hand_detected"
    assert r1.get_json()["frames_with_hands"] == 1

    # Wrong feature size -> honest 503 model_not_loaded
    mismatch_pipe = ISLRecognitionPipeline(
        hand_detector=_FakeDetector([2, 2]),
        predictor=_FakeWordPredictor(feature_size=133),
    )
    client_mismatch = create_app("testing", recognition_pipelines={"word": mismatch_pipe}).test_client()
    r2 = client_mismatch.post("/api/recognition/predict-sequence", json={"frames": [frame, frame]})
    assert r2.status_code == 503
    assert r2.get_json()["status"] == "model_not_loaded"
