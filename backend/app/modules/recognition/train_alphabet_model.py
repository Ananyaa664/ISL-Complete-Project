"""Training script for the ISL alphabet landmark classifier.

Run this script ONLY after placing a real labeled ISL alphabet image dataset at:

    backend/data/raw/isl_alphabet/
        A/
            img1.jpg
            ...
        B/
            ...

and a real MediaPipe ``hand_landmarker.task`` model at:

    backend/data/models/hand_landmarker.task

This script extracts 126-dim MediaPipe hand landmark features from every valid
image, trains a stratified scikit-learn RandomForestClassifier, prints genuine
evaluation metrics on a held-out test split, and saves a validated joblib bundle
compatible with ``ISLAlphabetPredictor``.

Usage (from ``backend/``):
    .venv\\Scripts\\python.exe -m app.modules.recognition.train_alphabet_model ^
        --dataset data/raw/isl_alphabet ^
        --landmarker data/models/hand_landmarker.task ^
        --output data/models/isl_alphabet_model.joblib
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
from pathlib import Path

import cv2
import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import train_test_split

from app.modules.recognition.feature_extractor import (
    TOTAL_FEATURE_SIZE,
    extract_feature_vector,
)
from app.modules.recognition.hand_detector import MediaPipeHandDetector

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def collect_features(
    dataset_dir: Path,
    detector: MediaPipeHandDetector,
) -> tuple[np.ndarray, np.ndarray, list[str], dict[str, int]]:
    """Extract normalized 126-dim vectors from every labeled dataset image."""
    if not dataset_dir.is_dir():
        raise FileNotFoundError(f"Dataset directory does not exist: {dataset_dir}")

    class_dirs = sorted([p for p in dataset_dir.iterdir() if p.is_dir()])
    if len(class_dirs) < 2:
        raise ValueError(
            f"Expected at least 2 class subdirectories in {dataset_dir}, "
            f"found {len(class_dirs)}."
        )

    labels = [p.name for p in class_dirs]
    features: list[np.ndarray] = []
    targets: list[int] = []
    stats = {"total_images": 0, "accepted": 0, "unreadable": 0, "no_hand": 0}

    for class_idx, class_dir in enumerate(class_dirs):
        for image_path in sorted(class_dir.iterdir()):
            if image_path.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            stats["total_images"] += 1
            bgr = cv2.imread(str(image_path))
            if bgr is None or bgr.size == 0:
                stats["unreadable"] += 1
                continue
            rgb = np.ascontiguousarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
            detection = detector.detect(rgb)
            if not detection.hands:
                stats["no_hand"] += 1
                continue
            vec = extract_feature_vector(detection.hands)
            features.append(vec)
            targets.append(class_idx)
            stats["accepted"] += 1

    if not features:
        raise RuntimeError(
            "No usable hand-landmark samples were extracted from the dataset."
        )

    return (
        np.vstack(features).astype(np.float32),
        np.asarray(targets, dtype=np.int64),
        labels,
        stats,
    )


def train_and_save(
    dataset_dir: Path,
    landmarker_path: Path,
    output_path: Path,
    *,
    test_size: float = 0.2,
    random_state: int = 42,
    n_estimators: int = 300,
) -> dict:
    """Train a genuine RandomForest classifier on real extracted landmarks."""
    detector = MediaPipeHandDetector(model_path=landmarker_path, max_hands=2)
    status = detector.get_status()
    if not status["ready"]:
        raise RuntimeError(
            f"Hand detector is not ready: {status['message']}"
        )

    try:
        X, y, labels, stats = collect_features(dataset_dir, detector)
    finally:
        detector.close()

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=test_size,
        random_state=random_state,
        stratify=y,
    )

    classifier = RandomForestClassifier(
        n_estimators=n_estimators,
        random_state=random_state,
        n_jobs=-1,
        class_weight="balanced",
    )
    classifier.fit(X_train, y_train)

    y_pred = classifier.predict(X_test)
    test_accuracy = float(accuracy_score(y_test, y_pred))
    report = classification_report(
        y_test,
        y_pred,
        target_names=labels,
        zero_division=0,
    )

    bundle = {
        "model": classifier,
        "labels": labels,
        "feature_size": TOTAL_FEATURE_SIZE,
        "metadata": {
            "algorithm": "RandomForestClassifier",
            "n_estimators": n_estimators,
            "trained_at_utc": datetime.now(timezone.utc).isoformat(),
            "dataset_dir": str(dataset_dir),
            "samples_total": int(len(X)),
            "samples_train": int(len(X_train)),
            "samples_test": int(len(X_test)),
            "test_accuracy": round(test_accuracy, 4),
            "extraction_stats": stats,
        },
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, output_path)

    print(f"Extraction stats: {stats}")
    print(f"Test accuracy: {test_accuracy:.4f}")
    print(report)
    print(f"Saved model bundle to: {output_path}")
    return bundle["metadata"]


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train an ISL alphabet landmark classifier from a real image dataset."
    )
    parser.add_argument("--dataset", type=Path, required=True, help="Path to labeled image folders.")
    parser.add_argument(
        "--landmarker",
        type=Path,
        default=Path("data/models/hand_landmarker.task"),
        help="Path to MediaPipe hand_landmarker.task file.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("data/models/isl_alphabet_model.joblib"),
        help="Destination path for the trained joblib model bundle.",
    )
    parser.add_argument("--test-size", type=float, default=0.2)
    parser.add_argument("--n-estimators", type=int, default=300)
    args = parser.parse_args()

    train_and_save(
        dataset_dir=args.dataset,
        landmarker_path=args.landmarker,
        output_path=args.output,
        test_size=args.test_size,
        n_estimators=args.n_estimators,
    )


if __name__ == "__main__":
    main()
