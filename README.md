# DocuFlow — Contract & Form Intake Workspace

DocuFlow is a full-stack document intake, agreement summary, missing-field validation, and approval tracking workspace. It provides two separated environments:

- **Signer & Respondent Portal (`/portal`)**: Browse active agreements/intake forms, read plain-language summary cards (with a clear non-legal-advice disclaimer), complete dynamic & conditional fields, catch missing fields before submission, track approval status, and view printable summaries.
- **Template & Approval Workspace (`/workspace`)**: Upload or paste agreement drafts for AI clause/field extraction, review and publish templates, filter incoming submissions, inspect validation results, transition approval stages (`Submitted → Under Review → Action Required / Approved / Rejected`), record public & internal notes, and monitor real operational metrics.

> **Disclaimer:** DocuFlow is an educational prototype inspired by contract intake and form-approval workflows. Plain-language summary cards aid comprehension and do not constitute formal legal advice or certified e-signature authority.

---

## Architecture & Project Structure

```text
DocuFlow/
├── ai-service/                 # Python Flask AI microservice (port 5001)
│   ├── app.py                  # /health, /extract, /summarize, /validate
│   ├── schemas.py              # Pydantic request/response contracts
│   ├── services/
│   │   ├── heuristic_engine.py # Deterministic clause/field extraction, summary, validation
│   │   └── llm_client.py       # Optional free-tier LLM (Gemini/Groq/OpenAI) with safe fallback
│   ├── tests/test_ai_service.py
│   ├── requirements.txt
│   └── .env.example
├── backend/                    # Express.js + TypeScript API (port 5000)
│   ├── src/
│   │   ├── config/db.ts        # MongoDB connection
│   │   ├── models/             # User, Template, Submission, AuditLog, Notification
│   │   ├── middleware/         # JWT auth, RBAC authorize(), errorHandler
│   │   ├── services/           # aiClient.ts (Zod validation + fallback), validationService.ts, workflowService.ts
│   │   ├── routes/             # authRoutes, templateRoutes, submissionRoutes, notificationRoutes, dashboardRoutes
│   │   ├── seed/seedData.ts    # Synthetic demo accounts, templates, submissions, audit logs
│   │   ├── __tests__/          # Vitest + Supertest + mongodb-memory-server integration tests
│   │   ├── app.ts
│   │   └── server.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── .env.example
└── frontend/                   # Next.js App Router + TypeScript + Tailwind CSS (port 3000)
    ├── src/
    │   ├── app/
    │   │   ├── page.tsx                        # Sign In / Signer Registration + Demo Quick-Fill
    │   │   ├── portal/page.tsx                 # Signer Portal
    │   │   ├── portal/submissions/[id]/page.tsx
    │   │   ├── workspace/page.tsx              # Operational Dashboard
    │   │   ├── workspace/templates/page.tsx    # Draft Upload & AI Clause/Field Extraction
    │   │   ├── workspace/submissions/page.tsx  # Approval Queue & Filters
    │   │   ├── workspace/submissions/[id]/page.tsx
    │   │   └── workspace/users/page.tsx        # Admin User & Role Management
    │   ├── components/
    │   ├── context/AuthContext.tsx
    │   └── lib/
    └── .env.example
```

---

## Database Choice

DocuFlow uses **MongoDB (Mongoose)** because intake templates store dynamic arrays of form fields, conditional rules, extracted clauses, plain-language summary cards, and flexible submission response maps (`Record<string, unknown>`), alongside relational references for `AuditLog` and `Notification`.

---

## AI Service Integration & Fallback

The Flask service (`ai-service/`) exposes three schema-validated endpoints:
1. `POST /extract` — Extracts structured clauses and candidate intake fields from pasted text or uploaded `.txt`/`.md` drafts without inventing terms.
2. `POST /summarize` — Generates plain-language signer summary cards (`key_term`, `obligation`, `requirement`, `info`) with a mandatory non-legal-advice disclaimer.
3. `POST /validate` — Evaluates missing required/conditional fields, format errors, and clarity suggestions.

By default, `LLM_PROVIDER=heuristic` runs offline with deterministic NLP/rule extraction so the app works immediately without paid API keys. To use a free-tier LLM API, set `LLM_PROVIDER=gemini` (or `groq` / `openai`) and provide the corresponding key in `ai-service/.env`. If the AI service is slow or unreachable, the Express.js backend validates via Zod, falls back cleanly to deterministic extraction/summary/validation, and continues enforcing all required fields and workflow rules.

---

## Local Setup & Running

### 1. Flask AI Service (`ai-service/`)

```powershell
cd ai-service
copy .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

Run AI tests:
```powershell
pytest
```

### 2. Express.js Backend (`backend/`)

```powershell
cd backend
copy .env.example .env
# Edit .env and set MONGODB_URI (MongoDB Atlas or local MongoDB) and JWT_SECRET
npm install
npm run seed   # Optional: populate synthetic demo data
npm run dev
```

Run backend integration tests (uses `mongodb-memory-server`, no external DB needed):
```powershell
npm test
```

### 3. Next.js Frontend (`frontend/`)

```powershell
cd frontend
copy .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

### Synthetic Demo Accounts (`npm run seed`)
Password for all demo accounts: `DocuFlow123!`
- **Admin:** `layla.admin@docuflow.demo`
- **Reviewer:** `omar.reviewer@docuflow.demo`
- **Signer 1:** `karim.signer@docuflow.demo`
- **Signer 2:** `nadia.signer@docuflow.demo`

---

## Deployment Guide

1. **MongoDB Atlas:** Create a free M0 cluster, whitelist network access, and copy the connection string into `MONGODB_URI`.
2. **Flask AI Service (Railway / Render):** Deploy `ai-service/` with start command `python app.py` (or `gunicorn app:app`) and env vars `PORT`, `LLM_PROVIDER`, and optional API key.
3. **Express.js Backend (Railway / Render):** Deploy `backend/` with `npm run build` and `npm start`, setting `MONGODB_URI`, `JWT_SECRET`, `AI_SERVICE_URL` (pointing to your deployed Flask URL), and `CORS_ORIGIN` (pointing to your Vercel URL).
4. **Next.js Frontend (Vercel):** Deploy `frontend/` with `NEXT_PUBLIC_API_URL` pointing to your deployed Express.js backend URL.
