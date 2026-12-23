"""Flask API routes for Indian Sign Language (ISL) alphabet recognition."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request

from app.modules.recognition import (
    ISLRecognitionPipeline,
    InvalidFrameError,
)

recognition_bp = Blueprint("recognition", __name__)


def _get_pipeline() -> ISLRecognitionPipeline:
    return current_app.extensions["recognition_pipeline"]


@recognition_bp.get("/status")
def recognition_status():
    """Return honest readiness status for MediaPipe detector and ISL classifier."""
    pipeline = _get_pipeline()
    return jsonify(pipeline.get_status()), 200


@recognition_bp.post("/predict")
def predict_sign():
    """Predict an ISL alphabet from a submitted webcam frame.

    Accepts either:
    - ``multipart/form-data`` with file field ``frame`` or ``image``
    - ``application/json`` with base64 string field ``frame`` or ``image``
      (raw base64 or ``data:image/...;base64,...`` URI)
    """
    pipeline = _get_pipeline()

    try:
        if request.files:
            uploaded = request.files.get("frame") or request.files.get("image")
            if uploaded is None:
                return (
                    jsonify(
                        {
                            "status": "invalid_frame",
                            "code": "missing_frame_field",
                            "error": "Upload must include a file field named 'frame' or 'image'.",
                            "prediction": None,
                            "confidence": None,
                        }
                    ),
                    400,
                )
            raw_bytes = uploaded.read(pipeline.max_image_bytes + 1)
            result = pipeline.recognize_bytes(raw_bytes)
            return jsonify(result.payload), result.http_status

        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return (
                jsonify(
                    {
                        "status": "invalid_frame",
                        "code": "missing_frame",
                        "error": (
                            "Request must provide an image via multipart form-data "
                            "('frame'/'image') or JSON body with a base64 'frame'/'image' string."
                        ),
                        "prediction": None,
                        "confidence": None,
                    }
                ),
                400,
            )

        encoded_image = body.get("frame") if "frame" in body else body.get("image")
        if encoded_image is None:
            return (
                jsonify(
                    {
                        "status": "invalid_frame",
                        "code": "missing_frame_field",
                        "error": "JSON body must contain a 'frame' or 'image' base64 string.",
                        "prediction": None,
                        "confidence": None,
                    }
                ),
                400,
            )

        result = pipeline.recognize_base64(encoded_image)
        return jsonify(result.payload), result.http_status

    except InvalidFrameError as exc:
        return (
            jsonify(
                {
                    "status": "invalid_frame",
                    "code": exc.code,
                    "error": exc.message,
                    "prediction": None,
                    "confidence": None,
                }
            ),
            exc.status_code,
        )
