"""Dictionary lookup and filtering service built on the shared sign catalog."""

from __future__ import annotations

from pathlib import Path

from app.services.sign_catalog import (
    ALPHABET_IMAGES_DIR,
    ISLRTC_SOURCE,
    NUMBER_IMAGES_DIR,
    SIGN_VIDEOS_DIR,
    get_sign_by_id,
    list_all_signs,
)

VALID_CATEGORIES = {"all", "alphabet", "number", "word"}


def query_dictionary_entries(
    *,
    query: str = "",
    category: str = "all",
    letter: str = "",
    images_dir: Path = ALPHABET_IMAGES_DIR,
    numbers_dir: Path = NUMBER_IMAGES_DIR,
    videos_dir: Path = SIGN_VIDEOS_DIR,
) -> dict:
    """Filter dictionary entries by search query, category, and starting letter/digit."""
    normalized_query = (query or "").strip().lower()
    normalized_category = (category or "all").strip().lower()
    if normalized_category not in VALID_CATEGORIES:
        raise ValueError(
            f"Unsupported category '{category}'. Valid options: all, alphabet, number, word."
        )

    normalized_letter = (letter or "").strip().upper()
    if normalized_letter and (len(normalized_letter) != 1 or not normalized_letter.isalnum()):
        raise ValueError("Filter 'letter' must be a single alphanumeric character A-Z or 0-9.")

    all_entries = list_all_signs(
        images_dir=images_dir,
        numbers_dir=numbers_dir,
        videos_dir=videos_dir,
    )
    counts = {
        "all": len(all_entries),
        "alphabet": sum(1 for item in all_entries if item["category"] == "alphabet"),
        "number": sum(1 for item in all_entries if item["category"] == "number"),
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
                    entry["category"],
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
    "NUMBER_IMAGES_DIR",
    "SIGN_VIDEOS_DIR",
    "VALID_CATEGORIES",
    "get_sign_by_id",
    "query_dictionary_entries",
]
