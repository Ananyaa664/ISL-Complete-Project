"""API blueprint registration."""

from flask import Flask

from app.routes.health import health_bp


def register_blueprints(app: Flask) -> None:
    """Register all API blueprints on the Flask app."""
    app.register_blueprint(health_bp, url_prefix="/api")
