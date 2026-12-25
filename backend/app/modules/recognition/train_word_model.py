"""Temporal sequence training pipeline for ISL Common Words (dynamic signs).

Unlike static A–Z alphabets and 0–9 numbers, common ISL word signs involve
motion over time. This script expects a labeled directory of multi-signer
video clips (NOT a single reference video per word):

    backend/data/raw/isl_words/
        Hello/
            signer1_01.mp4
            signer2_01.mp4
            ...
        Thank you/
            ...

For each video, it samples ``sequence_length`` evenly spaced frames, extracts
the 133-float two-hand MediaPipe landmark vector per frame, builds a fixed
temporal summary vector (mean, std, start-to-end delta = 3 * 133 = 399 floats),
and trains a scikit-learn classifier with held-out evaluation.

Minimum requirement: at least 2 classes with >= 5 usable videos each before
training is allowed (to avoid misleading fake accuracy from 1-clip datasets).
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

VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}
SEQUENCE_FEATURE_MULTIPLIER = 3  # mean, std, delta (end - start)
SEQUENCE_FEATURE_SIZE = TOTAL_FEATURE_SIZE * SEQUENCE_FEATURE_MULTIPLIER  # 399
MIN_VIDEOS_PER_CLASS = 5


def summarize_landmark_sequence(sequence: np.ndarray) -> np.ndarray:
    """Convert a (T, 133) sequence into a fixed 399-float temporal feature vector."""
    arr = np.asarray(sequence, dtype=np.float32)
    if arr.ndim != 2 or arr.shape[1] != TOTAL_FEATURE_SIZE or arr.shape[0] < 1:
        raise ValueError(
            f"Expected sequence shape (T>=1, {TOTAL_FEATURE_SIZE}), received {arr.shape}."
        )
    mean_vec = np.mean(arr, axis=0)
    std_vec = np.std(arr, axis=0) if arr.shape[0] > 1 else np.zeros(TOTAL_FEATURE_SIZE, dtype=np.float32)
    delta_vec = arr[-1] - arr[0]
    return np.concatenate([mean_vec, std_vec, delta_vec]).astype(np.float32, copy=False)


def extract_video_sequence(
    video_path: Path,
    detector: MediaPipeHandDetector,
    *,
    sequence_length: int = 20,
) -> np.ndarray | None:
    """Sample frames from a video and return its (T, 133) landmark sequence."""
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return None
    try:
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if total_frames <= 0:
            return None
        indices = np.linspace(0, total_frames - 1, num=max(2, sequence_length), dtype=int)
        vectors: list[np.ndarray] = []
        for idx in indices:
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
            ok, bgr = cap.read()
            if not ok or bgr is None:
                continue
            rgb = np.ascontiguousarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
            detection = detector.detect(rgb)
            if not detection.hands:
                continue
            vectors.append(extract_feature_vector(detection.hands))
        if len(vectors) < 2:
            return None
        return np.vstack(vectors).astype(np.float32)
    finally:
        cap.release()


def train_word_model(
    dataset_dir: Path,
    landmarker_path: Path,
    output_path: Path,
    *,
    sequence_length: int = 20,
    test_size: float = 0.2,
    n_estimators: int = 300,
    random_state: int = 42,
) -> dict:
    """Train a temporal sequence classifier on multi-signer ISL word videos."""
    if not dataset_dir.is_dir():
        raise FileNotFoundError(f"Word dataset directory does not exist: {dataset_dir}")

    class_dirs = sorted([p for p in dataset_dir.iterdir() if p.is_dir()])
    if len(class_dirs) < 2:
        raise ValueError(
            f"Expected at least 2 word class directories in {dataset_dir}, found {len(class_dirs)}."
        )

    detector = MediaPipeHandDetector(model_path=landmarker_path, max_hands=2)
    if not detector.ready:
        raise RuntimeError(f"Hand detector not ready: {detector.get_status()['message']}")

    labels: list[str] = []
    X_list: list[np.ndarray] = []
    y_list: list[int] = []
    skipped_classes: dict[str, int] = {}

    try:
        for class_dir in class_dirs:
            videos = sorted(
                [p for p in class_dir.iterdir() if p.is_file() and p.suffix.lower() in VIDEO_EXTENSIONS]
            )
            class_features: list[np.ndarray] = []
            for vp in videos:
                seq = extract_video_sequence(vp, detector, sequence_length=sequence_length)
                if seq is not None:
                    class_features.append(summarize_landmark_sequence(seq))

            if len(class_features) < MIN_VIDEOS_PER_CLASS:
                skipped_classes[class_dir.name] = len(class_features)
                continue

            class_idx = len(labels)
            labels.append(class_dir.name)
            X_list.extend(class_features)
            y_list.extend([class_idx] * len(class_features))
    finally:
        detector.close()

    if len(labels) < 2:
        raise RuntimeError(
            f"Insufficient multi-video word data: need at least 2 classes with "
            f">={MIN_VIDEOS_PER_CLASS} usable videos each. Skipped={skipped_classes}"
        )

    X = np.vstack(X_list).astype(np.float32)
    y = np.asarray(y_list, dtype=np.int64)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=random_state, stratify=y
    )

    clf = RandomForestClassifier(
        n_estimators=n_estimators,
        random_state=random_state,
        n_jobs=-1,
        class_weight="balanced",
    )
    clf.fit(X_train, y_train)
    y_pred = clf.predict(X_test)
    acc = float(accuracy_score(y_test, y_pred))
    print(f"Word sequence test accuracy: {acc:.4f}")
    print(classification_report(y_test, y_pred, target_names=labels, zero_division=0))

    bundle = {
        "model": clf,
        "labels": labels,
        "feature_size": SEQUENCE_FEATURE_SIZE,
        "metadata": {
            "algorithm": "RandomForestClassifier (temporal mean/std/delta)",
            "sequence_length": sequence_length,
            "trained_at_utc": datetime.now(timezone.utc).isoformat(),
            "dataset_dir": str(dataset_dir),
            "samples_train": int(len(X_train)),
            "samples_test": int(len(X_test)),
            "test_accuracy": round(acc, 4),
            "skipped_insufficient_classes": skipped_classes,
        },
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, output_path)
    print(f"Saved word sequence model to: {output_path}")
    return bundle["metadata"]


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train an ISL common-word temporal sequence classifier from video clips."
    )
    parser.add_argument("--dataset", type=Path, required=True, help="Directory with <Word>/*.mp4 folders.")
    parser.add_argument("--landmarker", type=Path, default=Path("data/models/hand_landmarker.task"))
    parser.add_argument("--output", type=Path, default=Path("data/models/isl_word_model.joblib"))
    parser.add_argument("--sequence-length", type=int, default=20)
    parser.add_argument("--test-size", type=float, default=0.2)
    parser.add_argument("--n-estimators", type=int, default=300)
    parser.add_argument("--random-state", type=int, default=42)
    args = parser.parse_args()

    train_word_model(
        dataset_dir=args.dataset,
        landmarker_path=args.landmarker,
        output_path=args.output,
        sequence_length=args.sequence_length,
        test_size=args.test_size,
        n_estimators=args.n_estimators,
        random_state=args.random_state,
    )


if __name__ == "__main__":
    main()
