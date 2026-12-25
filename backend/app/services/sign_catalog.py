"""Shared, verified ISL sign catalog reusable across Dictionary, Learning, and Communicate.

All 26 alphabet entries (A-Z) are verified directly against the official
ISLRTC chart in ``documentation/ISL Alphabets.pdf`` and paired with cropped
reference images in ``assets/images/isl_alphabets/<LETTER>.png``.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
ASSETS_ROOT = PROJECT_ROOT / "assets"
ALPHABET_IMAGES_DIR = ASSETS_ROOT / "images" / "isl_alphabets"
NUMBER_IMAGES_DIR = ASSETS_ROOT / "images" / "isl_numbers"
SIGN_VIDEOS_DIR = ASSETS_ROOT / "videos" / "isl_words"

ISLRTC_SOURCE = (
    "Indian Sign Language Research and Training Centre (ISLRTC) — "
    "English Alphabets in Indian Sign Language (documentation/ISL Alphabets.pdf)"
)

ISLRTC_NUMBERS_SOURCE = (
    "Indian Sign Language Research and Training Centre (ISLRTC) — "
    "Numbers in Indian Sign Language (documentation/ISL 0-9.pdf)"
)

BRIDGECONN_SOURCE = (
    "Bridge Connectivity Solutions Pvt. Ltd. — Indian Sign Language Dictionary "
    "(bridgeconn/sign-dictionary-isl, CC BY-SA 4.0)"
)

CISLR_SOURCE = (
    "Exploration-Lab — CISLR (Corpus for Indian Sign Language Recognition, "
    "https://huggingface.co/datasets/Exploration-Lab/CISLR, AFL-3.0; "
    "resized H.264 MP4 via Angirekula/isl-isolated-40words)"
)

INCLUDE_SOURCE = (
    "AI4Bharat — INCLUDE: A Large Scale Dataset for Indian Sign Language Recognition "
    "(https://zenodo.org/records/4010759, CC-BY-4.0; "
    "resized H.264 MP4 via Angirekula/isl-isolated-40words)"
)


@dataclass(frozen=True)
class SignDefinition:
    """Immutable definition for a verified ISL sign entry."""

    id: str
    name: str
    title: str
    category: str  # "alphabet" | "number" | "word"
    letter: str
    handedness: str  # "one-handed" | "two-handed" | "unspecified"
    meaning: str
    description: str
    image_filename: str | None = None
    video_filename: str | None = None
    source: str = ISLRTC_SOURCE
    verified: bool = True


# Descriptions written directly from visual inspection of documentation/ISL Alphabets.pdf
ALPHABET_SIGN_DEFINITIONS: tuple[SignDefinition, ...] = (
    SignDefinition(
        id="alphabet-a",
        name="A",
        title="Letter A",
        category="alphabet",
        letter="A",
        handedness="two-handed",
        meaning="English alphabet letter 'A' in Indian Sign Language (ISL).",
        description=(
            "Form closed fists with both hands, extend both thumbs upward at an inward "
            "angle, and touch the thumb tips together to form an A-frame shape."
        ),
        image_filename="A.png",
    ),
    SignDefinition(
        id="alphabet-b",
        name="B",
        title="Letter B",
        category="alphabet",
        letter="B",
        handedness="two-handed",
        meaning="English alphabet letter 'B' in Indian Sign Language (ISL).",
        description=(
            "Curve the fingers and thumb of each hand into a rounded loop and bring "
            "both loops together side-by-side at the fingertips and thumb tips."
        ),
        image_filename="B.png",
    ),
    SignDefinition(
        id="alphabet-c",
        name="C",
        title="Letter C",
        category="alphabet",
        letter="C",
        handedness="one-handed",
        meaning="English alphabet letter 'C' in Indian Sign Language (ISL).",
        description=(
            "Hold one hand open and curve the fingers together with the thumb opposing "
            "below to form a sideways 'C' shape."
        ),
        image_filename="C.png",
    ),
    SignDefinition(
        id="alphabet-d",
        name="D",
        title="Letter D",
        category="alphabet",
        letter="D",
        handedness="two-handed",
        meaning="English alphabet letter 'D' in Indian Sign Language (ISL).",
        description=(
            "Hold one index finger straight up vertically; curve the index finger and "
            "thumb of the other hand to touch the top and middle of the vertical finger."
        ),
        image_filename="D.png",
    ),
    SignDefinition(
        id="alphabet-e",
        name="E",
        title="Letter E",
        category="alphabet",
        letter="E",
        handedness="two-handed",
        meaning="English alphabet letter 'E' in Indian Sign Language (ISL).",
        description=(
            "Extend the index finger of both hands, angle them inward toward each other, "
            "and touch the fingertips together at the top."
        ),
        image_filename="E.png",
    ),
    SignDefinition(
        id="alphabet-f",
        name="F",
        title="Letter F",
        category="alphabet",
        letter="F",
        handedness="two-handed",
        meaning="English alphabet letter 'F' in Indian Sign Language (ISL).",
        description=(
            "Extend the index and middle fingers together on both hands and cross one "
            "pair cleanly over the other at an angle."
        ),
        image_filename="F.png",
    ),
    SignDefinition(
        id="alphabet-g",
        name="G",
        title="Letter G",
        category="alphabet",
        letter="G",
        handedness="two-handed",
        meaning="English alphabet letter 'G' in Indian Sign Language (ISL).",
        description=(
            "Close both hands into fists and stack one fist directly on top of the other."
        ),
        image_filename="G.png",
    ),
    SignDefinition(
        id="alphabet-h",
        name="H",
        title="Letter H",
        category="alphabet",
        letter="H",
        handedness="two-handed",
        meaning="English alphabet letter 'H' in Indian Sign Language (ISL).",
        description=(
            "Hold one open palm facing outward/sideways and slide the flat fingers of "
            "the other hand outward across the palm."
        ),
        image_filename="H.png",
    ),
    SignDefinition(
        id="alphabet-i",
        name="I",
        title="Letter I",
        category="alphabet",
        letter="I",
        handedness="one-handed",
        meaning="English alphabet letter 'I' in Indian Sign Language (ISL).",
        description=(
            "Close the hand with the index finger extended and point the index fingertip "
            "toward the cheek below the eye."
        ),
        image_filename="I.png",
    ),
    SignDefinition(
        id="alphabet-j",
        name="J",
        title="Letter J",
        category="alphabet",
        letter="J",
        handedness="two-handed",
        meaning="English alphabet letter 'J' in Indian Sign Language (ISL).",
        description=(
            "Extend the thumb and index finger of one hand while touching/tracing along "
            "the index finger with the other hand's extended index finger."
        ),
        image_filename="J.png",
    ),
    SignDefinition(
        id="alphabet-k",
        name="K",
        title="Letter K",
        category="alphabet",
        letter="K",
        handedness="two-handed",
        meaning="English alphabet letter 'K' in Indian Sign Language (ISL).",
        description=(
            "Hold one index finger straight upright and bring the bent index knuckle of "
            "the other hand against its side to form a 'K' shape."
        ),
        image_filename="K.png",
    ),
    SignDefinition(
        id="alphabet-l",
        name="L",
        title="Letter L",
        category="alphabet",
        letter="L",
        handedness="one-handed",
        meaning="English alphabet letter 'L' in Indian Sign Language (ISL).",
        description=(
            "Extend the index finger straight up and the thumb outward at a 90-degree "
            "angle, keeping the remaining fingers curled into the palm."
        ),
        image_filename="L.png",
    ),
    SignDefinition(
        id="alphabet-m",
        name="M",
        title="Letter M",
        category="alphabet",
        letter="M",
        handedness="two-handed",
        meaning="English alphabet letter 'M' in Indian Sign Language (ISL).",
        description=(
            "Hold one open palm upright and place three extended fingers (index, "
            "middle, and ring) of the other hand across the center of the palm."
        ),
        image_filename="M.png",
    ),
    SignDefinition(
        id="alphabet-n",
        name="N",
        title="Letter N",
        category="alphabet",
        letter="N",
        handedness="two-handed",
        meaning="English alphabet letter 'N' in Indian Sign Language (ISL).",
        description=(
            "Hold one open palm upright and place two extended fingers (index and "
            "middle) of the other hand diagonally across the center of the palm."
        ),
        image_filename="N.png",
    ),
    SignDefinition(
        id="alphabet-o",
        name="O",
        title="Letter O",
        category="alphabet",
        letter="O",
        handedness="one-handed",
        meaning="English alphabet letter 'O' in Indian Sign Language (ISL).",
        description=(
            "Curve all fingers and the thumb of one hand inward until the fingertips "
            "meet the thumb tip to form a closed 'O' ring."
        ),
        image_filename="O.png",
    ),
    SignDefinition(
        id="alphabet-p",
        name="P",
        title="Letter P",
        category="alphabet",
        letter="P",
        handedness="two-handed",
        meaning="English alphabet letter 'P' in Indian Sign Language (ISL).",
        description=(
            "Hold one index finger straight up; form a circle with the thumb and index "
            "finger of the other hand and touch it to the top of the upright finger."
        ),
        image_filename="P.png",
    ),
    SignDefinition(
        id="alphabet-q",
        name="Q",
        title="Letter Q",
        category="alphabet",
        letter="Q",
        handedness="two-handed",
        meaning="English alphabet letter 'Q' in Indian Sign Language (ISL).",
        description=(
            "Form an 'O' ring with one hand's thumb and index finger and hook/insert the "
            "extended index finger of the other hand into the bottom of the ring."
        ),
        image_filename="Q.png",
    ),
    SignDefinition(
        id="alphabet-r",
        name="R",
        title="Letter R",
        category="alphabet",
        letter="R",
        handedness="two-handed",
        meaning="English alphabet letter 'R' in Indian Sign Language (ISL).",
        description=(
            "Hold one open palm upright and place the curled index finger of the other "
            "hand against the lower palm."
        ),
        image_filename="R.png",
    ),
    SignDefinition(
        id="alphabet-s",
        name="S",
        title="Letter S",
        category="alphabet",
        letter="S",
        handedness="two-handed",
        meaning="English alphabet letter 'S' in Indian Sign Language (ISL).",
        description=(
            "Curl the fingers of both hands and interlock the little fingers vertically."
        ),
        image_filename="S.png",
    ),
    SignDefinition(
        id="alphabet-t",
        name="T",
        title="Letter T",
        category="alphabet",
        letter="T",
        handedness="two-handed",
        meaning="English alphabet letter 'T' in Indian Sign Language (ISL).",
        description=(
            "Hold one index finger upright vertically and rest the other hand's "
            "extended index finger horizontally across the top to form a 'T'."
        ),
        image_filename="T.png",
    ),
    SignDefinition(
        id="alphabet-u",
        name="U",
        title="Letter U",
        category="alphabet",
        letter="U",
        handedness="one-handed",
        meaning="English alphabet letter 'U' in Indian Sign Language (ISL).",
        description=(
            "Extend the two outer upright digits upward with a narrow gap between them "
            "while folding the middle fingers down into the palm."
        ),
        image_filename="U.png",
    ),
    SignDefinition(
        id="alphabet-v",
        name="V",
        title="Letter V",
        category="alphabet",
        letter="V",
        handedness="one-handed",
        meaning="English alphabet letter 'V' in Indian Sign Language (ISL).",
        description=(
            "Extend the index and middle fingers upward apart in a 'V' shape while "
            "curling the remaining fingers and thumb."
        ),
        image_filename="V.png",
    ),
    SignDefinition(
        id="alphabet-w",
        name="W",
        title="Letter W",
        category="alphabet",
        letter="W",
        handedness="two-handed",
        meaning="English alphabet letter 'W' in Indian Sign Language (ISL).",
        description=(
            "Spread and interlace the extended fingers of both hands angled upward at "
            "roughly 45 degrees."
        ),
        image_filename="W.png",
    ),
    SignDefinition(
        id="alphabet-x",
        name="X",
        title="Letter X",
        category="alphabet",
        letter="X",
        handedness="two-handed",
        meaning="English alphabet letter 'X' in Indian Sign Language (ISL).",
        description=(
            "Extend the index finger from each closed hand and cross both index fingers "
            "at the center to form an 'X'."
        ),
        image_filename="X.png",
    ),
    SignDefinition(
        id="alphabet-y",
        name="Y",
        title="Letter Y",
        category="alphabet",
        letter="Y",
        handedness="two-handed",
        meaning="English alphabet letter 'Y' in Indian Sign Language (ISL).",
        description=(
            "Open the thumb and index finger of one hand in a wide 'Y'/V-crotch and "
            "trace/place the other index finger down through the fork."
        ),
        image_filename="Y.png",
    ),
    SignDefinition(
        id="alphabet-z",
        name="Z",
        title="Letter Z",
        category="alphabet",
        letter="Z",
        handedness="two-handed",
        meaning="English alphabet letter 'Z' in Indian Sign Language (ISL).",
        description=(
            "Hold one flat palm upright vertically and press the fingertips of the "
            "other flat horizontal hand perpendicular against the vertical palm."
        ),
        image_filename="Z.png",
    ),
)

# Descriptions written directly from visual inspection of documentation/ISL 0-9.pdf
NUMBER_SIGN_DEFINITIONS: tuple[SignDefinition, ...] = (
    SignDefinition(
        id="number-0",
        name="0",
        title="Number 0",
        category="number",
        letter="0",
        handedness="one-handed",
        meaning="Numeral '0' (zero) in Indian Sign Language (ISL).",
        description="Curve all fingers and thumb together into a closed 'O' ring.",
        image_filename="0.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
    SignDefinition(
        id="number-1",
        name="1",
        title="Number 1",
        category="number",
        letter="1",
        handedness="one-handed",
        meaning="Numeral '1' (one) in Indian Sign Language (ISL).",
        description="Extend the index finger straight upward with the other fingers curled into the palm.",
        image_filename="1.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
    SignDefinition(
        id="number-2",
        name="2",
        title="Number 2",
        category="number",
        letter="2",
        handedness="one-handed",
        meaning="Numeral '2' (two) in Indian Sign Language (ISL).",
        description="Extend the index and middle fingers upward in a 'V' shape with the remaining fingers curled.",
        image_filename="2.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
    SignDefinition(
        id="number-3",
        name="3",
        title="Number 3",
        category="number",
        letter="3",
        handedness="one-handed",
        meaning="Numeral '3' (three) in Indian Sign Language (ISL).",
        description="Extend the index, middle, and ring fingers upward while folding the thumb and little finger.",
        image_filename="3.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
    SignDefinition(
        id="number-4",
        name="4",
        title="Number 4",
        category="number",
        letter="4",
        handedness="one-handed",
        meaning="Numeral '4' (four) in Indian Sign Language (ISL).",
        description="Extend all four fingers upward and spread apart while folding the thumb across the palm.",
        image_filename="4.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
    SignDefinition(
        id="number-5",
        name="5",
        title="Number 5",
        category="number",
        letter="5",
        handedness="one-handed",
        meaning="Numeral '5' (five) in Indian Sign Language (ISL).",
        description="Open the hand flat with all five digits (four fingers and thumb) extended and spread apart.",
        image_filename="5.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
    SignDefinition(
        id="number-6",
        name="6",
        title="Number 6",
        category="number",
        letter="6",
        handedness="one-handed",
        meaning="Numeral '6' (six) in Indian Sign Language (ISL).",
        description="Extend the little finger straight upward while curling the other fingers into a fist.",
        image_filename="6.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
    SignDefinition(
        id="number-7",
        name="7",
        title="Number 7",
        category="number",
        letter="7",
        handedness="one-handed",
        meaning="Numeral '7' (seven) in Indian Sign Language (ISL).",
        description="Bend/hook the index finger downward with the remaining fingers curled toward the palm.",
        image_filename="7.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
    SignDefinition(
        id="number-8",
        name="8",
        title="Number 8",
        category="number",
        letter="8",
        handedness="one-handed",
        meaning="Numeral '8' (eight) in Indian Sign Language (ISL).",
        description="Extend the thumb, index finger, and middle finger upward while curling the ring and little fingers.",
        image_filename="8.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
    SignDefinition(
        id="number-9",
        name="9",
        title="Number 9",
        category="number",
        letter="9",
        handedness="one-handed",
        meaning="Numeral '9' (nine) in Indian Sign Language (ISL).",
        description="Close the four fingers into a sideways fist with the thumb pointing downward.",
        image_filename="9.png",
        source=ISLRTC_NUMBERS_SOURCE,
    ),
)

# Common words: 12 verified videos from bridgeconn/sign-dictionary-isl (CC BY-SA 4.0),
# 2 verified videos from Exploration-Lab/CISLR (AFL-3.0), and
# 1 verified video from AI4Bharat/INCLUDE (CC-BY-4.0).
WORD_SIGN_DEFINITIONS: tuple[SignDefinition, ...] = (
    SignDefinition(
        id="word-hello",
        name="Hello",
        title="Hello",
        category="word",
        letter="H",
        handedness="two-handed",
        meaning="Greeting used to say hello in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="hello.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-goodbye",
        name="Goodbye",
        title="Goodbye",
        category="word",
        letter="G",
        handedness="two-handed",
        meaning="Farewell greeting used to say goodbye in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="goodbye.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-thank-you",
        name="Thank you",
        title="Thank you",
        category="word",
        letter="T",
        handedness="two-handed",
        meaning="Expression of gratitude ('thank' / 'thank you') in Indian Sign Language (ISL).",
        description="Reference video demonstration (gloss: 'thank') from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="thank_you.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-yes",
        name="Yes",
        title="Yes",
        category="word",
        letter="Y",
        handedness="one-handed",
        meaning="Affirmative response ('yes') in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="yes.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-no",
        name="No",
        title="No",
        category="word",
        letter="N",
        handedness="one-handed",
        meaning="Negative response ('no') in Indian Sign Language (ISL).",
        description=(
            "Reference video demonstration (gloss: 'no', clip CXEDTo1PXCg) "
            "from Exploration-Lab/CISLR (AFL-3.0)."
        ),
        video_filename="no.mp4",
        source=CISLR_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-sorry",
        name="Sorry",
        title="Sorry",
        category="word",
        letter="S",
        handedness="two-handed",
        meaning="Expression of apology ('sorry') in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="sorry.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-please",
        name="Please",
        title="Please",
        category="word",
        letter="P",
        handedness="one-handed",
        meaning="Polite request ('please') in Indian Sign Language (ISL).",
        description=(
            "Reference video demonstration (gloss: 'please', clip iGDJKo1-w5k) "
            "from Exploration-Lab/CISLR (AFL-3.0)."
        ),
        video_filename="please.mp4",
        source=CISLR_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-help",
        name="Help",
        title="Help",
        category="word",
        letter="H",
        handedness="two-handed",
        meaning="Request or offer of assistance ('help') in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="help.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-doctor",
        name="Doctor",
        title="Doctor",
        category="word",
        letter="D",
        handedness="two-handed",
        meaning="Medical professional ('doctor') in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="doctor.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-water",
        name="Water",
        title="Water",
        category="word",
        letter="W",
        handedness="one-handed",
        meaning="Drinking water ('water') in Indian Sign Language (ISL).",
        description="Reference video demonstration (gloss: 'water (1)') from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="water.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-food",
        name="Food",
        title="Food",
        category="word",
        letter="F",
        handedness="one-handed",
        meaning="Food / meal ('food') in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="food.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-mother",
        name="Mother",
        title="Mother",
        category="word",
        letter="M",
        handedness="one-handed",
        meaning="Female parent ('mother') in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="mother.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-father",
        name="Father",
        title="Father",
        category="word",
        letter="F",
        handedness="one-handed",
        meaning="Male parent ('father') in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="father.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-friend",
        name="Friend",
        title="Friend",
        category="word",
        letter="F",
        handedness="two-handed",
        meaning="Companion or friend ('friend') in Indian Sign Language (ISL).",
        description="Reference video demonstration from the CC BY-SA 4.0 ISL dictionary corpus.",
        video_filename="friend.mp4",
        source=BRIDGECONN_SOURCE,
        verified=True,
    ),
    SignDefinition(
        id="word-school",
        name="School",
        title="School",
        category="word",
        letter="S",
        handedness="two-handed",
        meaning="Educational institution ('school') in Indian Sign Language (ISL).",
        description=(
            "Reference video demonstration (gloss: 'school', clip MVI_3290) "
            "from AI4Bharat/INCLUDE (CC-BY-4.0)."
        ),
        video_filename="school.mp4",
        source=INCLUDE_SOURCE,
        verified=True,
    ),
)

ALL_SIGN_DEFINITIONS: tuple[SignDefinition, ...] = (
    ALPHABET_SIGN_DEFINITIONS + NUMBER_SIGN_DEFINITIONS + WORD_SIGN_DEFINITIONS
)


def serialize_sign(
    sign: SignDefinition,
    *,
    images_dir: Path = ALPHABET_IMAGES_DIR,
    numbers_dir: Path = NUMBER_IMAGES_DIR,
    videos_dir: Path = SIGN_VIDEOS_DIR,
) -> dict:
    """Serialize a sign entry, reporting media URLs ONLY when assets exist on disk."""
    if sign.category == "number":
        target_images_dir = numbers_dir
        media_prefix = "numbers"
    else:
        target_images_dir = images_dir
        media_prefix = "alphabets"

    image_available = bool(
        sign.image_filename and (target_images_dir / sign.image_filename).is_file()
    )
    video_available = bool(
        sign.video_filename and (videos_dir / sign.video_filename).is_file()
    )

    return {
        "id": sign.id,
        "name": sign.name,
        "title": sign.title,
        "category": sign.category,
        "letter": sign.letter,
        "handedness": sign.handedness,
        "meaning": sign.meaning,
        "description": sign.description,
        "source": sign.source,
        "verified": sign.verified,
        "image_available": image_available,
        "image_url": (
            f"/api/dictionary/media/{media_prefix}/{sign.image_filename}"
            if image_available
            else None
        ),
        "video_available": video_available,
        "video_url": (
            f"/api/dictionary/media/videos/{sign.video_filename}"
            if video_available
            else None
        ),
    }


def list_all_signs(
    *,
    images_dir: Path = ALPHABET_IMAGES_DIR,
    numbers_dir: Path = NUMBER_IMAGES_DIR,
    videos_dir: Path = SIGN_VIDEOS_DIR,
) -> list[dict]:
    """Return all serialized signs in the shared catalog."""
    return [
        serialize_sign(
            sign,
            images_dir=images_dir,
            numbers_dir=numbers_dir,
            videos_dir=videos_dir,
        )
        for sign in ALL_SIGN_DEFINITIONS
    ]


def get_sign_by_id(
    entry_id: str,
    *,
    images_dir: Path = ALPHABET_IMAGES_DIR,
    numbers_dir: Path = NUMBER_IMAGES_DIR,
    videos_dir: Path = SIGN_VIDEOS_DIR,
) -> dict | None:
    """Look up a single sign entry by its ID or exact letter/name."""
    target = entry_id.strip().lower()
    for sign in ALL_SIGN_DEFINITIONS:
        if sign.id.lower() == target or sign.name.lower() == target:
            return serialize_sign(
                sign,
                images_dir=images_dir,
                numbers_dir=numbers_dir,
                videos_dir=videos_dir,
            )
    return None
