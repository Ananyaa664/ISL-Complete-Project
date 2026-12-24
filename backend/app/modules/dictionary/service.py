"""Dictionary lookup and filtering service built on the shared sign catalog."""

from __future__ import annotations

from pathlib import Path

from app.services.sign_catalog import (
    ALPHABET_IMAGES_DIR,
    ISLRTC_SOURCE,
    SIGN_VIDEOS_DIR,
    get_sign_by_id,
    list_all_signs,
)

VALID_CATEGORIES = {"all", "alphabet", "word"}


def query_dictionary_entries(
    *,
    query: str = "",
    category: str = "all",
    letter: str = "",
    images_dir: Path = ALPHABET_IMAGES_DIR,
    videos_dir: Path = SIGN_VIDEOS_DIR,
) -> dict:
    """Filter dictionary entries by search query, category, and starting letter."""
    normalized_query = (query or "").strip().lower()
    normalized_category = (category or "all").strip().lower()
    if normalized_category not in VALID_CATEGORIES:
        raise ValueError(
            f"Unsupported category '{category}'. Valid options: all, alphabet, word."
        )

    normalized_letter = (letter or "").strip().upper()
    if normalized_letter and (len(normalized_letter) != 1 or not normalized_letter.isalpha()):
        raise ValueError("Filter 'letter' must be a single alphabetic character A-Z.")

    all_entries = list_all_signs(images_dir=images_dir, videos_dir=videos_dir)
    counts = {
        "all": len(all_entries),
        "alphabet": sum(1 for item in all_entries if item["category"] == "alphabet"),
        "word": sum(1 for item in all_entries if item["category"] == "word"),
    }

    filtered = []
    for entry in all_entries:
        if normalized_category != "all" and entry["category"] != normalized_category:
            continue
        if normalized_letter and entry["letter"] != normalized_letter:
            continue
        if normalized_query:
            haystack = " ".join(
                [
                    entry["name"],
                    entry["title"],
                    entry["meaning"],
                    entry["description"],
                    entry["handedness"],
                ]
            ).lower()
            if normalized_query not in haystack:
                continue
        filtered.append(entry)

    return {
        "entries": filtered,
        "total": len(filtered),
        "counts": counts,
        "filters": {
            "q": query.strip(),
            "category": normalized_category,
            "letter": normalized_letter or None,
        },
        "source": ISLRTC_SOURCE,
    }


__all__ = [
    "ALPHABET_IMAGES_DIR",
    "SIGN_VIDEOS_DIR",
    "VALID_CATEGORIES",
    "get_sign_by_id",
    "query_dictionary_entries",
]
