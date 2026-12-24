# ISL Recognition API

REST endpoints exposed by the Flask backend for Indian Sign Language (ISL) alphabet recognition.

> **Current Status:** The API, frame validator, MediaPipe Tasks `HandLandmarker` wrapper, 133-feature landmark extractor (preserving both single-hand shape and two-hand relative 3D geometry for ISL signs), model loader, and pre-split training script are implemented and unit-tested. The MediaPipe `hand_landmarker.task` asset is installed locally; live recognition remains inactive until a trained `isl_alphabet_model.joblib` classifier is produced from a real labeled ISL alphabet dataset.

The API never generates fake predictions or fabricated confidence values.

---

## Endpoints

### `GET /api/recognition/status`

Returns honest readiness metadata for the MediaPipe detector and trained ISL classifier.

Example response when model assets are absent (`200 OK`):

```json
{
  "ready_for_inference": false,
  "feature_size": 133,
  "max_image_bytes": 5242880,
  "max_dimension": 1280,
  "detector": {
    "ready": false,
    "backend": "mediapipe.tasks.vision.HandLandmarker",
    "mediapipe_version": "1.5.0",
    "model_path": ".../backend/data/models/hand_landmarker.task",
    "model_exists": false,
    "max_hands": 2,
    "min_detection_confidence": 0.5,
    "min_presence_confidence": 0.5,
    "reason": "landmarker_model_missing",
    "message": "MediaPipe hand landmarker task file not found..."
  },
  "model": {
    "loaded": false,
    "model_path": ".../backend/data/models/isl_alphabet_model.joblib",
    "model_exists": false,
    "reason": "model_not_found",
    "message": "No trained ISL alphabet model found...",
    "num_classes": 0,
    "labels": [],
    "feature_size": 133,
    "confidence_threshold": 0.7,
    "metadata": {}
  }
}
```

### `POST /api/recognition/predict`

Accepts a single webcam frame via either:

- `multipart/form-data` with file field `frame` or `image` (JPEG, PNG, or WebP)
- `application/json` with base64 string field `frame` or `image` (raw base64 or `data:image/...;base64,...`)

#### Response Cases

| HTTP Status | `status` field | Meaning |
| --- | --- | --- |
| `200` | `recognized` | Hand(s) detected and genuine top-1 model probability >= threshold. `prediction` is set. |
| `200` | `low_confidence` | Hand(s) detected, model ran, but top-1 probability < threshold. `prediction` is `null`; `raw_prediction` and `confidence` hold the honest model output. |
| `200` | `no_hand_detected` | Valid frame, detector ran, zero hands found. `prediction` and `confidence` are `null`. |
| `400` | `invalid_frame` | Missing field, invalid base64, malformed data URL, corrupt image, or image smaller than `32x32`. |
| `413` | `invalid_frame` | Payload/image exceeds `RECOGNITION_MAX_IMAGE_BYTES` (default 5 MB). |
| `503` | `detector_not_ready` | MediaPipe `hand_landmarker.task` asset is missing or failed to initialize. |
| `503` | `model_not_loaded` | Hand(s) were detected (genuine `hands_detected` and `handedness` returned), but no valid trained classifier is loaded yet. |

Example `recognized` response (`200 OK`):

```json
{
  "status": "recognized",
  "prediction": "A",
  "raw_prediction": "A",
  "confidence": 0.88,
  "threshold": 0.7,
  "hands_detected": 2,
  "handedness": ["Left", "Right"],
  "top_k": [
    { "label": "A", "confidence": 0.88 },
    { "label": "B", "confidence": 0.09 },
    { "label": "C", "confidence": 0.03 }
  ],
  "frame": {
    "width": 640,
    "height": 480,
    "was_resized": false
  },
  "message": "Recognized ISL alphabet 'A'."
}
```

---

## Feature Representation (133 floats)

Each frame is encoded into a fixed 133-element `float32` vector to preserve both individual hand shapes and relative 3D geometry between two hands (translation-, uniform-scale-, and hand-order-invariant):

- `[0..62]` — Left hand local shape (21 landmarks × `x, y, z`, wrist-relative and scaled by left hand max radial distance; zero-padded if absent).
- `[63..125]` — Right hand local shape (21 landmarks × `x, y, z`, wrist-relative and scaled by right hand max radial distance; zero-padded if absent).
- `[126..128]` — Normalized inter-hand wrist offset `(right_wrist - left_wrist) / max(left_scale, right_scale)` (zero if < 2 hands).
- `[129]` — Normalized Euclidean wrist-to-wrist distance (zero if < 2 hands).
- `[130]` — Relative scale ratio `left_scale / (left_scale + right_scale)` (zero if < 2 hands).
- `[131]` — Left hand presence flag (`1.0` or `0.0`).
- `[132]` — Right hand presence flag (`1.0` or `0.0`).

---

## Enabling Genuine Recognition

1. Ensure the official MediaPipe `hand_landmarker.task` file is at:
   `backend/data/models/hand_landmarker.task`
2. Extract a real pre-split ISL alphabet dataset under `backend/data/raw/` (e.g. RealSign with separate `Training/`, `Validation/`, and `Testing/` folders).
3. Train the classifier from `backend/` (test set is strictly held out from training and model selection):
   ```powershell
   .\.venv\Scripts\python.exe -m app.modules.recognition.train_alphabet_model `
     --train-dir data/raw/realsign_isl/Training `
     --val-dir data/raw/realsign_isl/Validation `
     --test-dir data/raw/realsign_isl/Testing `
     --landmarker data/models/hand_landmarker.task `
     --output data/models/isl_alphabet_model.joblib
   ```
4. Restart Flask and confirm `GET /api/recognition/status` reports `"ready_for_inference": true`.
