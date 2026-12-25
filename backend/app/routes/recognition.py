"""Flask API routes for Indian Sign Language (ISL) recognition.

Supports three modes:
- ``alphabet`` (default — preserves full backward compatibility)
- ``number`` (0–9 static signs)
- ``word`` (dynamic common words via temporal sequence endpoint)
"""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request

from app.modules.recognition import (
    ISLRecognitionPipeline,
    InvalidFrameError,
)

recognition_bp = Blueprint("recognition", __name__)

VALID_MODES = ("alphabet", "number", "word")


def _get_pipelines() -> dict[str, ISLRecognitionPipeline]:
    pipelines = current_app.extensions.get("recognition_pipelines")
    if isinstance(pipelines, dict) and pipelines:
        return pipelines
    return {"alphabet": current_app.extensions["recognition_pipeline"]}


def _resolve_mode(raw_mode: str | None) -> tuple[str | None, tuple | None]:
    mode = (raw_mode or "alphabet").strip().lower()
    if mode not in VALID_MODES:
        return None, (
            jsonify(
                {
                    "status": "invalid_mode",
                    "code": "invalid_mode",
                    "error": f"Unsupported mode '{raw_mode}'. Valid modes: {', '.join(VALID_MODES)}.",
                    "prediction": None,
                    "confidence": None,
                }
            ),
            400,
        )
    return mode, None


def _get_pipeline_for_mode(mode: str) -> tuple[ISLRecognitionPipeline | None, tuple | None]:
    pipelines = _get_pipelines()
    pipeline = pipelines.get(mode)
    if pipeline is None:
        return None, (
            jsonify(
                {
                    "status": "model_not_loaded",
                    "code": "mode_not_configured",
                    "mode": mode,
                    "error": f"Recognition mode '{mode}' is not configured on this server.",
                    "prediction": None,
                    "confidence": None,
                }
            ),
            503,
        )
    return pipeline, None


@recognition_bp.get("/status")
def recognition_status():
    """Return honest readiness status for the requested mode and all modes."""
    requested_mode = request.args.get("mode")
    mode, err_resp = _resolve_mode(requested_mode)
    if err_resp is not None:
        return err_resp

    pipelines = _get_pipelines()
    modes_status = {
        name: pipe.get_status() for name, pipe in pipelines.items()
    }

    target_status = modes_status.get(mode)
    if target_status is None:
        return (
            jsonify(
                {
                    "ready_for_inference": False,
                    "mode": mode,
                    "modes": modes_status,
                    "message": f"Recognition mode '{mode}' is not configured.",
                }
            ),
            200,
        )

    payload = dict(target_status)
    payload["mode"] = mode
    payload["modes"] = modes_status
    return jsonify(payload), 200


@recognition_bp.post("/predict")
def predict_sign():
    """Predict an ISL sign from a submitted webcam frame.

    Accepts optional ``mode`` (`alphabet` | `number` | `word`, default `alphabet`)
    via query param, form field, or JSON body.
    """
    raw_mode = request.args.get("mode")
    body = None
    if request.files:
        raw_mode = raw_mode or request.form.get("mode")
    else:
        body = request.get_json(silent=True)
        if isinstance(body, dict) and "mode" in body:
            raw_mode = body.get("mode")

    mode, err_resp = _resolve_mode(raw_mode)
    if err_resp is not None:
        return err_resp

    pipeline, pipe_err = _get_pipeline_for_mode(mode)
    if pipe_err is not None:
        return pipe_err

    if mode == "word" and not pipeline.predictor.loaded:
        model_status = pipeline.predictor.get_status()
        return (
            jsonify(
                {
                    "status": "model_not_loaded",
                    "mode": "word",
                    "prediction": None,
                    "raw_prediction": None,
                    "confidence": None,
                    "threshold": pipeline.predictor.confidence_threshold,
                    "hands_detected": None,
                    "handedness": [],
                    "top_k": [],
                    "message": model_status.get("message")
                    or "No trained ISL common-word sequence model is loaded yet.",
                }
            ),
            503,
        )

    try:
        if request.files:
            uploaded = request.files.get("frame") or request.files.get("image")
            if uploaded is None:
                return (
                    jsonify(
                        {
                            "status": "invalid_frame",
                            "code": "missing_frame_field",
                            "mode": mode,
                            "error": "Upload must include a file field named 'frame' or 'image'.",
                            "prediction": None,
                            "confidence": None,
                        }
                    ),
                    400,
                )
            raw_bytes = uploaded.read(pipeline.max_image_bytes + 1)
            result = pipeline.recognize_bytes(raw_bytes)
            payload = dict(result.payload)
            payload["mode"] = mode
            return jsonify(payload), result.http_status

        if not isinstance(body, dict):
            return (
                jsonify(
                    {
                        "status": "invalid_frame",
                        "code": "missing_frame",
                        "mode": mode,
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
                        "mode": mode,
                        "error": "JSON body must contain a 'frame' or 'image' base64 string.",
                        "prediction": None,
                        "confidence": None,
                    }
                ),
                400,
            )

        result = pipeline.recognize_base64(encoded_image)
        payload = dict(result.payload)
        payload["mode"] = mode
        return jsonify(payload), result.http_status

    except InvalidFrameError as exc:
        return (
            jsonify(
                {
                    "status": "invalid_frame",
                    "code": exc.code,
                    "mode": mode,
                    "error": exc.message,
                    "prediction": None,
                    "confidence": None,
                }
            ),
            exc.status_code,
        )


@recognition_bp.post("/predict-sequence")
def predict_word_sequence():
    """Predict a dynamic ISL common word from a sequence of webcam frames.

    Expects JSON body ``{ "frames": [base64_str, ...] }``.
    Returns ``503 model_not_loaded`` honestly when no trained word sequence
    model is present on disk.
    """
    pipeline, pipe_err = _get_pipeline_for_mode("word")
    if pipe_err is not None:
        return pipe_err

    body = request.get_json(silent=True)
    if not isinstance(body, dict) or not isinstance(body.get("frames"), list):
        return (
            jsonify(
                {
                    "status": "invalid_frame",
                    "code": "missing_frames",
                    "mode": "word",
                    "error": "JSON body must include a 'frames' array of base64-encoded images.",
                    "prediction": None,
                    "confidence": None,
                }
            ),
            400,
        )

    frames = body["frames"]
    if len(frames) == 0:
        return (
            jsonify(
                {
                    "status": "invalid_frame",
                    "code": "empty_sequence",
                    "mode": "word",
                    "error": "The 'frames' sequence must not be empty.",
                    "prediction": None,
                    "confidence": None,
                }
            ),
            400,
        )

    if not pipeline.predictor.loaded:
        model_status = pipeline.predictor.get_status()
        return (
            jsonify(
                {
                    "status": "model_not_loaded",
                    "mode": "word",
                    "prediction": None,
                    "raw_prediction": None,
                    "confidence": None,
                    "threshold": pipeline.predictor.confidence_threshold,
                    "sequence_length": len(frames),
                    "top_k": [],
                    "message": model_status.get("message")
                    or "No trained ISL common-word sequence model is loaded yet.",
                }
            ),
            503,
        )

    return (
        jsonify(
            {
                "status": "model_not_loaded",
                "mode": "word",
                "prediction": None,
                "confidence": None,
                "message": "Word sequence inference requires a trained temporal model bundle.",
            }
        ),
        503,
    )
