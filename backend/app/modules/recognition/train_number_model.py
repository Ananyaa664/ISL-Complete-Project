"""Training entry point for the separate ISL Numbers (0–9) classifier.

Reuses the exact same 133-float two-hand MediaPipe feature pipeline and
stratified split safeguards as ``train_alphabet_model.py``, while saving to a
separate model artifact (``data/models/isl_number_model.joblib``) so the
working A–Z alphabet model is never overwritten.

Usage (from ``backend/``):
    .venv\\Scripts\\python.exe -m app.modules.recognition.train_number_model ^
        --dataset data/raw/isl_numbers ^
        --landmarker data/models/hand_landmarker.task ^
        --output data/models/isl_number_model.joblib

Or with pre-split folders:
    .venv\\Scripts\\python.exe -m app.modules.recognition.train_number_model ^
        --train-dir data/raw/isl_numbers/Training ^
        --val-dir data/raw/isl_numbers/Validation ^
        --test-dir data/raw/isl_numbers/Testing ^
        --landmarker data/models/hand_landmarker.task ^
        --output data/models/isl_number_model.joblib
"""

from __future__ import annotations

import argparse
from pathlib import Path

from app.modules.recognition.train_alphabet_model import train_and_save


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train a separate ISL Numbers (0–9) landmark classifier."
    )
    parser.add_argument("--train-dir", type=Path, help="Pre-split training directory (0–9 subfolders).")
    parser.add_argument("--val-dir", type=Path, help="Pre-split validation directory (0–9 subfolders).")
    parser.add_argument("--test-dir", type=Path, help="Pre-split held-out testing directory (0–9 subfolders).")
    parser.add_argument("--dataset", type=Path, help="Single labeled 0–9 dataset folder.")
    parser.add_argument(
        "--landmarker",
        type=Path,
        default=Path("data/models/hand_landmarker.task"),
        help="Path to MediaPipe hand_landmarker.task file.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("data/models/isl_number_model.joblib"),
        help="Destination path for the trained number joblib model bundle.",
    )
    parser.add_argument("--test-size", type=float, default=0.2)
    parser.add_argument("--val-size", type=float, default=0.1)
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
