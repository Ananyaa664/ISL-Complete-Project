"""Landmark normalization and fixed-length feature extraction for ISL signs.

Indian Sign Language (ISL) uses both one-handed and two-handed alphabet signs.
To represent both uniformly, every sample is encoded as a 126-element vector:

- Indices [0..62]:   Left hand  (21 landmarks * 3 coords: x, y, z)
- Indices [63..125]: Right hand (21 landmarks * 3 coords: x, y, z)

Present hands are normalized to be translation-invariant (relative to the wrist,
landmark 0) and scale-invariant (divided by the maximum Euclidean distance from
the wrist). Absent hands remain zero-padded.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

NUM_LANDMARKS = 21
NUM_COORDS = 3
HAND_FEATURE_SIZE = NUM_LANDMARKS * NUM_COORDS  # 63
MAX_HANDS = 2
TOTAL_FEATURE_SIZE = HAND_FEATURE_SIZE * MAX_HANDS  # 126
SCALE_EPSILON = 1e-6


@dataclass(frozen=True)
class LandmarkPoint:
    """Single 3D hand landmark in normalized image coordinates."""

    x: float
    y: float
    z: float


@dataclass(frozen=True)
class HandLandmarks:
    """One detected hand with handedness label and 21 3D landmarks."""

    landmarks: tuple[LandmarkPoint, ...]
    handedness: str = "Unknown"
    score: float = 0.0


def normalize_single_hand(landmarks: Sequence[LandmarkPoint]) -> np.ndarray:
    """Normalize 21 landmarks relative to wrist (0) and max radial distance."""
    if len(landmarks) != NUM_LANDMARKS:
        raise ValueError(
            f"Expected {NUM_LANDMARKS} hand landmarks, received {len(landmarks)}."
        )

    coords = np.array(
        [[pt.x, pt.y, pt.z] for pt in landmarks],
        dtype=np.float32,
    )
    if not np.all(np.isfinite(coords)):
        raise ValueError("Hand landmarks contain non-finite values.")

    wrist = coords[0]
    relative = coords - wrist

    distances = np.linalg.norm(relative, axis=1)
    max_distance = float(np.max(distances))
    if max_distance > SCALE_EPSILON:
        relative = relative / max_distance

    return relative.reshape(HAND_FEATURE_SIZE)


def extract_feature_vector(hands: Sequence[HandLandmarks]) -> np.ndarray:
    """Convert 1 or 2 detected hands into a deterministic 126-float feature vector.

    Slot assignment rules:
    1. A hand labeled ``"Left"`` is placed in slot 0 (indices 0..62).
    2. A hand labeled ``"Right"`` is placed in slot 1 (indices 63..125).
    3. If a hand has an unknown or duplicate handedness label, it fills the
       first remaining free slot (if any) rather than silently overwriting the
       other hand.
    """
    if not hands:
        raise ValueError("Cannot extract features from zero detected hands.")

    slots: list[np.ndarray | None] = [None, None]
    unassigned: list[np.ndarray] = []

    for hand in hands[:MAX_HANDS]:
        normalized = normalize_single_hand(hand.landmarks)
        label = (hand.handedness or "").strip().lower()
        if label == "left" and slots[0] is None:
            slots[0] = normalized
        elif label == "right" and slots[1] is None:
            slots[1] = normalized
        else:
            unassigned.append(normalized)

    for vec in unassigned:
        if slots[0] is None:
            slots[0] = vec
        elif slots[1] is None:
            slots[1] = vec

    left_vec = slots[0] if slots[0] is not None else np.zeros(HAND_FEATURE_SIZE, dtype=np.float32)
    right_vec = slots[1] if slots[1] is not None else np.zeros(HAND_FEATURE_SIZE, dtype=np.float32)

    return np.concatenate([left_vec, right_vec]).astype(np.float32, copy=False)
