# ISL Recognition API

REST endpoints exposed by the Flask backend for Indian Sign Language (ISL) alphabet recognition.

> **Current Status:** The API, frame validator, MediaPipe Tasks `HandLandmarker` wrapper, 126-feature landmark extractor (supporting both one-handed and two-handed ISL signs), model loader, and training script are implemented and unit-tested. **Live recognition is not active yet** because two real binary model assets are not yet present in `backend/data/models/`:
>
> 1. `hand_landmarker.task` — official MediaPipe Hand Landmarker task asset.
> 2. `isl_alphabet_model.joblib` — trained scikit-learn classifier produced from a real labeled ISL alphabet dataset.

The API never generates fake predictions or fabricated confidence values.

---

## Endpoints

### `GET /api/recognition/status`

Returns honest readiness metadata for the MediaPipe detector and trained ISL classifier.

Example response when model assets are absent (`200 OK`):

```json
{
  "ready_for_inference": false,
  "feature_size": 126,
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
    "feature_size": 126,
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

## Feature Representation (126 floats)

Each frame is encoded into a fixed 126-element `float32` vector to support both one-handed and two-handed Indian Sign Language signs:

- `[0..62]` — Left hand (21 landmarks × `x, y, z`)
- `[63..125]` — Right hand (21 landmarks × `x, y, z`)
- Present hands are normalized relative to the wrist (landmark `0`) and scaled by the max Euclidean distance from the wrist.
- Absent hands are zero-padded.

---

## Enabling Genuine Recognition

1. Download the official MediaPipe `hand_landmarker.task` file and place it at:
   `backend/data/models/hand_landmarker.task`
2. Place a real labeled ISL alphabet image dataset at:
   `backend/data/raw/isl_alphabet/<LETTER>/*.jpg`
3. Train the classifier from `backend/`:
   ```powershell
   .\.venv\Scripts\python.exe -m app.modules.recognition.train_alphabet_model `
     --dataset data/raw/isl_alphabet `
     --landmarker data/models/hand_landmarker.task `
     --output data/models/isl_alphabet_model.joblib
   ```
4. Restart Flask and confirm `GET /api/recognition/status` reports `"ready_for_inference": true`.
