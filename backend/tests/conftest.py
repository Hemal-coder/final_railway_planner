"""
conftest.py — Pytest shared fixtures for the Railway Block Planning backend

All test fixtures use in-memory SQLite for isolation.
No connection to real Indian Railways systems.
"""

import asyncio
import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.pool import StaticPool

from database.base import Base


# Use SQLite in-memory for tests
TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"


@pytest.fixture(scope="session")
def event_loop():
    """Create event loop for the session."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session")
async def engine():
    """Create test database engine."""
    engine = create_async_engine(
        TEST_DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    await engine.dispose()


@pytest_asyncio.fixture
async def db_session(engine):
    """Provide a transactional database session for tests."""
    async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with async_session() as session:
        yield session
        await session.rollback()


@pytest.fixture
def sample_task_data():
    """Sample maintenance task data for testing — NOT real railway data."""
    return {
        "task_code": "TEST-ENG-001",
        "source_system": "TMS",
        "department": "engineering",
        "task_type": "track inspection",
        "description": "Test track inspection task",
        "severity": "high",
        "criticality": "high",
        "safety_impact": "medium",
        "operational_impact": "medium",
        "overdue_days": 5,
        "estimated_duration_hours": 2.0,
        "required_team_size": 4,
        "status": "pending",
        "is_hard_deadline": False,
    }


@pytest.fixture
def sample_window_data():
    """Sample block window data for testing — NOT real railway data."""
    return {
        "corridor_code": "TEST-COR-01",
        "date": "2024-01-15",
        "window_start": "02:00",
        "window_end": "05:00",
        "duration_hours": 3.0,
        "window_type": "engineering",
        "is_available": True,
    }


@pytest.fixture
def sample_train_movement_data():
    """Sample train movement data for testing — NOT real railway data."""
    return {
        "train_number": "TEST-99999",
        "corridor_code": "TEST-COR-01",
        "movement_date": "2024-01-15",
        "direction": "up",
        "scheduled_departure": "06:00",
        "scheduled_arrival": "08:30",
        "operational_priority": 5,
    }
