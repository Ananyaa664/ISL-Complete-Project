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


def _build_recognition_pipeline(app: Flask) -> ISLRecognitionPipeline:
    detector = MediaPipeHandDetector(
        model_path=app.config["HAND_LANDMARKER_MODEL_PATH"],
        max_hands=app.config["RECOGNITION_MAX_HANDS"],
        min_detection_confidence=app.config["RECOGNITION_MIN_DETECTION_CONFIDENCE"],
        min_presence_confidence=app.config["RECOGNITION_MIN_PRESENCE_CONFIDENCE"],
    )
    predictor = ISLAlphabetPredictor(
        model_path=app.config["RECOGNITION_MODEL_PATH"],
        confidence_threshold=app.config["RECOGNITION_CONFIDENCE_THRESHOLD"],
        top_k=app.config["RECOGNITION_TOP_K"],
    )
    return ISLRecognitionPipeline(
        hand_detector=detector,
        predictor=predictor,
        max_image_bytes=app.config["RECOGNITION_MAX_IMAGE_BYTES"],
        max_dimension=app.config["RECOGNITION_MAX_DIMENSION"],
    )


def create_app(
    env_name: str | None = None,
    *,
    recognition_pipeline: ISLRecognitionPipeline | None = None,
) -> Flask:
    """Create and configure the Flask application instance."""
    load_dotenv(ENV_FILE)

    app = Flask(__name__)
    app.config.from_object(get_config(env_name))

    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
    )

    app.extensions["recognition_pipeline"] = (
        recognition_pipeline
        if recognition_pipeline is not None
        else _build_recognition_pipeline(app)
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
