# ASHA Awaaz (आशा आवाज़) — *Bolo. Bharo. Bhej do.*

**Live Demo:** https://asha-awaaz.onrender.com  
**Built by Team Spark** • Voice-first maternal and newborn health visit logging for rural ASHA workers in Bihar and Uttar Pradesh. Built with the MERN stack, Google Gemini structured audio/text extraction, deterministic rule-based clinical safety checks, offline-first IndexedDB queuing, and a mobile-first Hindi / English PWA.

---

## Key Features
- **Voice-First Visit Logging**: Record up to 60 seconds in Hindi, Bhojpuri, Maithili, Hinglish, or English medical terms with a live waveform and live captions.
- **Gemini AI + Deterministic Fallback**: Single-call structured JSON extraction via Gemini (`responseSchema`) with an automatic rule-based extractor when offline or rate-limited.
- **Hindi Read-Back & Voice Corrections**: Speaks a concise Hindi summary (`speechSynthesis`), supports voice/tap field corrections, and includes a 30-second Undo after saving.
- **Cross-Script Patient Matching**: Fuzzy Devanagari + Roman matching with duplicate-name disambiguation (never auto-guesses).
- **Rule-Based Safety Alerts**: Deterministic high-risk referral alerts (BP, severe anemia, fever, newborn danger signs) with non-diagnosis disclaimers.
- **Offline-First & Noise Resilient**: Queues records in IndexedDB (`सिंक बाकी` badge), auto-syncs on reconnect, and offers a big-button tap fallback form after repeated noisy recordings.

---

## Problem & Solution
ASHA workers visit 8–12 pregnant women and newborns daily, then spend ~2 hours in the evening manually typing visit records into English forms.

**ASHA Awaaz** reduces logging time from ~10 minutes per visit to **under 30 seconds** right outside the home:
1. **Speak naturally** in Hindi, Bhojpuri, Hinglish, or English (*"Sunita Devi ka teesra checkup ho gaya, BP normal hai, iron ki goli de di"*).
2. **Transcribe & Extract** in a single Gemini Flash call (`responseMimeType: "application/json"` + `responseSchema`) with an automatic deterministic rule-based fallback (`basic mode`) if offline/rate-limited/timed out.
3. **Auto-fill & Verify** an RCH/MCTS-style portal form with confidence coloring (green/amber/red), clinical risk alerts, fuzzy cross-script patient matching, and spoken Hindi read-back (`speechSynthesis`).
4. **Voice Confirm or Correct** (*"haan sahi hai"* / *"nahi, BP 110/70 hai"*) and save idempotently (online or queued offline in IndexedDB).

---

## Architecture

```mermaid
flowchart LR
    U[ASHA Worker Mobile PWA] -->|Audio / Text| API[Express API + Auth + Rate Limit]
    API -->|1. Audio/Text + Schema| G[Gemini Flash API]
    G -->|Timeout / Error / Invalid Key| FB[Deterministic Rule Fallback]
    G --> ENRICH[Enrichment Pipeline]
    FB --> ENRICH
    ENRICH --> NM[Devanagari + Roman Fuzzy Name Matcher]
    ENRICH --> RE[Rule-Based Clinical Risk Engine]
    ENRICH --> DR[Asia/Kolkata Date Resolver]
    ENRICH --> SB[Spoken Summary Builder]
    ENRICH -->|Structured JSON| U
    U -->|Confirm / Bulk Sync| DB[(MongoDB + Mongoose)]
    U -.->|Offline Queue + Draft Autosave| IDB[(IndexedDB)]
```

---

## Environment Variables

Create a `.env` file in the project root (see `.env.example`):

| Variable | Required | Description | Example |
|---|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection string | `mongodb://127.0.0.1:27017/asha-awaaz` |
| `GEMINI_API_KEY` | Yes | Google Gemini API key (if invalid/unavailable, text extraction uses rule-based fallback) | `AIza...` |
| `JWT_SECRET` | Yes | Secret for signing JWT tokens (min 16 chars) | `super_secret_jwt_key_32_chars_min` |
| `PORT` | Yes | Backend API port | `5000` |
| `CLIENT_URL` | Yes | Allowed CORS origin(s) | `http://localhost:5173` |
| `GEMINI_MODEL` | Yes | Gemini model ID | `gemini-3.1-flash-lite` |

---

## Quick Setup & Run

### Option A: Docker (One-Command Startup)
```bash
docker compose up --build
```
App + API will be live at `http://localhost:5000` (with MongoDB included). To run the standalone multi-stage container against MongoDB Atlas:
```bash
docker build -t asha-awaaz .
docker run -p 5000:5000 --env-file .env asha-awaaz
```

### Option B: Local Node.js
```bash
# 1. Install dependencies (root + backend + frontend)
npm install
npm run install:all

# 2. Configure environment
cp .env.example .env
# Edit .env with your MONGODB_URI, GEMINI_API_KEY, JWT_SECRET

# 3. Seed demo ASHA worker, 15 beneficiaries, and 20 visits
npm run seed

# 4. Run backend + frontend concurrently
npm run dev
```

- **Frontend PWA**: `http://localhost:5173`
- **Backend API**: `http://localhost:5000/api/health`
- **Demo Credentials**: Phone `9876543210` / Password `asha1234` (or click **Demo Mode** on the login page).

---

## Testing

```bash
# Run all backend (Jest + Supertest + 45-utterance fixture) and frontend (Vitest + RTL) tests
npm test
```

- **Backend**: 3 suites (59 tests), including `backend/tests/fixtures/utterances.json` with 45 labeled Hindi, Bhojpuri, Hinglish, English, Devanagari-digit, negation, multi-patient, prompt-injection, implausible-value, and non-visit utterances.
- **Frontend**: Vitest + React Testing Library (`6` tests) covering Hero/Demo UI, RiskBanner, GovVisitForm, per-field mic correction, live risk evaluation, and 2-failure tap fallback.

---

## API Reference (under `/api`)

All routes except `/health`, `/auth/register`, and `/auth/login` require `Authorization: Bearer <token>`.
Errors follow `{ success: false, code, message }`.

- `GET /health` — Server status
- `POST /auth/register`, `POST /auth/login`, `GET /auth/me` — ASHA worker authentication
- `POST /voice/process` — Multipart audio (`audio`, max 5 MB / 60s, processed in memory & discarded)
- `POST /voice/parse-text` — `{ text, preferredLanguage? }` → `{ transcript, extracted, confidences, matchedBeneficiaries, missingFields, warnings, risk, summaryText, visits }`
- `POST /voice/correct` — `{ currentDraft, correctionText, fieldHint? }` or multipart `audio` → updates only mentioned fields
- `GET /beneficiaries`, `GET /beneficiaries/search?q=`, `POST /beneficiaries`, `PUT /beneficiaries/:id`
- `POST /visits` (idempotent by `(ashaWorker, clientId)`), `POST /visits/bulk-sync` (offline queue with partial-failure 207 support), `GET /visits`, `GET /visits/:id`, `PUT /visits/:id`, `DELETE /visits/:id`
- `GET /dashboard/stats` — Visits today/week, high-risk alerts, minutes saved, incentive-eligible count, 7-day IST chart data

---

## Limitations & Future Scope
- **ABDM / RCH / MCTS Integration**: Currently uses a demo government-style portal form; future integration with official RCH/ABHA APIs via ABDM sandbox.
- **Fine-tuned Bhojpuri/Maithili ASR**: Add regional dialect acoustic models for noisy rural environments.
- **On-device Offline STT**: Bundle lightweight Whisper/Vosk WASM/Android models so full speech-to-text works even with zero cellular coverage.
