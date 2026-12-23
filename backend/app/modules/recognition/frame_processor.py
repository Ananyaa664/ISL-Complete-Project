"""Frame validation, decoding, and preprocessing for webcam inputs."""

from __future__ import annotations

import base64
import binascii
from dataclasses import dataclass

import cv2
import numpy as np

MIN_IMAGE_DIMENSION = 32


class InvalidFrameError(ValueError):
    """Raised when an incoming image frame cannot be validated or decoded."""

    def __init__(
        self,
        message: str,
        *,
        code: str = "invalid_frame",
        status_code: int = 400,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


@dataclass(frozen=True)
class DecodedFrame:
    """Validated RGB frame ready for hand landmark detection."""

    rgb_image: np.ndarray
    width: int
    height: int
    original_width: int
    original_height: int
    was_resized: bool


def strip_data_url_prefix(encoded: str) -> str:
    """Remove a leading data URI prefix (e.g. ``data:image/jpeg;base64,``)."""
    trimmed = encoded.strip()
    if trimmed.startswith("data:"):
        if "," not in trimmed:
            raise InvalidFrameError(
                "Malformed data URL: missing comma separator before base64 payload.",
                code="invalid_data_url",
            )
        header, payload = trimmed.split(",", 1)
        if ";base64" not in header.lower():
            raise InvalidFrameError(
                "Data URL must be base64-encoded.",
                code="invalid_data_url",
            )
        return payload.strip()
    return trimmed


def decode_base64_image(encoded: str, *, max_bytes: int) -> bytes:
    """Validate and decode a base64-encoded image string into raw bytes."""
    if not isinstance(encoded, str) or not encoded.strip():
        raise InvalidFrameError(
            "Image payload must be a non-empty base64 string.",
            code="missing_frame",
        )

    payload = strip_data_url_prefix(encoded)
    if not payload:
        raise InvalidFrameError(
            "Base64 image payload is empty.",
            code="empty_frame",
        )

    # Fast rough upper-bound check before allocating decoded buffer
    estimated_bytes = (len(payload) * 3) // 4
    if estimated_bytes > max_bytes + 64:
        raise InvalidFrameError(
            f"Image exceeds the maximum allowed size of {max_bytes} bytes.",
            code="frame_too_large",
            status_code=413,
        )

    try:
        raw_bytes = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise InvalidFrameError(
            "Image payload is not valid base64 data.",
            code="invalid_base64",
        ) from exc

    if not raw_bytes:
        raise InvalidFrameError("Decoded image payload is empty.", code="empty_frame")
    if len(raw_bytes) > max_bytes:
        raise InvalidFrameError(
            f"Image exceeds the maximum allowed size of {max_bytes} bytes.",
            code="frame_too_large",
            status_code=413,
        )

    return raw_bytes


def decode_image_bytes(
    raw_bytes: bytes,
    *,
    max_bytes: int,
    max_dimension: int = 1280,
) -> DecodedFrame:
    """Decode raw image bytes into a validated contiguous RGB numpy array."""
    if not raw_bytes:
        raise InvalidFrameError("Image file is empty.", code="empty_frame")
    if len(raw_bytes) > max_bytes:
        raise InvalidFrameError(
            f"Image exceeds the maximum allowed size of {max_bytes} bytes.",
            code="frame_too_large",
            status_code=413,
        )

    buffer = np.frombuffer(raw_bytes, dtype=np.uint8)
    bgr_image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if bgr_image is None or bgr_image.size == 0:
        raise InvalidFrameError(
            "Unable to decode image bytes. Provide a valid JPEG, PNG, or WebP frame.",
            code="corrupt_image",
        )

    original_height, original_width = bgr_image.shape[:2]
    if (
        original_width < MIN_IMAGE_DIMENSION
        or original_height < MIN_IMAGE_DIMENSION
    ):
        raise InvalidFrameError(
            f"Image dimensions ({original_width}x{original_height}) are too small; "
            f"minimum is {MIN_IMAGE_DIMENSION}x{MIN_IMAGE_DIMENSION}.",
            code="image_too_small",
        )

    was_resized = False
    max_side = max(original_width, original_height)
    if max_dimension > 0 and max_side > max_dimension:
        scale = max_dimension / float(max_side)
        target_w = max(1, int(round(original_width * scale)))
        target_h = max(1, int(round(original_height * scale)))
        bgr_image = cv2.resize(bgr_image, (target_w, target_h), interpolation=cv2.INTER_AREA)
        was_resized = True

    height, width = bgr_image.shape[:2]
    rgb_image = np.ascontiguousarray(cv2.cvtColor(bgr_image, cv2.COLOR_BGR2RGB))

    return DecodedFrame(
        rgb_image=rgb_image,
        width=width,
        height=height,
        original_width=original_width,
        original_height=original_height,
        was_resized=was_resized,
    )
