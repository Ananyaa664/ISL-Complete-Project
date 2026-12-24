"""Landmark normalization and fixed-length feature extraction for ISL signs.

Indian Sign Language (ISL) uses both one-handed and two-handed alphabet signs.
Every sample is encoded as a deterministic 133-element ``float32`` vector that
preserves BOTH individual hand shape AND relative 3D geometry between hands:

- Indices [0..62]:    Left hand local shape (21 landmarks * 3 coords: x, y, z),
                      wrist-relative and divided by the left hand's max radial
                      distance from its wrist. Zero-padded if absent.
- Indices [63..125]:  Right hand local shape (21 landmarks * 3 coords: x, y, z),
                      wrist-relative and divided by the right hand's max radial
                      distance from its wrist. Zero-padded if absent.
- Indices [126..128]: Inter-hand wrist offset ``(right_wrist - left_wrist) / scale``
                      where ``scale = max(left_scale, right_scale)``. Zero when
                      fewer than two hands are detected.
- Index [129]:        Normalized Euclidean wrist-to-wrist distance
                      ``||right_wrist - left_wrist|| / scale``. Zero when fewer
                      than two hands are detected.
- Index [130]:        Relative hand scale ``left_scale / (left_scale + right_scale)``
                      in ``(0, 1)``. Zero when fewer than two hands are detected.
- Index [131]:        Left-hand presence indicator (``1.0`` or ``0.0``).
- Index [132]:        Right-hand presence indicator (``1.0`` or ``0.0``).

This representation is translation-invariant, uniform-scale-invariant, and
invariant to the order in which MediaPipe returns left/right hands.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

NUM_LANDMARKS = 21
NUM_COORDS = 3
HAND_FEATURE_SIZE = NUM_LANDMARKS * NUM_COORDS  # 63
MAX_HANDS = 2
INTER_HAND_FEATURE_SIZE = 7  # dx, dy, dz, dist, scale_ratio, left_present, right_present
TOTAL_FEATURE_SIZE = HAND_FEATURE_SIZE * MAX_HANDS + INTER_HAND_FEATURE_SIZE  # 133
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


def _landmarks_to_array(landmarks: Sequence[LandmarkPoint]) -> np.ndarray:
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
    return coords


def _normalize_coords(coords: np.ndarray) -> tuple[np.ndarray, np.ndarray, float]:
    wrist = coords[0]
    relative = coords - wrist
    distances = np.linalg.norm(relative, axis=1)
    max_distance = float(np.max(distances))
    if max_distance > SCALE_EPSILON:
        relative = relative / max_distance
    return relative.reshape(HAND_FEATURE_SIZE), wrist, max_distance


def normalize_single_hand(landmarks: Sequence[LandmarkPoint]) -> np.ndarray:
    """Normalize 21 landmarks relative to wrist (0) and max radial distance."""
    coords = _landmarks_to_array(landmarks)
    normalized, _, _ = _normalize_coords(coords)
    return normalized


def extract_feature_vector(hands: Sequence[HandLandmarks]) -> np.ndarray:
    """Convert 1 or 2 detected hands into a deterministic 133-float feature vector.

    Slot assignment rules:
    1. A hand labeled ``"Left"`` is placed in slot 0 (indices 0..62).
    2. A hand labeled ``"Right"`` is placed in slot 1 (indices 63..125).
    3. If a hand has an unknown or duplicate handedness label, it fills the
       first remaining free slot (if any) rather than silently overwriting the
       other hand.
    """
    if not hands:
        raise ValueError("Cannot extract features from zero detected hands.")

    slots: list[tuple[np.ndarray, np.ndarray, float] | None] = [None, None]
    unassigned: list[tuple[np.ndarray, np.ndarray, float]] = []

    for hand in hands[:MAX_HANDS]:
        coords = _landmarks_to_array(hand.landmarks)
        packed = _normalize_coords(coords)
        label = (hand.handedness or "").strip().lower()
        if label == "left" and slots[0] is None:
            slots[0] = packed
        elif label == "right" and slots[1] is None:
            slots[1] = packed
        else:
            unassigned.append(packed)

    for packed in unassigned:
        if slots[0] is None:
            slots[0] = packed
        elif slots[1] is None:
            slots[1] = packed

    left_slot = slots[0]
    right_slot = slots[1]

    left_vec = (
        left_slot[0]
        if left_slot is not None
        else np.zeros(HAND_FEATURE_SIZE, dtype=np.float32)
    )
    right_vec = (
        right_slot[0]
        if right_slot is not None
        else np.zeros(HAND_FEATURE_SIZE, dtype=np.float32)
    )

    inter_hand = np.zeros(INTER_HAND_FEATURE_SIZE, dtype=np.float32)
    if left_slot is not None:
        inter_hand[5] = 1.0
    if right_slot is not None:
        inter_hand[6] = 1.0

    if left_slot is not None and right_slot is not None:
        _, left_wrist, left_scale = left_slot
        _, right_wrist, right_scale = right_slot
        common_scale = max(left_scale, right_scale)
        if common_scale > SCALE_EPSILON:
            offset = (right_wrist - left_wrist) / common_scale
            inter_hand[0:3] = offset
            inter_hand[3] = float(np.linalg.norm(offset))
        scale_sum = left_scale + right_scale
        if scale_sum > SCALE_EPSILON:
            inter_hand[4] = float(left_scale / scale_sum)

    return np.concatenate([left_vec, right_vec, inter_hand]).astype(
        np.float32, copy=False
    )
