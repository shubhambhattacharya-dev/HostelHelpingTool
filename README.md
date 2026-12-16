# Butler AI — Housekeeping Operations Board

Full-stack housekeeping operations board for hotels with room lifecycle state transitions, staff assignment, AI-powered multilingual guest request routing with a fail-closed human review queue, idempotent PMS booking webhook ingestion, and a zero-dependency **Remote MCP (Model Context Protocol)** tool endpoint.

- **Live App (Vercel):** https://hostel-helping-tool.vercel.app
- **Live API Docs (Render):** https://butler-housekeeping-api-n1ul.onrender.com/docs *(Render Free Tier may take ~30–45s on cold start)*

---

## Architecture Overview

```mermaid
flowchart LR
    UI["React + TS Operations Board"] -->|REST JSON| API["FastAPI Backend"]
    Agent["Claude / AI Agent"] -->|JSON-RPC 2.0 /api/mcp| API
    PMS["PMS Webhook (Mews/OPERA)"] -->|POST /api/bookings/events| API
    API --> WF["AI Waterfall: Gemini 3.5 -> Groq GPT-OSS 120B -> OpenAI -> Rule Fallback"]
    WF --> Gate["Deterministic Policy Gate (Room Check, Injection Guard, Dedup)"]
    Gate -->|High Confidence| DB[("SQLite / Postgres")]
    Gate -->|Ambiguous / Unsafe| Review["Needs Review Queue (HITL)"]
```

---

## Quick Start (3 Commands)

### 1. Backend (FastAPI + SQLModel + SQLite)
```bash
cd backend
python -m venv .venv && .venv/Scripts/activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
*(Optional: copy `.env.example` to `.env` and add `GEMINI_API_KEY` or `GROQ_API_KEY`. With no API keys set, the parser cleanly falls back to the deterministic rule-based parser.)*

### 2. Frontend (React + Vite + TypeScript)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. The backend auto-seeds 10 rooms (`101`–`110`) on first startup.

### 3. Run Verification Suite (<1.5s Offline)
```bash
cd backend && pytest -v
cd ../frontend && npm run build
```

---

## Verification Scorecard (CI-Enforced via `.github/workflows/ci.yml`)
- **68 / 68 offline pytest tests passing in `<1.5s` (`88%` backend coverage)**:
  - **20 / 20 Adversarial & Multilingual AI Evals (`test_ai_evals.py`)**: XML delimiter breakout, role-hijack prompt injection, non-housekeeping chatter fail-closed, Spanish/French/German/Hinglish hospitality requests, compound DND + task intents, unknown/multi-room ambiguity.
  - **44 Unit & Integration Tests**: Room/task state-machine transitions, `409` invalid transition guards, idempotent checkouts/completes, deduped review queue, and duplicate/out-of-order PMS webhooks.
  - **4 Remote MCP JSON-RPC 2.0 Tests (`test_mcp.py`)**: `initialize`, `tools/list`, `tools/call`, prompt-injection fail-closed over MCP, and standard `-32601`/`-32602` error handling.
- **Frontend Build**: `tsc --noEmit && vite build` passes with zero errors.

---

## API & Agent Surface

| Method & Path | Purpose |
| :--- | :--- |
| `GET /api/rooms` | Returns all rooms with nested `tasks[]` in 2 queries (HashMap grouped, zero N+1) |
| `POST /api/rooms/{room_number}/checkout` | Transitions `occupied -> dirty` + 1 idempotent cleaning task (`409` if already `ready`, `404` on unknown room) |
| `POST /api/rooms/{room_number}/assign` | Assigns cleaner (`422` on blank/whitespace input) |
| `POST /api/tasks/{task_id}/complete` | Marks task `done` (strict no-op on replay); transitions `dirty -> ready` only when all cleaning tasks finish |
| `POST /api/guest-requests` | Parses free-text guest message (returns `parser_provider` + `confidence`); routes uncertain/unsafe inputs to `ReviewItem` |
| `GET /api/review-items` | FIFO queue of pending review items |
| `POST /api/review-items/{id}/resolve` | Assigns pending review item to a valid room and creates a deduplicated `guest_request` task (`409` on double-resolve) |
| `POST /api/review-items/{id}/dismiss` | Idempotent dismiss (`409` if already resolved) |
| `POST /api/bookings/events` | Idempotent PMS webhook (`checked_out` / `checked_in`) with duplicate `event_id` and `occurred_at` stale-event protection |
| `POST /api/mcp` | Zero-dependency JSON-RPC 2.0 Remote MCP endpoint exposing `list_rooms`, `triage_guest_message`, `assign_cleaner`, `list_pending_reviews` |

### Quick Live `curl` Demos

**1. Remote MCP Tool Discovery (`POST /api/mcp` — also accessible live via the top-right `MCP` button in the UI):**
```bash
curl -s -X POST https://butler-housekeeping-api-n1ul.onrender.com/api/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

**2. Idempotent PMS Webhook (`POST /api/bookings/events`):**
```bash
curl -s -X POST https://butler-housekeeping-api-n1ul.onrender.com/api/bookings/events \
  -H "Content-Type: application/json" \
  -d '{"event_id":"pms-101-co","room_number":"101","event_type":"checked_out","occurred_at":"2026-12-16T10:00:00Z"}'
```

---

## Reliability & AI Security Invariants
- **Pluggable AI Waterfall (`backend/app/services/parser.py`):** `Gemini (gemini-3.5-flash-lite) -> Groq (openai/gpt-oss-120b) -> OpenAI (gpt-4o-mini) -> RuleBasedFallback -> Fail-Closed`. Every external provider has an 8s hard timeout and safe, key-free error codes.
- **Deterministic Policy Boundary (`LLM proposes, code enforces`):** Untrusted guest text is sanitized against XML tag breakout, validated via Pydantic `GuestRequestParse`, and post-verified against DB rooms. Injection attempts, unrelated chatter, unknown rooms, and `skip_cleaning` on non-occupied rooms fail closed into `ReviewItem`.
- **Concurrency & Idempotency:** Canonical lock order (`Room -> Task/ReviewItem`) prevents Postgres deadlocks; SQLite `PRAGMA busy_timeout=5000` + partial unique index `uq_open_cleaning_per_room` prevents duplicate cleaning tasks under concurrent checkouts.

---

## Honest Limitations & Production Trade-Offs
1. **Authentication & OAuth (REST + MCP):** No login/OAuth wall in this local/demo MVP so reviewers can test immediately; production deployment would enforce staff JWT/RBAC on REST routes and OAuth 2.1 Bearer tokens on `/api/mcp`.
2. **Cross-Request Optimistic Locking:** `SELECT ... FOR UPDATE` serializes concurrent DB transactions on Postgres, while preventing two supervisors from overwriting each other's cleaner assignment across UI think-time requires a `Room.version` (`If-Match`) column.
3. **Real-Time Multi-Client Sync:** The UI refreshes via REST mutations rather than SSE/WebSockets (deliberately avoided on sleeping free-tier hosts); production multi-device boards would broadcast state events over SSE/WebSockets.
