# Butler AI — Housekeeping Operations Board

Full-stack housekeeping board for hotel operations with room lifecycle state transitions, staff assignment, AI-powered guest request routing with a human-in-the-loop review queue, and idempotent PMS booking webhook ingestion.

## Quick Start (3 Commands)

### 1. Backend (FastAPI + SQLModel + SQLite)
```bash
cd backend
python -m venv .venv && .venv/Scripts/activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
*(Optional: copy `.env.example` to `.env` and add `GEMINI_API_KEY` or `GROQ_API_KEY`. With no API keys configured, the parser cleanly falls back to the deterministic rule-based parser.)*

### 2. Frontend (React + Vite + TypeScript)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. The backend auto-seeds 10 rooms (`101`–`110`) on first startup.

### 3. Run Verification Suite (<1s Offline)
```bash
cd backend && .venv/Scripts/pytest.exe -v
cd ../frontend && npm run build
```

---

## Architecture & Engineering Invariants

### Core API Surface
| Method & Path | Purpose |
| :--- | :--- |
| `GET /api/rooms` | Returns all rooms with nested `tasks[]` in 2 queries (HashMap grouped, zero N+1) |
| `POST /api/rooms/{room_number}/checkout` | Transitions `occupied -> dirty` + creates 1 idempotent cleaning task (`409` if already `ready`, `404` on unknown room) |
| `POST /api/rooms/{room_number}/assign` | Assigns cleaner (`422` on blank/whitespace input) |
| `POST /api/tasks/{task_id}/complete` | Marks task `done` (strict no-op on replay); transitions `dirty -> ready` only when all cleaning tasks are done (never flips `occupied` rooms on guest-request tasks) |
| `POST /api/guest-requests` | Parses free-text guest message -> creates tasks / sets `skip_cleaning_today`, or routes ambiguous/invalid requests to `ReviewItem` |
| `GET /api/review-items` | FIFO queue of pending review items |
| `POST /api/review-items/{id}/resolve` | Assigns a pending review item to a valid room and creates a deduplicated `guest_request` task (`409` on double-resolve) |
| `POST /api/review-items/{id}/dismiss` | Idempotent dismiss (`409` if already resolved) |
| `POST /api/bookings/events` | Idempotent PMS webhook (`checked_out` / `checked_in`) with duplicate `event_id` detection and `occurred_at` out-of-order stale-event protection |

### Reliability & AI Security Design
- **Pluggable AI Waterfall (`backend/app/services/parser.py`):** `Gemini (gemini-3.5-flash-lite) -> Groq (openai/gpt-oss-120b) -> OpenAI (gpt-4o-mini) -> RuleBasedFallback -> Fail-Closed`. Every external provider has an 8s hard timeout and emits safe, human-readable error codes without leaking keys or stack traces.
- **Deterministic Boundary (`LLM proposes, code enforces`):** Untrusted guest messages are sanitized against XML delimiter breakout (`<guest_message>`), validated against Pydantic `GuestRequestParse`, and post-checked against real DB room numbers. Unknown/ambiguous rooms or `skip_cleaning` on non-occupied rooms fail closed into the `ReviewItem` queue.
- **Concurrency & Idempotency:** Canonical lock order (`Room -> Task/ReviewItem`) across all routers prevents Postgres deadlocks; SQLite `PRAGMA busy_timeout=5000` + partial unique index `uq_open_cleaning_per_room` prevents duplicate open cleaning tasks under concurrent checkouts.

---

## Honest Limitations & Production Trade-Offs
1. **Authentication & RBAC:** No staff login/JWT middleware in this local MVP; production deployment would add session/JWT auth and role-based permissions for supervisors vs. cleaners.
2. **Cross-Request Optimistic Locking:** `SELECT ... FOR UPDATE` serializes concurrent DB transactions on Postgres, but preventing two supervisors from overwriting each other's cleaner assignment across UI think-time requires a `Room.version` (`If-Match`) column.
3. **Real-Time Multi-Client Sync:** The UI refreshes via REST mutations rather than WebSockets/SSE; multi-device live board updates in production would broadcast room/task events over SSE or WebSockets.
