# AI Clinical Copilot — PRD

## Original Problem Statement
Build a full-stack AI-powered clinical decision support system that:
- Accepts patient data (structured + optional scans)
- Predicts Diabetes + Breast Cancer
- Provides explainable AI (SHAP)
- Generates LLM-based reports
- Supports Doctor Mode vs Patient Mode
Frontend: React + shadcn UI · Backend: FastAPI · DB: MongoDB · LLM: Claude Sonnet 4.5 (Emergent Universal Key) · ML: scikit-learn + SHAP.

## Architecture
- **Backend (FastAPI, single `server.py`)**: trains RandomForest models at startup, caches SHAP TreeExplainer, exposes `/api/auth/*`, `/api/predict`, `/api/predictions/*`, `/api/generate-report`, `/api/schema/{disease}`, `/api/health`.
- **ML**:
  - Diabetes — synthetic Pima-style dataset (n=1500, ~34% positive rate), accuracy ≈ 0.78.
  - Breast Cancer — sklearn `load_breast_cancer` 10 mean features, target flipped (1=malignant), accuracy ≈ 0.94.
- **LLM**: emergentintegrations `LlmChat` with `anthropic/claude-sonnet-4-5-20250929`. Doctor + Patient prompts. Reports cached per (prediction_id, mode) on the prediction document.
- **Auth**: JWT (HS256), bcrypt password hashes, 72h expiry.
- **Frontend**: React 19 + shadcn UI + framer-motion + recharts. Routes: `/login`, `/register`, `/` (Dashboard), `/predict`, `/results/:id`. Animated Doctor↔Patient mode toggle. SHAP horizontal bar chart and probability radial gauge.

## Personas
- **Clinician (Doctor)** — runs assessments, reviews technical SHAP-based AI notes.
- **Patient/Researcher** — reads simplified, calming explanations of the same prediction.

## Core Requirements (static)
1. JWT auth (register, login, me).
2. Multi-disease prediction (diabetes, breast cancer) with SHAP feature attributions.
3. LLM clinical note in two distinct modes (technical, plain-language).
4. Prediction history + delete.
5. Modern, premium clinical UI with consistent palette and motion.

## What's Been Implemented (2026-02 / iteration 1)
- ✅ Auth: register, login, me, protected routes, public-only redirects.
- ✅ Models trained at startup, SHAP cached, both diseases scoring clinically meaningful predictions.
- ✅ `/api/predict` validates strict per-disease schema and returns 422 on bad input.
- ✅ `/api/generate-report` with Claude Sonnet 4.5 (cached per mode).
- ✅ Frontend: split-screen Login/Register, Dashboard with hero + stats + disease cards + history, Predict form with disease tabs and patient context, Results page with mode toggle, SHAP bar chart, probability gauge, AI report card.
- ✅ All interactive elements have `data-testid`.
- ✅ Dashboard greeting handles "Dr." honorific correctly.

## Backlog (priority order)
- **P1** Image/scan upload (mammogram for cancer model) — currently flagged "coming soon".
- **P1** Export prediction + report as PDF for clinician handoff.
- **P2** Add hypertension and heart-disease models (third tab).
- **P2** Compare two assessments side-by-side (longitudinal patient view).
- **P2** Audit log of who opened which prediction (for compliance feel).
- **P3** Localization (Spanish/Hindi patient-mode reports).
- **P3** SHAP waterfall explainer (per-prediction breakdown view) in Doctor mode.

## Setup
- Dependencies installed: scikit-learn, shap, emergentintegrations, pyjwt, bcrypt (backend); framer-motion (frontend).
- Env vars in `/app/backend/.env`: `MONGO_URL`, `DB_NAME`, `EMERGENT_LLM_KEY`, `JWT_SECRET`.
- Demo user seeded: `demo@clinic.com / demo123` (see `/app/memory/test_credentials.md`).
