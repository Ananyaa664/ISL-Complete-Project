# Architecture Overview

This document outlines the initial architectural layout for the Indian Sign Language (ISL) translation and learning application.

## High-Level Design

The project separates the web client, API server, documentation, and shared static assets into top-level directories:

- `frontend/` — React + Vite single-page application communicating with the backend over HTTP/REST (and WebSockets in the future if needed for live sign streaming).
- `backend/` — Python Flask API built with the application factory pattern (`create_app`), environment-driven configuration, and blueprint-based routing.
- `documentation/` — Technical specs, architecture decisions, and future API documentation.
- `assets/` — Shared media files such as images, sign videos, 3D/2D avatars, and icons.

## Frontend Structure (`frontend/src/`)

- `api/` — HTTP client helpers for talking to the Flask backend.
- `features/` — Self-contained domain modules (each future feature can co-locate its components, API calls, hooks, and state here):
  - `recognition/` — Webcam capture, frame/landmark streaming, and sign prediction UI.
  - `text-to-isl/` — Text input and ISL visual/avatar playback.
  - `translation/` — Multilingual source/target language translation UI.
  - `speech/` — Microphone input (STT) and spoken output (TTS).
  - `learning/` — Structured lessons, quizzes, and progress tracking.
  - `dictionary/` — Searchable ISL sign dictionary.
- `components/` — Reusable UI primitives shared across features.
- `layouts/` — Page shells and navigation layouts.
- `hooks/` — Shared React hooks.
- `context/` — Shared application contexts/providers.
- `utils/` — Pure helper utilities.
- `styles/` — Shared stylesheets and design tokens.

## Backend Structure (`backend/`)

- `run.py` — Application entry point.
- `app/__init__.py` — Application factory, extension initialization, and blueprint registration.
- `app/config.py` — Environment-based configuration classes.
- `app/extensions.py` — Shared Flask extensions (currently `CORS`).
- `app/routes/` — Blueprint definitions grouped by API surface (currently `health.py` for `GET /api/health`).
- `app/modules/` — Domain packages aligned 1:1 with the frontend features:
  - `recognition/` — Frame/landmark processing and sign inference pipelines.
  - `text_to_isl/` — Text normalization, glossing, and ISL sequence mapping.
  - `translation/` — Multilingual translation integration.
  - `speech/` — Speech-to-text and text-to-speech integration.
  - `learning/` — Lesson content, assessments, and progress logic.
  - `dictionary/` — Sign metadata lookup and search logic.
- `app/services/` — Shared cross-module services (e.g., storage, caching).
- `app/models/` — Data models and schemas once persistence is introduced.
- `app/utils/` — Shared backend helpers.
- `data/` — Local datasets and model artifacts (`raw/`, `processed/`, `models/`). Contents are gitignored so large binaries are never committed.
- `tests/` — Automated backend test suite.

## Current API Surface

- `GET /api/health` — Returns service health metadata (`status`, `service`, `environment`).

## Configuration & Environment

- Backend settings are read from environment variables (see `backend/.env.example`).
- Frontend settings use Vite's `VITE_` prefix (see `frontend/.env.example`).
- During local development, Vite proxies `/api` requests to the Flask server (default `http://127.0.0.1:5000`).
