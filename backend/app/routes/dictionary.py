"""Flask API routes for the ISL Dictionary."""

from __future__ import annotations

from pathlib import Path

from flask import Blueprint, current_app, jsonify, request, send_from_directory

from app.modules.dictionary.service import (
    ALPHABET_IMAGES_DIR,
    SIGN_VIDEOS_DIR,
    get_sign_by_id,
    query_dictionary_entries,
)

dictionary_bp = Blueprint("dictionary", __name__)


def _media_dirs() -> tuple[Path, Path]:
    images_dir = Path(
        current_app.config.get("DICTIONARY_ALPHABET_IMAGES_DIR", ALPHABET_IMAGES_DIR)
    )
    videos_dir = Path(
        current_app.config.get("DICTIONARY_VIDEOS_DIR", SIGN_VIDEOS_DIR)
    )
    return images_dir, videos_dir


@dictionary_bp.get("/entries")
def list_dictionary_entries():
    """Return filtered ISL dictionary entries."""
    query = request.args.get("q", default="", type=str)
    category = request.args.get("category", default="all", type=str)
    letter = request.args.get("letter", default="", type=str)
    images_dir, videos_dir = _media_dirs()

    try:
        payload = query_dictionary_entries(
            query=query,
            category=category,
            letter=letter,
            images_dir=images_dir,
            videos_dir=videos_dir,
        )
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400

    return jsonify(payload), 200


@dictionary_bp.get("/entries/<entry_id>")
def get_dictionary_entry(entry_id: str):
    """Return a single ISL dictionary entry by ID or name."""
    images_dir, videos_dir = _media_dirs()
    entry = get_sign_by_id(entry_id, images_dir=images_dir, videos_dir=videos_dir)
    if entry is None:
        return jsonify({"error": f"Dictionary entry '{entry_id}' not found."}), 404
    return jsonify(entry), 200


@dictionary_bp.get("/media/alphabets/<path:filename>")
def serve_alphabet_image(filename: str):
    """Serve verified ISL alphabet reference images from assets/."""
    images_dir, _ = _media_dirs()
    target = (images_dir / filename).resolve()
    try:
        target.relative_to(images_dir.resolve())
    except ValueError:
        return jsonify({"error": "Invalid media path."}), 400

    if not target.is_file():
        return jsonify({"error": f"Reference image '{filename}' is not available."}), 404

    return send_from_directory(images_dir.resolve(), target.name)
