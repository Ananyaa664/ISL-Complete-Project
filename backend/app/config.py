"""Application configuration loaded from environment variables."""

import os


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(value: str | None) -> list[str]:
    if not value:
        return ["http://localhost:5173", "http://127.0.0.1:5173"]
    return [origin.strip() for origin in value.split(",") if origin.strip()]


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
