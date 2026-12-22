# Indian Sign Language (ISL) Translation & Learning Application

A full-stack foundation for an Indian Sign Language (ISL) translation and learning platform built with **React + Vite** (frontend) and **Python Flask** (backend).

> **Status:** Foundation setup only. Application features (sign recognition, text-to-ISL, translation, speech, learning modules, and dictionary) have not been implemented yet.

## Project Structure

```text
ISL_COMPLETE_PROJECT/
├── frontend/          # React + Vite web application
├── backend/           # Python Flask API server
├── documentation/     # Architecture and technical documentation
├── assets/            # Shared media assets (images, videos, avatars, icons)
├── .gitignore         # Git ignore rules for Python and React/Node
└── README.md
```

### Planned Feature Modules

Both `frontend/src/features/` and `backend/app/modules/` include dedicated directories ready for incremental implementation:

| Domain | Frontend | Backend |
| --- | --- | --- |
| Webcam sign recognition | `frontend/src/features/recognition/` | `backend/app/modules/recognition/` |
| Text-to-ISL conversion | `frontend/src/features/text-to-isl/` | `backend/app/modules/text_to_isl/` |
| Multilingual translation | `frontend/src/features/translation/` | `backend/app/modules/translation/` |
| Speech (STT / TTS) | `frontend/src/features/speech/` | `backend/app/modules/speech/` |
| Learning modules | `frontend/src/features/learning/` | `backend/app/modules/learning/` |
| ISL dictionary | `frontend/src/features/dictionary/` | `backend/app/modules/dictionary/` |

See [documentation/architecture.md](documentation/architecture.md) for architectural notes and layer responsibilities.

## Prerequisites

- **Python** 3.10+ (verified with 3.13)
- **Node.js** 18+ and **npm** (verified with Node 24)

## Getting Started

### 1. Backend Setup (Flask)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python run.py
```

The API server runs at `http://127.0.0.1:5000`.

Health check endpoint:

```text
GET http://127.0.0.1:5000/api/health
```

> **Note (macOS/Linux):** Activate the virtual environment with `source .venv/bin/activate` and copy `.env.example` with `cp .env.example .env`.

> **Note (Windows PowerShell Execution Policy):** If `npm` is blocked by script execution policy, use `npm.cmd` instead of `npm` (or `.\.venv\Scripts\python.exe` instead of activating the venv).

### 2. Frontend Setup (React + Vite)

Open a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

The frontend dev server runs at `http://localhost:5173` and proxies `/api` requests to the Flask backend configured in `vite.config.js`.

## Scripts

### Frontend (`frontend/`)

- `npm run dev` — Start the Vite development server
- `npm run build` — Build the production bundle into `frontend/dist/`
- `npm run preview` — Preview the production build locally

### Backend (`backend/`)

- `python run.py` — Run the Flask development server
