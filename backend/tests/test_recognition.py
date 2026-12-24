"""Tests for the ISL recognition backend pipeline and Flask API.

Note: In-memory stubs and temporary joblib bundles created inside pytest's
``tmp_path`` are used strictly to verify pipeline orchestration, validation,
and threshold logic. No fake models or dummy assets are written into
``backend/data/models/``.
"""

from __future__ import annotations

import base64
import io
from pathlib import Path

import cv2
import joblib
import numpy as np
import pytest

from app import create_app
from app.modules.recognition import (
    HAND_FEATURE_SIZE,
    INTER_HAND_FEATURE_SIZE,
    NUM_LANDMARKS,
    TOTAL_FEATURE_SIZE,
    DetectorNotReadyError,
    HandDetectionResult,
    HandLandmarks,
    ISLAlphabetPredictor,
    ISLRecognitionPipeline,
    InvalidFrameError,
    LandmarkPoint,
    MediaPipeHandDetector,
    ModelNotLoadedError,
    decode_base64_image,
    decode_image_bytes,
    extract_feature_vector,
    normalize_single_hand,
)
from app.modules.recognition.train_alphabet_model import verify_matching_labels


def _encode_test_png(width: int = 128, height: int = 128, color=(40, 80, 120)) -> bytes:
    image = np.full((height, width, 3), color, dtype=np.uint8)
    ok, buf = cv2.imencode(".png", image)
    assert ok
    return buf.tobytes()


def _make_hand(
    handedness: str = "Right",
    offset: tuple[float, float, float] = (0.0, 0.0, 0.0),
    scale: float = 1.0,
) -> HandLandmarks:
    points = tuple(
        LandmarkPoint(
            x=offset[0] + scale * (i * 0.02),
            y=offset[1] + scale * ((i % 5) * 0.03),
            z=offset[2] + scale * (i * 0.005),
        )
        for i in range(NUM_LANDMARKS)
    )
    return HandLandmarks(landmarks=points, handedness=handedness, score=0.95)


class _StubProbabilityClassifier:
    """Top-level picklable test estimator returning fixed probability vectors."""

    def __init__(self, probs: list[float]) -> None:
        self._probs = np.asarray(probs, dtype=np.float64)

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        return np.tile(self._probs, (X.shape[0], 1))


class _StubNoProbaClassifier:
    def predict(self, X: np.ndarray) -> np.ndarray:
        return np.zeros(X.shape[0], dtype=np.int64)


class _StubDetector:
    def __init__(self, *, ready: bool = True, hands: tuple[HandLandmarks, ...] = ()) -> None:
        self._ready = ready
        self._hands = hands

    def get_status(self) -> dict:
        return {
            "ready": self._ready,
            "backend": "stub-test-detector",
            "reason": None if self._ready else "landmarker_model_missing",
            "message": None if self._ready else "Task model missing in test.",
        }

    def detect(self, rgb_image: np.ndarray) -> HandDetectionResult:
        h, w = rgb_image.shape[:2]
        return HandDetectionResult(hands=self._hands, image_width=w, image_height=h)


def _save_stub_bundle(path: Path, probs: list[float], labels: list[str]) -> Path:
    bundle = {
        "model": _StubProbabilityClassifier(probs),
        "labels": labels,
        "feature_size": TOTAL_FEATURE_SIZE,
        "metadata": {"source": "pytest-unit-fixture"},
    }
    joblib.dump(bundle, path)
    return path


# ---------------------------------------------------------------------------
# Health & default uninitialized API behavior
# ---------------------------------------------------------------------------


def test_health_endpoint_preserved():
    app = create_app("development")
    client = app.test_client()
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.get_json()["status"] == "ok"


def test_default_status_honestly_reports_not_ready(tmp_path: Path, monkeypatch):
    # Isolate test from any local binary assets installed under backend/data/models/
    monkeypatch.setenv("HAND_LANDMARKER_MODEL_PATH", str(tmp_path / "missing.task"))
    monkeypatch.setenv("RECOGNITION_MODEL_PATH", str(tmp_path / "missing.joblib"))

    app = create_app("development")
    client = app.test_client()
    resp = client.get("/api/recognition/status")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["ready_for_inference"] is False
    assert data["feature_size"] == TOTAL_FEATURE_SIZE
    assert data["feature_size"] == 133
    assert data["detector"]["max_hands"] == 2
    assert data["detector"]["ready"] is False
    assert data["detector"]["reason"] == "landmarker_model_missing"
    assert data["model"]["loaded"] is False
    assert data["model"]["reason"] == "model_not_found"


