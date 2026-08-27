# AI-Powered Automatic Block Planning System for Indian Railways

> **Prototype / SIH Demonstration System**
> 
> This is a Smart India Hackathon prototype. It does NOT connect to actual Indian Railways systems.
> All AI-generated schedules require authorized human validation before any operational use.

---

## Overview

An AI-assisted decision-support system that coordinates maintenance block planning across Engineering, Signal & Telecommunication, and Traction departments on Indian Railways.

### Core Capabilities

| Feature | Description |
|---|---|
| Data Integration | CSV/Excel import from TMS, SMMS, TDMS, COA, BDMS with configurable field mapping |
| Priority Engine | Transparent multi-factor maintenance prioritization |
| Conflict Detection | Train movement, resource, deadline, and department conflict detection |
| Multi-dept Coordination | Groups compatible Engineering + S&T + Traction tasks into shared blocks |
| CP-SAT Optimizer | Google OR-Tools constraint programming for optimal block scheduling |
| What-if Simulation | Modify scenarios and re-optimize instantly |
| Explainability | Every block and task has a detailed explanation from actual calculations |
| Before/After Metrics | Calculated from actual plan data — never hardcoded |
| Human Approval | All AI plans require authorized human validation |

---

## Project Structure

```
railway-block-planner/
├── backend/           # FastAPI + SQLAlchemy + OR-Tools
├── frontend/          # React + TypeScript + Tailwind
├── docs/              # Documentation
├── docker-compose.yml
└── .env.example
```

---

## Quick Start

### Prerequisites
- Docker + Docker Compose
- OR: Python 3.11 + Node.js 20 + PostgreSQL 15

### With Docker

```bash
# 1. Copy environment config
cp .env.example .env

# 2. Start all services
docker compose up -d

# 3. Access the application
# Frontend: http://localhost:3000
# Backend API: http://localhost:8000
# API Docs: http://localhost:8000/docs
```

### Without Docker (Development)

**Backend:**
```bash
cd backend
python -m venv venv
venv\Scripts\activate       # Windows
pip install -r requirements.txt

# Set up PostgreSQL database, then:
alembic upgrade head
uvicorn main:app --reload --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

---

## Data Sources Supported

| Source | System | Status | Phase |
|---|---|---|---|
| TMS | Track Management System | CSV/Excel import | Phase 1 |
| SMMS | Signalling Maintenance & Management System | CSV/Excel import | Phase 1 |
| TDMS | Traction Distribution Management System | CSV/Excel import | Phase 1 |
| COA | Control Office Application (timetable + blocks) | CSV/Excel import | Phase 1 |
| BDMS | Block Disconnection Management System | CSV/Excel import | Phase 1 |

REST API connectors (Phase 2) require authorized credentials from Indian Railways.

---

## Important Disclaimers

- **NOT connected to live Indian Railways systems**
- **AI-generated schedules require authorized human validation before operational use**
- **Priority weights are configurable prototype defaults, not official IR values**
- **Asset availability metric is a prototype approximation, not the official IR definition**
- **No real railway operational data is used in this prototype**

---

## Running Tests

```bash
cd backend
pytest tests/ -v --cov=.
```

---

## API Documentation

When backend is running: http://localhost:8000/docs (Swagger UI)

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Tailwind CSS, Recharts |
| Backend | Python 3.11, FastAPI, Pydantic v2 |
| Database | PostgreSQL 15, SQLAlchemy 2.0 |
| Optimization | Google OR-Tools CP-SAT |
| Data Processing | Pandas, NumPy |
| Auth | JWT (python-jose) |

---

## SIH Demo Scenario

1. Upload maintenance CSV files (TMS/SMMS/TDMS format)
2. Upload train timetable (COA format)
3. Upload goods forecast (COA format)
4. Upload block windows
5. Click **GENERATE OPTIMIZED BLOCK PLAN**
6. View Gantt chart, Before/After metrics, Conflict Analysis
7. Use What-if Simulator to add a train and re-optimize
8. Approve the plan

---

*Smart India Hackathon 2024 Prototype — Not for operational railway use*
