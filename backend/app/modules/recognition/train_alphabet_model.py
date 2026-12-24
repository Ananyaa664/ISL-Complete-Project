"""Training script for the ISL alphabet landmark classifier.

Supports TWO dataset layouts:

1. **Pre-split directories (recommended — e.g. RealSign ISL dataset):**
   Training fits ONLY on ``--train-dir``. Validation (``--val-dir``) is used
   for model/hyperparameter selection. The test set (``--test-dir``) is kept
   strictly out of training and model selection, and evaluated ONCE on the
   final frozen model.

   Example layout::

       backend/data/raw/realsign_isl/
           Training/A..Z/*.jpg
           Validation/A..Z/*.jpg
           Testing/A..Z/*.jpg

2. **Single directory fallback (``--dataset``):**
   Splits a single labeled folder with a stratified train/validation/test split
   when pre-split directories are not provided.

Every image is encoded into a deterministic 133-float vector preserving both
individual hand shapes and relative 3D geometry between two hands.

Usage (from ``backend/``):
    .venv\\Scripts\\python.exe -m app.modules.recognition.train_alphabet_model ^
        --train-dir data/raw/realsign_isl/Training ^
        --val-dir data/raw/realsign_isl/Validation ^
        --test-dir data/raw/realsign_isl/Testing ^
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


def discover_class_labels(dataset_dir: Path) -> list[str]:
    """Return sorted subdirectory names representing class labels."""
    if not dataset_dir.is_dir():
        raise FileNotFoundError(f"Dataset directory does not exist: {dataset_dir}")

    class_dirs = sorted([p.name for p in dataset_dir.iterdir() if p.is_dir()])
    if len(class_dirs) < 2:
        raise ValueError(
            f"Expected at least 2 class subdirectories in {dataset_dir}, "
            f"found {len(class_dirs)}."
        )
    return class_dirs


def verify_matching_labels(
    train_labels: list[str],
    val_labels: list[str] | None = None,
    test_labels: list[str] | None = None,
) -> None:
    """Ensure every provided split directory contains the exact same classes."""
    if val_labels is not None and val_labels != train_labels:
        raise ValueError(
            f"Validation labels do not match training labels.\n"
            f"  train: {train_labels}\n"
            f"  val:   {val_labels}"
        )
    if test_labels is not None and test_labels != train_labels:
        raise ValueError(
            f"Testing labels do not match training labels.\n"
            f"  train: {train_labels}\n"
            f"  test:  {test_labels}"
        )


def collect_features(
    dataset_dir: Path,
    detector: MediaPipeHandDetector,
    *,
    expected_labels: list[str] | None = None,
) -> tuple[np.ndarray, np.ndarray, list[str], dict]:
    """Extract normalized 133-dim vectors from every labeled image in a folder."""
    labels = discover_class_labels(dataset_dir)
    if expected_labels is not None and labels != expected_labels:
        raise ValueError(
            f"Class labels in '{dataset_dir}' do not match expected labels.\n"
            f"  expected: {expected_labels}\n"
            f"  found:    {labels}"
        )

    features: list[np.ndarray] = []
    targets: list[int] = []
    stats: dict = {
        "total_images": 0,
        "accepted": 0,
        "unreadable": 0,
        "no_hand": 0,
        "one_hand": 0,
        "two_hands": 0,
        "per_class": {},
    }

    for class_idx, label in enumerate(labels):
        class_dir = dataset_dir / label
        class_stats = {
            "total": 0,
            "accepted": 0,
            "unreadable": 0,
            "no_hand": 0,
            "one_hand": 0,
            "two_hands": 0,
        }

        for image_path in sorted(class_dir.iterdir()):
            if not image_path.is_file() or image_path.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            stats["total_images"] += 1
            class_stats["total"] += 1

            bgr = cv2.imread(str(image_path))
            if bgr is None or bgr.size == 0:
                stats["unreadable"] += 1
                class_stats["unreadable"] += 1
                continue

            rgb = np.ascontiguousarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
            detection = detector.detect(rgb)
            hand_count = len(detection.hands)
            if hand_count == 0:
                stats["no_hand"] += 1
                class_stats["no_hand"] += 1
                continue

            if hand_count == 1:
                stats["one_hand"] += 1
                class_stats["one_hand"] += 1
            else:
                stats["two_hands"] += 1
                class_stats["two_hands"] += 1

            vec = extract_feature_vector(detection.hands)
            features.append(vec)
            targets.append(class_idx)
            stats["accepted"] += 1
            class_stats["accepted"] += 1

        stats["per_class"][label] = class_stats

    if not features:
        raise RuntimeError(
            f"No usable hand-landmark samples were extracted from '{dataset_dir}'."
        )

    return (
        np.vstack(features).astype(np.float32),
        np.asarray(targets, dtype=np.int64),
        labels,
        stats,
    )


def _evaluate_split(
    classifier: RandomForestClassifier,
    X: np.ndarray,
    y: np.ndarray,
    labels: list[str],
    split_name: str,
) -> tuple[float, str]:
    y_pred = classifier.predict(X)
    acc = float(accuracy_score(y, y_pred))
    report = classification_report(
        y,
        y_pred,
        labels=list(range(len(labels))),
        target_names=labels,
        zero_division=0,
    )
    print(f"\n=== {split_name} accuracy: {acc:.4f} ===")
    print(report)
    return acc, report


def train_and_save(
    *,
    landmarker_path: Path,
    output_path: Path,
    train_dir: Path | None = None,
    val_dir: Path | None = None,
    test_dir: Path | None = None,
    dataset_dir: Path | None = None,
    test_size: float = 0.2,
    val_size: float = 0.1,
    random_state: int = 42,
    n_estimators: int = 300,
) -> dict:
    """Train a genuine RandomForest classifier keeping test data strictly held out."""
    using_presplit = train_dir is not None or val_dir is not None or test_dir is not None
    if using_presplit:
        if train_dir is None or val_dir is None or test_dir is None:
            raise ValueError(
                "When using pre-split folders, provide all three: "
                "--train-dir, --val-dir, and --test-dir."
            )
        if dataset_dir is not None:
            raise ValueError(
                "Specify either (--train-dir, --val-dir, --test-dir) OR --dataset, not both."
            )
    elif dataset_dir is None:
        raise ValueError(
            "Provide either (--train-dir, --val-dir, --test-dir) or --dataset."
        )

    if using_presplit:
        train_labels = discover_class_labels(train_dir)  # type: ignore[arg-type]
        val_labels = discover_class_labels(val_dir)  # type: ignore[arg-type]
        test_labels = discover_class_labels(test_dir)  # type: ignore[arg-type]
        verify_matching_labels(train_labels, val_labels, test_labels)

    detector = MediaPipeHandDetector(model_path=landmarker_path, max_hands=2)
    status = detector.get_status()
    if not status["ready"]:
        raise RuntimeError(f"Hand detector is not ready: {status['message']}")

    try:
        if using_presplit:
            print(f"Extracting training features from: {train_dir}")
            X_train, y_train, labels, train_stats = collect_features(
                train_dir, detector  # type: ignore[arg-type]
            )
            print(f"Extracting validation features from: {val_dir}")
            X_val, y_val, _, val_stats = collect_features(
                val_dir, detector, expected_labels=labels  # type: ignore[arg-type]
            )
            print(f"Extracting test features from (held out): {test_dir}")
            X_test, y_test, _, test_stats = collect_features(
                test_dir, detector, expected_labels=labels  # type: ignore[arg-type]
            )
            extraction_stats = {
                "mode": "presplit",
                "train": train_stats,
                "validation": val_stats,
                "test": test_stats,
            }
            dataset_info = {
                "mode": "presplit",
                "train_dir": str(train_dir),
                "val_dir": str(val_dir),
                "test_dir": str(test_dir),
            }
        else:
            print(f"Extracting features from single folder: {dataset_dir}")
            X_all, y_all, labels, all_stats = collect_features(
                dataset_dir, detector  # type: ignore[arg-type]
            )
            X_train_val, X_test, y_train_val, y_test = train_test_split(
                X_all,
                y_all,
                test_size=test_size,
                random_state=random_state,
                stratify=y_all,
            )
            relative_val = val_size / (1.0 - test_size)
            X_train, X_val, y_train, y_val = train_test_split(
                X_train_val,
                y_train_val,
                test_size=relative_val,
                random_state=random_state,
                stratify=y_train_val,
            )
            extraction_stats = {"mode": "single_split", "all": all_stats}
            dataset_info = {"mode": "single_split", "dataset_dir": str(dataset_dir)}
    finally:
        detector.close()

    # Fit strictly on the training split. Validation and test sets are never fit on.
    classifier = RandomForestClassifier(
        n_estimators=n_estimators,
        random_state=random_state,
        n_jobs=-1,
        class_weight="balanced",
    )
    classifier.fit(X_train, y_train)

    # Validation split for model selection / inspection
    val_accuracy, _ = _evaluate_split(classifier, X_val, y_val, labels, "Validation")

    # Test split is strictly held out and evaluated once on the final chosen model
    test_accuracy, _ = _evaluate_split(classifier, X_test, y_test, labels, "Test (held out)")

    bundle = {
        "model": classifier,
        "labels": labels,
        "feature_size": TOTAL_FEATURE_SIZE,
        "metadata": {
            "algorithm": "RandomForestClassifier",
            "n_estimators": n_estimators,
            "random_state": random_state,
            "trained_at_utc": datetime.now(timezone.utc).isoformat(),
            "dataset": dataset_info,
            "samples_train": int(len(X_train)),
            "samples_val": int(len(X_val)),
            "samples_test": int(len(X_test)),
            "validation_accuracy": round(val_accuracy, 4),
            "test_accuracy": round(test_accuracy, 4),
            "test_set_used_for_training_or_selection": False,
            "extraction_stats": extraction_stats,
        },
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, output_path)
    print(f"Saved model bundle to: {output_path}")
    return bundle["metadata"]


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train an ISL alphabet landmark classifier from a real image dataset."
    )
    parser.add_argument("--train-dir", type=Path, help="Pre-split training directory (class subfolders).")
    parser.add_argument("--val-dir", type=Path, help="Pre-split validation directory (class subfolders).")
    parser.add_argument("--test-dir", type=Path, help="Pre-split held-out testing directory (class subfolders).")
    parser.add_argument("--dataset", type=Path, help="Single labeled dataset folder (alternative to pre-split dirs).")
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
    parser.add_argument("--test-size", type=float, default=0.2, help="Used only with --dataset.")
    parser.add_argument("--val-size", type=float, default=0.1, help="Used only with --dataset.")
    parser.add_argument("--n-estimators", type=int, default=300)
    parser.add_argument("--random-state", type=int, default=42)
    args = parser.parse_args()

    train_and_save(
        landmarker_path=args.landmarker,
        output_path=args.output,
        train_dir=args.train_dir,
        val_dir=args.val_dir,
        test_dir=args.test_dir,
        dataset_dir=args.dataset,
        test_size=args.test_size,
        val_size=args.val_size,
        random_state=args.random_state,
        n_estimators=args.n_estimators,
    )


if __name__ == "__main__":
    main()