# ---------------------------------------------------------------------------
# Frame validation & decoding
# ---------------------------------------------------------------------------


def test_decode_valid_png_and_data_url():
    png = _encode_test_png(160, 120)
    data_url = "data:image/png;base64," + base64.b64encode(png).decode("ascii")
    decoded_raw = decode_base64_image(data_url, max_bytes=1024 * 1024)
    frame = decode_image_bytes(decoded_raw, max_bytes=1024 * 1024, max_dimension=1280)
    assert frame.rgb_image.shape == (120, 160, 3)
    assert frame.was_resized is False


def test_decode_resizes_oversized_dimensions():
    png = _encode_test_png(640, 320)
    frame = decode_image_bytes(png, max_bytes=1024 * 1024, max_dimension=320)
    assert frame.was_resized is True
    assert frame.width == 320
    assert frame.height == 160
    assert frame.original_width == 640
    assert frame.original_height == 320


def test_decode_rejects_invalid_inputs():
    with pytest.raises(InvalidFrameError) as exc:
        decode_base64_image("not-base64!!!", max_bytes=1024 * 1024)
    assert exc.value.code == "invalid_base64"

    with pytest.raises(InvalidFrameError) as exc:
        decode_base64_image("data:image/png,abc", max_bytes=1024 * 1024)
    assert exc.value.code == "invalid_data_url"

    with pytest.raises(InvalidFrameError) as exc:
        decode_image_bytes(b"corrupt-bytes", max_bytes=1024 * 1024)
    assert exc.value.code == "corrupt_image"

    tiny_png = _encode_test_png(16, 16)
    with pytest.raises(InvalidFrameError) as exc:
        decode_image_bytes(tiny_png, max_bytes=1024 * 1024)
    assert exc.value.code == "image_too_small"

    png = _encode_test_png(128, 128)
    with pytest.raises(InvalidFrameError) as exc:
        decode_image_bytes(png, max_bytes=10)
    assert exc.value.status_code == 413
    assert exc.value.code == "frame_too_large"


# ---------------------------------------------------------------------------
# Feature extraction (126-dim, one- & two-handed ISL support)
# ---------------------------------------------------------------------------


def test_feature_vector_translation_and_scale_invariance():
    base_hand = _make_hand("Right", offset=(0.1, 0.2, 0.0), scale=1.0)
    shifted_scaled = _make_hand("Right", offset=(0.6, -0.3, 0.4), scale=3.5)
    v1 = normalize_single_hand(base_hand.landmarks)
    v2 = normalize_single_hand(shifted_scaled.landmarks)
    assert np.allclose(v1, v2, atol=1e-5)


def test_feature_vector_zero_scale_guard():
    collapsed = tuple(LandmarkPoint(0.5, 0.5, 0.0) for _ in range(NUM_LANDMARKS))
    vec = normalize_single_hand(collapsed)
    assert vec.shape == (HAND_FEATURE_SIZE,)
    assert np.all(np.isfinite(vec))
    assert np.allclose(vec, 0.0)


def test_feature_vector_handedness_slot_ordering():
    left = _make_hand("Left", offset=(0.0, 0.0, 0.0), scale=1.0)
    right = _make_hand("Right", offset=(0.2, 0.1, 0.0), scale=1.2)
    inter_start = HAND_FEATURE_SIZE * 2

    assert TOTAL_FEATURE_SIZE == HAND_FEATURE_SIZE * 2 + INTER_HAND_FEATURE_SIZE == 133

    only_left = extract_feature_vector([left])
    assert only_left.shape == (TOTAL_FEATURE_SIZE,)
    assert np.any(only_left[:HAND_FEATURE_SIZE] != 0.0)
    assert np.all(only_left[HAND_FEATURE_SIZE:inter_start] == 0.0)
    assert np.all(only_left[inter_start : inter_start + 5] == 0.0)
    assert only_left[inter_start + 5] == 1.0  # left_present
    assert only_left[inter_start + 6] == 0.0  # right_present

    only_right = extract_feature_vector([right])
    assert np.all(only_right[:HAND_FEATURE_SIZE] == 0.0)
    assert np.any(only_right[HAND_FEATURE_SIZE:inter_start] != 0.0)
    assert np.all(only_right[inter_start : inter_start + 5] == 0.0)
    assert only_right[inter_start + 5] == 0.0  # left_present
    assert only_right[inter_start + 6] == 1.0  # right_present

    lr = extract_feature_vector([left, right])
    rl = extract_feature_vector([right, left])
    assert np.allclose(lr, rl)
    assert lr[inter_start + 5] == 1.0
    assert lr[inter_start + 6] == 1.0
    assert lr[inter_start + 3] > 0.0  # non-zero wrist distance
    assert 0.0 < lr[inter_start + 4] < 1.0  # relative scale ratio

    with pytest.raises(ValueError):
        extract_feature_vector([])


