"""Flask application factory."""

from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify

from app.config import get_config
from app.extensions import cors
from app.modules.recognition import (
    ISLAlphabetPredictor,
    ISLRecognitionPipeline,
    MediaPipeHandDetector,
)
from app.routes import register_blueprints

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def _build_recognition_pipelines(app: Flask) -> dict[str, ISLRecognitionPipeline]:
    detector = MediaPipeHandDetector(
        model_path=app.config["HAND_LANDMARKER_MODEL_PATH"],
        max_hands=app.config["RECOGNITION_MAX_HANDS"],
        min_detection_confidence=app.config["RECOGNITION_MIN_DETECTION_CONFIDENCE"],
        min_presence_confidence=app.config["RECOGNITION_MIN_PRESENCE_CONFIDENCE"],
    )
    alphabet_predictor = ISLAlphabetPredictor(
        model_path=app.config["RECOGNITION_MODEL_PATH"],
        confidence_threshold=app.config["RECOGNITION_CONFIDENCE_THRESHOLD"],
        top_k=app.config["RECOGNITION_TOP_K"],
        mode_label="alphabet",
    )
    number_predictor = ISLAlphabetPredictor(
        model_path=app.config["RECOGNITION_NUMBER_MODEL_PATH"],
        confidence_threshold=app.config["RECOGNITION_NUMBER_CONFIDENCE_THRESHOLD"],
        top_k=app.config["RECOGNITION_TOP_K"],
        mode_label="number",
    )
    word_predictor = ISLAlphabetPredictor(
        model_path=app.config["RECOGNITION_WORD_MODEL_PATH"],
        confidence_threshold=app.config["RECOGNITION_WORD_CONFIDENCE_THRESHOLD"],
        top_k=app.config["RECOGNITION_TOP_K"],
        expected_feature_size=None,
        mode_label="word",
    )
    common_kwargs = {
        "hand_detector": detector,
        "max_image_bytes": app.config["RECOGNITION_MAX_IMAGE_BYTES"],
        "max_dimension": app.config["RECOGNITION_MAX_DIMENSION"],
    }
    return {
        "alphabet": ISLRecognitionPipeline(predictor=alphabet_predictor, **common_kwargs),
        "number": ISLRecognitionPipeline(predictor=number_predictor, **common_kwargs),
        "word": ISLRecognitionPipeline(
            predictor=word_predictor,
            sequence_length=app.config["RECOGNITION_WORD_SEQUENCE_LENGTH"],
            **common_kwargs,
        ),
    }


def create_app(
    env_name: str | None = None,
    *,
    recognition_pipeline: ISLRecognitionPipeline | None = None,
    recognition_pipelines: dict[str, ISLRecognitionPipeline] | None = None,
) -> Flask:
    """Create and configure the Flask application instance."""
    load_dotenv(ENV_FILE)

    app = Flask(__name__)
    app.config.from_object(get_config(env_name))

    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
    )

    if recognition_pipelines is not None:
        pipelines = dict(recognition_pipelines)
    elif recognition_pipeline is not None:
        pipelines = {"alphabet": recognition_pipeline}
    else:
        pipelines = _build_recognition_pipelines(app)

    app.extensions["recognition_pipelines"] = pipelines
    # Backward-compatible reference to the default alphabet pipeline
    app.extensions["recognition_pipeline"] = pipelines.get("alphabet") or next(
        iter(pipelines.values())
    )

    @app.errorhandler(413)
    def handle_payload_too_large(_error):
        return (
            jsonify(
                {
                    "status": "invalid_frame",
                    "code": "frame_too_large",
                    "error": (
                        "Request exceeds the maximum allowed payload size "
                        f"({app.config['RECOGNITION_MAX_IMAGE_BYTES']} bytes image limit)."
                    ),
                    "prediction": None,
                    "confidence": None,
                }
            ),
            413,
        )

    register_blueprints(app)

    return app
