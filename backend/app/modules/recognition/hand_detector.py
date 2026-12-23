"""MediaPipe Tasks HandLandmarker wrapper for ISL hand landmark extraction.

Uses the MediaPipe Tasks API (``mediapipe.tasks.python.vision.HandLandmarker``),
which is the supported API in MediaPipe 1.x (where ``mp.solutions`` has been
removed). Requires a real ``hand_landmarker.task`` model bundle on disk.

When the task model file is absent, this detector reports ``ready=False`` with
reason ``"landmarker_model_missing"`` and never fabricates landmarks.
"""

from __future__ import annotations

import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

from app.modules.recognition.feature_extractor import HandLandmarks, LandmarkPoint


class DetectorNotReadyError(RuntimeError):
    """Raised when hand landmark detection is invoked before initialization."""

    def __init__(self, message: str, *, reason: str = "detector_not_ready") -> None:
        super().__init__(message)
        self.message = message
        self.reason = reason


@dataclass(frozen=True)
class HandDetectionResult:
    """Result returned by MediaPipe for a single RGB frame."""

    hands: tuple[HandLandmarks, ...]
    image_width: int
    image_height: int


class MediaPipeHandDetector:
    """Thread-safe wrapper around MediaPipe Tasks ``HandLandmarker``."""

    def __init__(
        self,
        model_path: str | Path,
        *,
        max_hands: int = 2,
        min_detection_confidence: float = 0.5,
        min_presence_confidence: float = 0.5,
    ) -> None:
        self.model_path = Path(model_path)
        self.max_hands = max(1, min(2, int(max_hands)))
        self.min_detection_confidence = float(min_detection_confidence)
        self.min_presence_confidence = float(min_presence_confidence)

        self._lock = threading.Lock()
        self._mp: Any = None
        self._landmarker: Any = None
        self._mp_version: str | None = None
        self._ready = False
        self._error_reason: str | None = None
        self._error_message: str | None = None

        self.initialize()

    @property
    def ready(self) -> bool:
        return self._ready

    def initialize(self) -> bool:
        """Attempt to initialize the MediaPipe ``HandLandmarker``."""
        self.close()
        self._ready = False
        self._error_reason = None
        self._error_message = None

        try:
            import mediapipe as mp
            from mediapipe.tasks import python as mp_python
            from mediapipe.tasks.python import vision
        except Exception as exc:
            self._error_reason = "mediapipe_import_failed"
            self._error_message = f"MediaPipe could not be imported: {exc}"
            return False

        self._mp = mp
        self._mp_version = getattr(mp, "__version__", "unknown")

        if not self.model_path.exists():
            self._error_reason = "landmarker_model_missing"
            self._error_message = (
                f"MediaPipe hand landmarker task file not found at '{self.model_path.name}'. "
                "Download the official MediaPipe hand_landmarker.task asset and place it in "
                "backend/data/models/ to enable real hand landmark detection."
            )
            return False

        try:
            # Read bytes to avoid Windows non-ASCII/long-path issues in native C++ loader
            model_bytes = self.model_path.read_bytes()
            base_options = mp_python.BaseOptions(model_asset_buffer=model_bytes)
            options = vision.HandLandmarkerOptions(
                base_options=base_options,
                running_mode=vision.RunningMode.IMAGE,
                num_hands=self.max_hands,
                min_hand_detection_confidence=self.min_detection_confidence,
                min_hand_presence_confidence=self.min_presence_confidence,
            )
            self._landmarker = vision.HandLandmarker.create_from_options(options)
            self._ready = True
            return True
        except Exception as exc:
            self._landmarker = None
            self._error_reason = "landmarker_init_failed"
            self._error_message = f"Failed to initialize MediaPipe HandLandmarker: {exc}"
            return False

    def get_status(self) -> dict[str, Any]:
        """Return honest readiness status for the MediaPipe hand detector."""
        return {
            "ready": self._ready,
            "backend": "mediapipe.tasks.vision.HandLandmarker",
            "mediapipe_version": self._mp_version,
            "model_path": str(self.model_path),
            "model_exists": self.model_path.exists(),
            "max_hands": self.max_hands,
            "min_detection_confidence": self.min_detection_confidence,
            "min_presence_confidence": self.min_presence_confidence,
            "reason": self._error_reason,
            "message": self._error_message,
        }

    def detect(self, rgb_image: np.ndarray) -> HandDetectionResult:
        """Detect up to ``max_hands`` hands in a contiguous RGB uint8 image."""
        if not self._ready or self._landmarker is None or self._mp is None:
            raise DetectorNotReadyError(
                self._error_message or "MediaPipe hand detector is not ready.",
                reason=self._error_reason or "detector_not_ready",
            )

        if rgb_image.ndim != 3 or rgb_image.shape[2] != 3:
            raise ValueError(
                f"Expected HxWx3 RGB image array, received shape {rgb_image.shape}."
            )

        contiguous = np.ascontiguousarray(rgb_image, dtype=np.uint8)
        height, width = contiguous.shape[:2]
        mp_image = self._mp.Image(
            image_format=self._mp.ImageFormat.SRGB,
            data=contiguous,
        )

        with self._lock:
            result = self._landmarker.detect(mp_image)

        hand_landmarks_list = getattr(result, "hand_landmarks", None) or []
        handedness_list = getattr(result, "handedness", None) or []

        detected_hands: list[HandLandmarks] = []
        for idx, landmarks in enumerate(hand_landmarks_list):
            label = "Unknown"
            score = 0.0
            if idx < len(handedness_list) and handedness_list[idx]:
                category = handedness_list[idx][0]
                label = str(
                    getattr(category, "category_name", None)
                    or getattr(category, "display_name", None)
                    or "Unknown"
                )
                score = float(getattr(category, "score", 0.0))

            points = tuple(
                LandmarkPoint(x=float(lm.x), y=float(lm.y), z=float(lm.z))
                for lm in landmarks
            )
            detected_hands.append(
                HandLandmarks(landmarks=points, handedness=label, score=score)
            )

        return HandDetectionResult(
            hands=tuple(detected_hands),
            image_width=width,
            image_height=height,
        )

    def close(self) -> None:
        """Release underlying MediaPipe resources safely."""
        with self._lock:
            if self._landmarker is not None:
                try:
                    self._landmarker.close()
                finally:
                    self._landmarker = None
            self._ready = False