def test_two_hand_relative_geometry_invariance_and_sensitivity():
    inter_start = HAND_FEATURE_SIZE * 2

    left_a = _make_hand("Left", offset=(0.1, 0.2, 0.0), scale=1.0)
    right_a = _make_hand("Right", offset=(0.3, 0.25, 0.05), scale=1.0)

    # Shift both hands together & scale uniformly -> all 133 features stay identical
    shift = (0.4, -0.1, 0.2)
    scale_factor = 2.5
    left_b = _make_hand(
        "Left",
        offset=(
            shift[0] + scale_factor * 0.1,
            shift[1] + scale_factor * 0.2,
            shift[2] + scale_factor * 0.0,
        ),
        scale=scale_factor * 1.0,
    )
    right_b = _make_hand(
        "Right",
        offset=(
            shift[0] + scale_factor * 0.3,
            shift[1] + scale_factor * 0.25,
            shift[2] + scale_factor * 0.05,
        ),
        scale=scale_factor * 1.0,
    )

    vec_a = extract_feature_vector([left_a, right_a])
    vec_b = extract_feature_vector([left_b, right_b])
    assert np.allclose(vec_a, vec_b, atol=1e-5)

    # Move only the right hand farther away -> local shapes stay same, inter-hand offset changes
    right_far = _make_hand("Right", offset=(0.9, 0.25, 0.05), scale=1.0)
    vec_far = extract_feature_vector([left_a, right_far])
    assert np.allclose(vec_a[:inter_start], vec_far[:inter_start], atol=1e-5)
    assert not np.allclose(vec_a[inter_start : inter_start + 4], vec_far[inter_start : inter_start + 4])
    assert vec_far[inter_start + 3] > vec_a[inter_start + 3]


def test_train_split_label_verification():
    verify_matching_labels(["A", "B"], ["A", "B"], ["A", "B"])
    with pytest.raises(ValueError, match="Validation labels"):
        verify_matching_labels(["A", "B"], ["A", "C"], ["A", "B"])
    with pytest.raises(ValueError, match="Testing labels"):
        verify_matching_labels(["A", "B"], ["A", "B"], ["A"])


# ---------------------------------------------------------------------------
# MediaPipe detector & model loader honesty checks
# ---------------------------------------------------------------------------


def test_mediapipe_detector_missing_task_file(tmp_path: Path):
    detector = MediaPipeHandDetector(model_path=tmp_path / "missing.task", max_hands=2)
    status = detector.get_status()
    assert status["ready"] is False
    assert status["reason"] == "landmarker_model_missing"
    assert status["mediapipe_version"] is not None

    with pytest.raises(DetectorNotReadyError):
        detector.detect(np.zeros((64, 64, 3), dtype=np.uint8))


def test_model_loader_missing_and_invalid_bundles(tmp_path: Path):
    missing = ISLAlphabetPredictor(tmp_path / "nope.joblib")
    assert missing.loaded is False
    assert missing.get_status()["reason"] == "model_not_found"
    with pytest.raises(ModelNotLoadedError):
        missing.predict(np.zeros(TOTAL_FEATURE_SIZE, dtype=np.float32))

    bad_keys = tmp_path / "bad_keys.joblib"
    joblib.dump({"wrong": 1}, bad_keys)
    assert ISLAlphabetPredictor(bad_keys).get_status()["reason"] == "invalid_model_bundle"

    bad_size = tmp_path / "bad_size.joblib"
    joblib.dump(
        {"model": _StubProbabilityClassifier([0.5, 0.5]), "labels": ["A", "B"], "feature_size": 126},
        bad_size,
    )
    assert ISLAlphabetPredictor(bad_size).get_status()["reason"] == "feature_size_mismatch"

    no_proba = tmp_path / "no_proba.joblib"
    joblib.dump(
        {"model": _StubNoProbaClassifier(), "labels": ["A", "B"], "feature_size": TOTAL_FEATURE_SIZE},
        no_proba,
    )
    assert ISLAlphabetPredictor(no_proba).get_status()["reason"] == "missing_predict_proba"


# ---------------------------------------------------------------------------
# Flask /api/recognition/predict endpoint scenarios
# ---------------------------------------------------------------------------


