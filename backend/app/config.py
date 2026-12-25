"""Application configuration loaded from environment variables."""

import os
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(value: str | None) -> list[str]:
    if not value:
        return ["http://localhost:5173", "http://127.0.0.1:5173"]
    return [origin.strip() for origin in value.split(",") if origin.strip()]


def _resolve_path(value: str | None, default_relative: str) -> str:
    raw = (value or default_relative).strip()
    path = Path(raw)
    if not path.is_absolute():
        path = BACKEND_ROOT / path
    return str(path.resolve())


class BaseConfig:
    """Shared base configuration."""

    APP_NAME = "isl-backend"

    def __init__(self, env_name: str | None = None) -> None:
        self.ENV = env_name or os.getenv("FLASK_ENV", "development")
        self.HOST = os.getenv("FLASK_HOST", "127.0.0.1")
        self.PORT = int(os.getenv("FLASK_PORT") or "5000")
        self.DEBUG = _parse_bool(os.getenv("FLASK_DEBUG"), default=False)
        self.SECRET_KEY = os.getenv("SECRET_KEY", "dev-insecure-change-me")
        self.CORS_ORIGINS = _parse_origins(os.getenv("CORS_ORIGINS"))

        # ISL recognition settings (alphabet default preserved for compatibility)
        self.RECOGNITION_MODEL_PATH = _resolve_path(
            os.getenv("RECOGNITION_MODEL_PATH"),
            "data/models/isl_alphabet_model.joblib",
        )
        self.RECOGNITION_NUMBER_MODEL_PATH = _resolve_path(
            os.getenv("RECOGNITION_NUMBER_MODEL_PATH"),
            "data/models/isl_number_model.joblib",
        )
        self.RECOGNITION_WORD_MODEL_PATH = _resolve_path(
            os.getenv("RECOGNITION_WORD_MODEL_PATH"),
            "data/models/isl_word_model.joblib",
        )
        self.HAND_LANDMARKER_MODEL_PATH = _resolve_path(
            os.getenv("HAND_LANDMARKER_MODEL_PATH"),
            "data/models/hand_landmarker.task",
        )
        self.RECOGNITION_CONFIDENCE_THRESHOLD = float(
            os.getenv("RECOGNITION_CONFIDENCE_THRESHOLD") or "0.70"
        )
        self.RECOGNITION_NUMBER_CONFIDENCE_THRESHOLD = float(
            os.getenv("RECOGNITION_NUMBER_CONFIDENCE_THRESHOLD")
            or str(self.RECOGNITION_CONFIDENCE_THRESHOLD)
        )
        self.RECOGNITION_WORD_CONFIDENCE_THRESHOLD = float(
            os.getenv("RECOGNITION_WORD_CONFIDENCE_THRESHOLD") or "0.60"
        )
        self.RECOGNITION_WORD_SEQUENCE_LENGTH = int(
            os.getenv("RECOGNITION_WORD_SEQUENCE_LENGTH") or "20"
        )
        self.RECOGNITION_MAX_HANDS = int(
            os.getenv("RECOGNITION_MAX_HANDS") or "2"
        )
        self.RECOGNITION_MAX_IMAGE_BYTES = int(
            os.getenv("RECOGNITION_MAX_IMAGE_BYTES") or str(5 * 1024 * 1024)
        )
        self.RECOGNITION_MAX_DIMENSION = int(
            os.getenv("RECOGNITION_MAX_DIMENSION") or "1280"
        )
        self.RECOGNITION_MIN_DETECTION_CONFIDENCE = float(
            os.getenv("RECOGNITION_MIN_DETECTION_CONFIDENCE") or "0.50"
        )
        self.RECOGNITION_MIN_PRESENCE_CONFIDENCE = float(
            os.getenv("RECOGNITION_MIN_PRESENCE_CONFIDENCE") or "0.50"
        )
        self.RECOGNITION_TOP_K = int(os.getenv("RECOGNITION_TOP_K") or "3")
        # Allow slightly above raw image byte limit for multipart / base64 overhead
        self.MAX_CONTENT_LENGTH = int(self.RECOGNITION_MAX_IMAGE_BYTES * 3.0) + 65536


class DevelopmentConfig(BaseConfig):
    """Local development configuration."""

    def __init__(self, env_name: str | None = None) -> None:
        super().__init__(env_name=env_name or "development")
        self.DEBUG = _parse_bool(os.getenv("FLASK_DEBUG"), default=True)


class ProductionConfig(BaseConfig):
    """Production configuration."""

    def __init__(self, env_name: str | None = None) -> None:
        super().__init__(env_name=env_name or "production")
        self.DEBUG = False


CONFIG_MAP = {
    "development": DevelopmentConfig,
    "production": ProductionConfig,
}


def get_config(env_name: str | None = None) -> BaseConfig:
    """Return an initialized config instance for the requested environment name."""
    key = (env_name or os.getenv("FLASK_ENV", "development")).strip().lower()
    config_cls = CONFIG_MAP.get(key, BaseConfig)
    return config_cls(env_name=key)
