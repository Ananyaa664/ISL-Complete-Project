"""API blueprint registration."""

from flask import Flask

from app.routes.dictionary import dictionary_bp
from app.routes.health import health_bp
from app.routes.recognition import recognition_bp


def register_blueprints(app: Flask) -> None:
    """Register all API blueprints on the Flask app."""
    app.register_blueprint(health_bp, url_prefix="/api")
    app.register_blueprint(recognition_bp, url_prefix="/api/recognition")
    app.register_blueprint(dictionary_bp, url_prefix="/api/dictionary")
