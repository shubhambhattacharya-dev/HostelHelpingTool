from contextlib import asynccontextmanager
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from app.config import settings
from app.database import engine, init_db, seed_rooms
from app.routers import bookings, guest_requests, mcp, review_items, rooms, tasks


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not os.getenv("TESTING"):
        init_db()
        with Session(engine) as session:
            seed_rooms(session)
    yield


app = FastAPI(title="Butler AI Housekeeping Board", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)

app.include_router(rooms.router)
app.include_router(tasks.router)
app.include_router(guest_requests.router)
app.include_router(review_items.router)
app.include_router(bookings.router)
app.include_router(mcp.router)


@app.api_route("/health", methods=["GET", "HEAD"])
def health():
    return {"status": "ok"}
