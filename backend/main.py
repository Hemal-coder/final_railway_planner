from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging
import uuid

from database.base import init_db, AsyncSessionLocal
from api.routes import (
    auth, maintenance, import_data, trains, blocks,
    planning, analytics, scenario, audit, corridors, calendar
)
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from models.user import User
from config.security import get_password_hash

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("railway-block-planner")


async def create_default_admin():
    """Ensure a default admin user exists in the database."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(User).where(User.username == "admin"))
        if not result.scalar_one_or_none():
            admin = User(
                id=str(uuid.uuid4()),
                username="admin",
                email="admin@railblock.local",
                hashed_password=get_password_hash("admin123"),
                full_name="System Administrator",
                role="administrator",
                department="admin",
                is_active=True,
            )
            db.add(admin)
            await db.commit()
            logger.info("Default admin user created.")
        else:
            logger.info("Default admin user already exists.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize database, create default admin, and warm up ML models at startup."""
    await init_db()
    await create_default_admin()

    # Warm up ML models — load once into memory so first request is not slow
    try:
        from ml.predictor import predictor
        info = predictor.get_model_info()
        logger.info(
            "ML models ready: priority=%s bundling=%s type=%s",
            info["priority_model_loaded"],
            info["bundling_model_loaded"],
            info["priority_model_type"],
        )
    except Exception as exc:
        logger.warning("ML model warm-up failed (non-fatal): %s", exc)

    yield


app = FastAPI(
    title="AI-Powered Railway Block Planning System",
    description=(
        "AI-assisted decision-support system for railway maintenance block planning. "
        "All AI-generated schedules require authorized human validation before operational use."
    ),
    version="1.0.0-prototype",
    lifespan=lifespan,
)

# CORS setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "http://localhost:3003",
        "http://localhost:3004",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://127.0.0.1:3002",
        "http://127.0.0.1:3003",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
for router_module in [
    auth, maintenance, import_data, trains, blocks,
    planning, analytics, scenario, audit, corridors, calendar
]:
    app.include_router(router_module.router)


@app.get("/health")
async def health():
    """Health check endpoint with DB connectivity verification."""
    try:
        async with AsyncSessionLocal() as db:
            await db.execute(select(1))
        db_status = "connected"
    except Exception as e:
        logger.error(f"Database health check failed: {e}")
        db_status = "error"

    return {
        "status": "ok",
        "service": "railway-block-planner",
        "version": "1.0.0-prototype",
        "database": db_status,
    }