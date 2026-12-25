"""End-to-end ISL alphabet recognition pipeline orchestrator."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.modules.recognition.feature_extractor import (
    TOTAL_FEATURE_SIZE,
    extract_feature_vector,
)
from app.modules.recognition.frame_processor import (
    InvalidFrameError,
    decode_base64_image,
    decode_image_bytes,
)
from app.modules.recognition.model_loader import (
    ISLAlphabetPredictor,
    ModelNotLoadedError,
)


@dataclass(frozen=True)
class RecognitionResponse:
    """Structured pipeline response returned by the Flask recognition API."""

    http_status: int
    payload: dict[str, Any]


class ISLRecognitionPipeline:
    """Coordinates frame decoding, hand landmark detection, and ML inference."""

    def __init__(
        self,
        *,
        hand_detector: Any,
        predictor: ISLAlphabetPredictor,
        max_image_bytes: int = 5 * 1024 * 1024,
        max_dimension: int = 1280,
        sequence_length: int | None = None,
    ) -> None:
        self.hand_detector = hand_detector
        self.predictor = predictor
        self.max_image_bytes = int(max_image_bytes)
        self.max_dimension = int(max_dimension)
        self.sequence_length = int(sequence_length) if sequence_length is not None else None

    def get_status(self) -> dict[str, Any]:
        """Return honest readiness status for every stage of the pipeline."""
        detector_status = self.hand_detector.get_status()
        model_status = self.predictor.get_status()

        ready = bool(detector_status.get("ready") and model_status.get("loaded"))
        payload = {
            "ready_for_inference": ready,
            "feature_size": model_status.get("feature_size", TOTAL_FEATURE_SIZE),
            "max_image_bytes": self.max_image_bytes,
            "max_dimension": self.max_dimension,
            "detector": detector_status,
            "model": model_status,
        }
        if self.sequence_length is not None:
            payload["sequence_length"] = self.sequence_length
        return payload

    def recognize_base64(self, encoded_image: str) -> RecognitionResponse:
        """Run the pipeline on a base64-encoded image string (or data URL)."""
        raw_bytes = decode_base64_image(encoded_image, max_bytes=self.max_image_bytes)
        return self.recognize_bytes(raw_bytes)

    def recognize_bytes(self, raw_bytes: bytes) -> RecognitionResponse:
        """Run the pipeline on raw encoded image bytes (JPEG, PNG, WebP)."""
        frame = decode_image_bytes(
            raw_bytes,
            max_bytes=self.max_image_bytes,
            max_dimension=self.max_dimension,
        )

        detector_status = self.hand_detector.get_status()
        if not detector_status.get("ready"):
            return RecognitionResponse(
                http_status=503,
                payload={
                    "status": "detector_not_ready",
                    "prediction": None,
                    "raw_prediction": None,
                    "confidence": None,
                    "threshold": self.predictor.confidence_threshold,
                    "hands_detected": None,
                    "handedness": [],
                    "top_k": [],
                    "frame": {
                        "width": frame.width,
                        "height": frame.height,
                        "was_resized": frame.was_resized,
                    },
                    "message": detector_status.get("message")
                    or "MediaPipe hand landmark detector is not ready.",
                },
            )

        detection = self.hand_detector.detect(frame.rgb_image)
        if not detection.hands:
            return RecognitionResponse(
                http_status=200,
                payload={
                    "status": "no_hand_detected",
                    "prediction": None,
                    "raw_prediction": None,
                    "confidence": None,
                    "threshold": self.predictor.confidence_threshold,
                    "hands_detected": 0,
                    "handedness": [],
                    "top_k": [],
                    "frame": {
                        "width": frame.width,
                        "height": frame.height,
                        "was_resized": frame.was_resized,
                    },
                    "message": "No hands detected in the frame. Position your hand clearly inside the camera view.",
                },
            )

        handedness = [hand.handedness for hand in detection.hands]
        features = extract_feature_vector(detection.hands)

        if not self.predictor.loaded:
            model_status = self.predictor.get_status()
            return RecognitionResponse(
                http_status=503,
                payload={
                    "status": "model_not_loaded",
                    "prediction": None,
                    "raw_prediction": None,
                    "confidence": None,
                    "threshold": self.predictor.confidence_threshold,
                    "hands_detected": len(detection.hands),
                    "handedness": handedness,
                    "top_k": [],
                    "frame": {
                        "width": frame.width,
                        "height": frame.height,
                        "was_resized": frame.was_resized,
                    },
                    "message": model_status.get("message")
                    or "Trained ISL alphabet model is not loaded yet.",
                },
            )

        try:
            result = self.predictor.predict(features)
        except ModelNotLoadedError as exc:
            return RecognitionResponse(
                http_status=503,
                payload={
                    "status": "model_not_loaded",
                    "prediction": None,
                    "raw_prediction": None,
                    "confidence": None,
                    "threshold": self.predictor.confidence_threshold,
                    "hands_detected": len(detection.hands),
                    "handedness": handedness,
                    "top_k": [],
                    "frame": {
                        "width": frame.width,
                        "height": frame.height,
                        "was_resized": frame.was_resized,
                    },
                    "message": exc.message,
                },
            )

        if result.status == "low_confidence":
            message = (
                f"Low-confidence prediction ({result.confidence:.1%} < "
                f"{result.threshold:.0%} threshold). Hold the sign steady and retry."
            )
        else:
            message = f"Recognized ISL alphabet '{result.prediction}'."

        return RecognitionResponse(
            http_status=200,
            payload={
                "status": result.status,
                "prediction": result.prediction,
                "raw_prediction": result.raw_prediction,
                "confidence": result.confidence,
                "threshold": result.threshold,
                "hands_detected": len(detection.hands),
                "handedness": handedness,
                "top_k": [
                    {"label": c.label, "confidence": c.confidence}
                    for c in result.top_k
                ],
                "frame": {
                    "width": frame.width,
                    "height": frame.height,
                    "was_resized": frame.was_resized,
                },
                "message": message,
            },
        )


__all__ = [
    "ISLRecognitionPipeline",
    "InvalidFrameError",
    "RecognitionResponse",
]
