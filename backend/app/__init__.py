"""Flask application factory."""

from pathlib import Path

from dotenv import load_dotenv
from flask import Flask

from app.config import get_config
from app.extensions import cors
from app.routes import register_blueprints

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def create_app(env_name: str | None = None) -> Flask:
    """Create and configure the Flask application instance."""
    load_dotenv(ENV_FILE)

    app = Flask(__name__)
    app.config.from_object(get_config(env_name))

    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
    )

    register_blueprints(app)

    return app
