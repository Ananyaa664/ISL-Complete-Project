"""Genuine ML model loader and predictor for ISL alphabet recognition.

This module never creates dummy classifiers or fabricated confidence scores.
When no trained model bundle exists on disk, ``loaded`` is ``False`` and
prediction calls raise ``ModelNotLoadedError``.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from app.modules.recognition.feature_extractor import TOTAL_FEATURE_SIZE

SUPPORTED_BUNDLE_KEYS = {"model", "labels", "feature_size"}


class ModelNotLoadedError(RuntimeError):
    """Raised when inference is requested without a valid trained model."""

    def __init__(self, message: str, *, reason: str = "model_not_found") -> None:
        super().__init__(message)
        self.message = message
        self.reason = reason


@dataclass(frozen=True)
class PredictionCandidate:
    """Single class label paired with its genuine model probability."""

    label: str
    confidence: float


@dataclass(frozen=True)
class PredictionResult:
    """Outcome of running a trained classifier on a 133-dim feature vector."""

    status: str  # "recognized" | "low_confidence"
    prediction: str | None
    raw_prediction: str
    confidence: float
    threshold: float
    top_k: tuple[PredictionCandidate, ...]


class ISLAlphabetPredictor:
    """Loads and executes a trained scikit-learn ISL model bundle."""

    def __init__(
        self,
        model_path: str | Path,
        *,
        confidence_threshold: float = 0.70,
        top_k: int = 3,
        expected_feature_size: int | None = TOTAL_FEATURE_SIZE,
        mode_label: str = "alphabet",
    ) -> None:
        self.model_path = Path(model_path)
        self.confidence_threshold = float(confidence_threshold)
        self.top_k = max(1, int(top_k))
        self.expected_feature_size = expected_feature_size
        self.mode_label = (mode_label or "sign").strip().lower()

        self._model: Any = None
        self._labels: tuple[str, ...] = ()
        self._feature_size: int | None = expected_feature_size
        self._metadata: dict[str, Any] = {}
        self._loaded: bool = False
        self._error_reason: str | None = None
        self._error_message: str | None = None

        self.load()

    @property
    def loaded(self) -> bool:
        return self._loaded

    def load(self) -> bool:
        """Load and validate the joblib model bundle from ``self.model_path``."""
        self._model = None
        self._labels = ()
        self._metadata = {}
        self._loaded = False
        self._error_reason = None
        self._error_message = None

        if not self.model_path.exists():
            self._error_reason = "model_not_found"
            self._error_message = (
                f"No trained ISL {self.mode_label} model found at '{self.model_path.name}'. "
                "Train and save a real model bundle before running recognition."
            )
            return False

        try:
            bundle = joblib.load(self.model_path)
        except Exception as exc:
            self._error_reason = "model_load_failed"
            self._error_message = f"Failed to load model file: {exc}"
            return False

        if not isinstance(bundle, dict) or not SUPPORTED_BUNDLE_KEYS.issubset(bundle.keys()):
            self._error_reason = "invalid_model_bundle"
            self._error_message = (
                "Model bundle must be a dictionary containing keys: "
                "'model', 'labels', and 'feature_size'."
            )
            return False

        estimator = bundle["model"]
        labels = bundle["labels"]
        feature_size = bundle["feature_size"]

        if self.expected_feature_size is not None and feature_size != self.expected_feature_size:
            self._error_reason = "feature_size_mismatch"
            self._error_message = (
                f"Model expects feature_size={feature_size}, "
                f"but pipeline produces {self.expected_feature_size}."
            )
            return False

        if not hasattr(estimator, "predict_proba"):
            self._error_reason = "missing_predict_proba"
            self._error_message = (
                "Loaded estimator must implement predict_proba() to report "
                "genuine model confidence."
            )
            return False

        if not isinstance(labels, (list, tuple)) or len(labels) < 2:
            self._error_reason = "invalid_labels"
            self._error_message = "Model bundle 'labels' must contain at least 2 classes."
            return False

        self._model = estimator
        self._labels = tuple(str(label) for label in labels)
        self._feature_size = int(feature_size)
        self._metadata = (
            dict(bundle["metadata"]) if isinstance(bundle.get("metadata"), dict) else {}
        )
        self._loaded = True
        return True

    def get_status(self) -> dict[str, Any]:
        """Return honest readiness and metadata summary for the classifier."""
        return {
            "loaded": self._loaded,
            "model_path": str(self.model_path),
            "model_exists": self.model_path.exists(),
            "reason": self._error_reason,
            "message": self._error_message,
            "num_classes": len(self._labels),
            "labels": list(self._labels),
            "feature_size": self._feature_size if self._feature_size is not None else TOTAL_FEATURE_SIZE,
            "confidence_threshold": self.confidence_threshold,
            "metadata": self._metadata,
        }

    def predict(self, feature_vector: np.ndarray) -> PredictionResult:
        """Predict ISL class and genuine probability confidence."""
        if not self._loaded or self._model is None:
            raise ModelNotLoadedError(
                self._error_message or "Trained ISL model is not loaded.",
                reason=self._error_reason or "model_not_found",
            )

        expected_size = (
            self._feature_size if self._feature_size is not None else TOTAL_FEATURE_SIZE
        )
        features = np.asarray(feature_vector, dtype=np.float32)
        if features.shape != (expected_size,):
            raise ValueError(
                f"Expected feature vector of shape ({expected_size},), "
                f"received {features.shape}."
            )
        if not np.all(np.isfinite(features)):
            raise ValueError("Feature vector contains non-finite values.")

        probabilities = np.asarray(
            self._model.predict_proba(features.reshape(1, -1))[0],
            dtype=np.float64,
        )
        if probabilities.shape[0] != len(self._labels):
            raise RuntimeError(
                f"Model returned {probabilities.shape[0]} probabilities "
                f"for {len(self._labels)} labels."
            )

        sorted_indices = np.argsort(probabilities)[::-1]
        top_indices = sorted_indices[: self.top_k]
        candidates = tuple(
            PredictionCandidate(
                label=self._labels[int(idx)],
                confidence=round(float(probabilities[int(idx)]), 4),
            )
            for idx in top_indices
        )

        best = candidates[0]
        is_confident = best.confidence >= self.confidence_threshold
        return PredictionResult(
            status="recognized" if is_confident else "low_confidence",
            prediction=best.label if is_confident else None,
            raw_prediction=best.label,
            confidence=best.confidence,
            threshold=self.confidence_threshold,
            top_k=candidates,
        )