def test_predict_missing_and_invalid_requests(tmp_path: Path):
    pipeline = ISLRecognitionPipeline(
        hand_detector=_StubDetector(ready=False),
        predictor=ISLAlphabetPredictor(tmp_path / "missing.joblib"),
    )
    client = create_app("development", recognition_pipeline=pipeline).test_client()

    assert client.post("/api/recognition/predict").status_code == 400
    assert client.post("/api/recognition/predict", json={}).status_code == 400
    assert (
        client.post("/api/recognition/predict", json={"frame": "!!!bad!!!"}).status_code
        == 400
    )
    assert (
        client.post(
            "/api/recognition/predict",
            data={"wrong_field": (io.BytesIO(_encode_test_png()), "test.png")},
            content_type="multipart/form-data",
        ).status_code
        == 400
    )


def test_predict_detector_not_ready_returns_503(tmp_path: Path):
    pipeline = ISLRecognitionPipeline(
        hand_detector=_StubDetector(ready=False),
        predictor=ISLAlphabetPredictor(tmp_path / "missing.joblib"),
    )
    client = create_app("development", recognition_pipeline=pipeline).test_client()
    png = _encode_test_png()

    resp = client.post(
        "/api/recognition/predict",
        data={"frame": (io.BytesIO(png), "frame.png")},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 503
    data = resp.get_json()
    assert data["status"] == "detector_not_ready"
    assert data["prediction"] is None
    assert data["confidence"] is None


def test_predict_no_hand_detected(tmp_path: Path):
    pipeline = ISLRecognitionPipeline(
        hand_detector=_StubDetector(ready=True, hands=()),
        predictor=ISLAlphabetPredictor(tmp_path / "missing.joblib"),
    )
    client = create_app("development", recognition_pipeline=pipeline).test_client()
    b64 = base64.b64encode(_encode_test_png()).decode("ascii")

    resp = client.post("/api/recognition/predict", json={"frame": b64})
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["status"] == "no_hand_detected"
    assert data["hands_detected"] == 0
    assert data["prediction"] is None
    assert data["confidence"] is None


def test_predict_hand_detected_but_model_not_loaded(tmp_path: Path):
    pipeline = ISLRecognitionPipeline(
        hand_detector=_StubDetector(ready=True, hands=(_make_hand("Left"), _make_hand("Right"))),
        predictor=ISLAlphabetPredictor(tmp_path / "missing.joblib"),
    )
    client = create_app("development", recognition_pipeline=pipeline).test_client()
    b64 = "data:image/png;base64," + base64.b64encode(_encode_test_png()).decode("ascii")

    resp = client.post("/api/recognition/predict", json={"image": b64})
    assert resp.status_code == 503
    data = resp.get_json()
    assert data["status"] == "model_not_loaded"
    assert data["hands_detected"] == 2
    assert data["handedness"] == ["Left", "Right"]
    assert data["prediction"] is None
    assert data["confidence"] is None


def test_predict_recognized_and_low_confidence(tmp_path: Path):
    high_bundle = _save_stub_bundle(tmp_path / "high.joblib", [0.88, 0.09, 0.03], ["A", "B", "C"])
    low_bundle = _save_stub_bundle(tmp_path / "low.joblib", [0.42, 0.35, 0.23], ["A", "B", "C"])

    hands = (_make_hand("Left"), _make_hand("Right"))

    high_pipeline = ISLRecognitionPipeline(
        hand_detector=_StubDetector(ready=True, hands=hands),
        predictor=ISLAlphabetPredictor(high_bundle, confidence_threshold=0.70, top_k=3),
    )
    high_client = create_app("development", recognition_pipeline=high_pipeline).test_client()
    png = _encode_test_png()
    resp = high_client.post(
        "/api/recognition/predict",
        data={"frame": (io.BytesIO(png), "frame.png")},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["status"] == "recognized"
    assert data["prediction"] == "A"
    assert data["confidence"] == 0.88
    assert data["hands_detected"] == 2
    assert data["top_k"][0] == {"label": "A", "confidence": 0.88}

    low_pipeline = ISLRecognitionPipeline(
        hand_detector=_StubDetector(ready=True, hands=hands),
        predictor=ISLAlphabetPredictor(low_bundle, confidence_threshold=0.70, top_k=3),
    )
    low_client = create_app("development", recognition_pipeline=low_pipeline).test_client()
    resp_low = low_client.post(
        "/api/recognition/predict",
        data={"frame": (io.BytesIO(png), "frame.png")},
        content_type="multipart/form-data",
    )
    assert resp_low.status_code == 200
    low_data = resp_low.get_json()
    assert low_data["status"] == "low_confidence"
    assert low_data["prediction"] is None
    assert low_data["raw_prediction"] == "A"
    assert low_data["confidence"] == 0.42
