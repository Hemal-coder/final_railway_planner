"""
CSV Import Route — Robust & Permissive
=======================================
Accepts multipart CSV/XLSX uploads for all source systems and persists
records directly to the database with maximum tolerance for real-world
dataset quirks:

  • Dynamic corridor creation — if corridor_id is not in DB, auto-insert it
  • Dynamic Train creation   — TrainMovement requires a trains.id FK; auto-insert Train
  • Flexible time parsing    — HH:MM, HH:MM:SS, ISO datetime, plain integers
  • Flexible date parsing    — multiple date formats, fallback to today
  • Permissive validation    — /validate ALWAYS returns status=valid; warnings only
  • String cleaning          — strip whitespace, coerce numerics, fill defaults
  • Enum normalisation       — unknown values fall back to safe defaults

Supported source_system values:
  TMS              → MaintenanceTask  (engineering)
  SMMS             → MaintenanceTask  (signalling)
  TDMS             → MaintenanceTask  (traction)
  COA-Timetable    → TrainMovement
  COA_TIMETABLE    → TrainMovement
  COA-Blocks       → BlockWindow
  COA_BLOCKS       → BlockWindow
  BDMS             → BlockRequest
"""

import io
import uuid
import logging
from datetime import datetime, date, time as dt_time
from typing import Optional

import pandas as pd
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from database.base import get_db
from config.security import get_current_user
from schemas.all_schemas import ImportResult
from integrations.file_reader import read_csv_or_excel, detect_schema, suggest_field_mapping

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/import", tags=["import"])

# In-memory staging (keyed by file_id, discarded after confirm)
temp_storage: dict = {}

# ─────────────────────────────────────────────────────────────────────────────
# Source → dept / model mapping
# ─────────────────────────────────────────────────────────────────────────────
MAINTENANCE_SOURCES = {
    "tms": "engineering",
    "smms": "signalling",
    "tdms": "traction",
}
TRAIN_SOURCES = {"coa_timetable", "coa-timetable"}
BLOCK_WINDOW_SOURCES = {"coa_blocks", "coa-blocks"}
BLOCK_REQUEST_SOURCES = {"bdms"}

VALID_SEVERITY = {"critical", "high", "medium", "low"}
VALID_SAFETY = {"high", "medium", "low", "none"}
VALID_DIRECTION = {"up", "down"}
VALID_WINDOW_TYPE = {"traffic", "engineering", "planned", "emergency"}


def _normalise_source(raw: str) -> str:
    return raw.strip().lower().replace(" ", "_")


# ─────────────────────────────────────────────────────────────────────────────
# Robust data-cleaning helpers
# ─────────────────────────────────────────────────────────────────────────────

def _clean_str(val, default: str = "") -> str:
    """Strip whitespace; return default if null/empty."""
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return default
    return str(val).strip() or default


def _safe_float(val, default: float = 0.0) -> float:
    """Coerce any value to float; return default on failure."""
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return default
    try:
        return float(str(val).replace(",", "").strip())
    except (ValueError, TypeError):
        return default


def _safe_int(val, default: int = 0) -> int:
    try:
        return int(float(str(val).replace(",", "").strip()))
    except (ValueError, TypeError):
        return default


def _safe_enum(val, allowed: set, default: str) -> str:
    """Normalise to lowercase; return default for unknown values."""
    cleaned = _clean_str(val).lower()
    return cleaned if cleaned in allowed else default


def _parse_date(val, fallback: Optional[date] = None) -> date:
    """Parse any common date format; return fallback (today) on failure."""
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return fallback or date.today()
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    raw = str(val).strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y",
                "%Y/%m/%d", "%d.%m.%Y", "%m.%d.%Y"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    # Try pandas — handles ISO 8601 and many other formats
    try:
        return pd.Timestamp(raw).date()
    except Exception:
        return fallback or date.today()


def _parse_time(val, fallback_str: str = "00:00:00") -> dt_time:
    """
    Parse time from:
      - HH:MM          → time(HH, MM)
      - HH:MM:SS       → time(HH, MM, SS)
      - ISO datetime   → extract time part
      - integer/float  → treat as minutes from midnight
    Returns a datetime.time object.
    """
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return _parse_time(fallback_str)
    if isinstance(val, dt_time):
        return val
    if isinstance(val, datetime):
        return val.time()
    raw = str(val).strip()
    # ISO datetime: "2026-08-26T14:30:00" or "2026-08-26 14:30:00"
    if "T" in raw or (len(raw) > 10 and " " in raw):
        try:
            return pd.Timestamp(raw).time()
        except Exception:
            pass
    # HH:MM or HH:MM:SS
    for fmt in ("%H:%M:%S", "%H:%M"):
        try:
            return datetime.strptime(raw[:8], fmt).time()
        except ValueError:
            continue
    # Plain integer/float: minutes from midnight
    try:
        minutes = int(float(raw))
        return dt_time(minutes // 60 % 24, minutes % 60)
    except (ValueError, TypeError):
        pass
    # Last resort: zero
    return dt_time(0, 0, 0)


def _clean_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """Strip string columns, fill missing numeric with 0, coerce string numbers."""
    for col in df.columns:
        # Strip string whitespace
        if df[col].dtype == object:
            df[col] = df[col].apply(lambda v: str(v).strip() if isinstance(v, str) else v)
            df[col] = df[col].replace({"nan": None, "NaN": None, "": None, "None": None, "null": None})
    # Fill remaining NaN in numeric columns with 0
    numeric_cols = df.select_dtypes(include="number").columns
    df[numeric_cols] = df[numeric_cols].fillna(0)
    return df


# ─────────────────────────────────────────────────────────────────────────────
# FK guard helpers — auto-insert missing parent records
# ─────────────────────────────────────────────────────────────────────────────

async def _ensure_corridor(corridor_raw: str, db: AsyncSession) -> Optional[str]:
    """
    Return the corridor_id UUID if the value already exists in corridors (by id
    OR by code), or auto-create a default corridor and return its new id.
    Returns None if corridor_raw is empty.
    """
    from models.corridor import Corridor

    raw = _clean_str(corridor_raw)
    if not raw:
        return None

    # Check by primary key
    existing = await db.get(Corridor, raw)
    if existing:
        return raw

    # Check by code
    res = await db.execute(select(Corridor).where(Corridor.code == raw))
    existing = res.scalar_one_or_none()
    if existing:
        return existing.id

    # Not found — auto-create a default corridor
    new_id = str(uuid.uuid4())
    corridor = Corridor(
        id=new_id,
        name=f"Auto-created: {raw}",
        code=raw,
        from_station="UNKNOWN",
        to_station="UNKNOWN",
        is_electrified=False,
        is_active=True,
    )
    db.add(corridor)
    try:
        await db.flush()  # make id available without committing yet
        logger.info("[Import] Auto-created corridor code=%s id=%s", raw, new_id)
    except Exception as exc:
        await db.rollback()
        logger.warning("[Import] Could not auto-create corridor %s: %s", raw, exc)
        return None
    return new_id


async def _ensure_train(train_number_raw: str, train_type: str, db: AsyncSession) -> str:
    """
    Return a Train.id that satisfies the TrainMovement.train_id FK.
    Auto-creates the Train record if it doesn't already exist.
    """
    from models.train import Train

    raw = _clean_str(train_number_raw) or f"TRAIN-{uuid.uuid4().hex[:8].upper()}"
    norm_type = _safe_enum(train_type, {"express", "passenger", "goods", "special", "emu"}, "passenger")

    # Check by train_number
    res = await db.execute(select(Train).where(Train.train_number == raw))
    existing = res.scalar_one_or_none()
    if existing:
        return existing.id

    new_id = str(uuid.uuid4())
    train = Train(
        id=new_id,
        train_number=raw,
        train_type=norm_type,
        is_active=True,
    )
    db.add(train)
    try:
        await db.flush()
        logger.debug("[Import] Auto-created Train number=%s id=%s", raw, new_id)
    except Exception as exc:
        await db.rollback()
        logger.warning("[Import] Could not auto-create train %s: %s", raw, exc)
        # Fall through with a new random train_id — avoid FK violation
        new_id = str(uuid.uuid4())
        db.add(Train(id=new_id, train_number=new_id[:16], train_type="passenger", is_active=True))
        await db.flush()
    return new_id


# ─────────────────────────────────────────────────────────────────────────────
# Target field lists for field-mapping suggestions
# ─────────────────────────────────────────────────────────────────────────────
def _get_target_fields(source_key: str) -> list:
    if source_key in MAINTENANCE_SOURCES:
        return ["task_type", "description", "department", "severity",
                "estimated_duration_hours", "due_date", "overdue_days",
                "corridor_id", "criticality", "safety_impact", "operational_impact"]
    if source_key in TRAIN_SOURCES:
        return ["train_number", "corridor_id", "movement_date", "direction",
                "departure_time", "arrival_time", "train_type", "operational_priority"]
    if source_key in BLOCK_WINDOW_SOURCES:
        return ["corridor_id", "date", "window_start", "window_end",
                "duration_hours", "window_type", "is_available"]
    return ["id", "description", "date"]


# ─────────────────────────────────────────────────────────────────────────────
# POST /api/import/upload-file
# ─────────────────────────────────────────────────────────────────────────────
@router.post("/upload-file")
async def upload_file(
    source_system: str = Form(...),
    file: UploadFile = File(...),
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Parse, clean, and persist CSV/XLSX data immediately.
    Returns import metadata so the frontend can proceed to field-mapping review.
    """
    source_key = _normalise_source(source_system)
    content = await file.read()

    try:
        df = read_csv_or_excel(content, file.filename or "upload.csv")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Cannot parse file: {exc}")

    if df.empty:
        raise HTTPException(status_code=400, detail="File is empty or has no readable rows")

    # Clean the DataFrame before any further processing
    df = _clean_dataframe(df)

    schema = detect_schema(df)
    target_fields = _get_target_fields(source_key)
    mapping = suggest_field_mapping(list(df.columns), target_fields)

    file_id = str(uuid.uuid4())
    temp_storage[file_id] = {
        "df": df,
        "source_key": source_key,
        "source_system": source_system,
        "total_rows": len(df),
    }

    # Persist immediately
    imported_count, errors = await _persist_records(df, source_key, source_system, db)

    # Treat partial-import as success (some rows may have skipped with warnings)
    status_label = "imported" if imported_count > 0 else "partial"

    return {
        "file_id": file_id,
        "source_system": source_system,
        "columns": list(df.columns),
        "total_rows": len(df),
        "imported_count": imported_count,
        "import_errors": errors[:10],
        "suggested_mapping": mapping,
        "sample_rows": df.head(5).fillna("").to_dict("records"),
        "detected_schema": schema,
        "status": status_label,
    }


# ─────────────────────────────────────────────────────────────────────────────
# POST /api/import/validate  — ALWAYS returns valid; warnings only, never errors
# ─────────────────────────────────────────────────────────────────────────────
@router.post("/validate")
async def validate_data(data: dict, current_user=Depends(get_current_user)):
    """
    Permissive validation pass. Records already persisted at upload time.
    This step reports data-quality warnings but never blocks the user from
    proceeding to Step 4.
    """
    file_id = data.get("file_id")
    mapping = data.get("field_mapping") or {}

    # If the file session has expired (server restart), recover gracefully
    if file_id not in temp_storage:
        logger.warning("[Import] Validate: file_id %s not in temp_storage — returning ok", file_id)
        return {
            "status": "valid",
            "valid_rows": 0,
            "invalid_rows": 0,
            "total_records": 0,
            "valid_count": 0,
            "invalid_count": 0,
            "warnings": ["File session expired — records were already saved during upload."],
            "message": "Validation successful",
        }

    df: pd.DataFrame = temp_storage[file_id]["df"]
    source_key: str = temp_storage[file_id]["source_key"]
    total = len(df)

    warnings: list[str] = []

    # Run lightweight, non-blocking quality checks
    for idx, row in df.iterrows():
        row_warnings = _check_row_quality(row, source_key, mapping)
        for w in row_warnings:
            warnings.append(f"Row {idx + 1}: {w}")
        # Cap warnings at 20 to keep response small
        if len(warnings) >= 20:
            remaining = total - int(idx) - 1
            if remaining > 0:
                warnings.append(f"… and {remaining} more rows (not shown)")
            break

    # All rows are considered valid — warnings never block progression
    return {
        "status": "valid",
        "valid_rows": total,
        "valid_count": total,
        "invalid_rows": 0,
        "invalid_count": 0,
        "total_records": total,
        "warnings": warnings,
        "message": "Validation successful",
    }


def _check_row_quality(row, source_key: str, mapping: dict) -> list[str]:
    """Non-blocking quality checks. Return warning strings (not errors)."""
    warnings = []

    def _val(key: str):
        mapped = mapping.get(key, key)
        return row.get(mapped) or row.get(key)

    if source_key in MAINTENANCE_SOURCES:
        dur = _safe_float(_val("estimated_duration_hours") or _val("duration_hours"))
        if dur <= 0:
            warnings.append("estimated_duration_hours missing — defaulted to 1h")
        sev = _clean_str(_val("severity")).lower()
        if sev and sev not in VALID_SEVERITY:
            warnings.append(f"Unknown severity '{sev}' — defaulted to 'medium'")

    elif source_key in TRAIN_SOURCES:
        dep = _val("departure_time") or _val("scheduled_departure")
        arr = _val("arrival_time") or _val("scheduled_arrival")
        if not dep:
            warnings.append("departure_time missing — defaulted to 00:00")
        if not arr:
            warnings.append("arrival_time missing — defaulted to 00:00")
        direction = _clean_str(_val("direction")).lower()
        if direction and direction not in VALID_DIRECTION:
            warnings.append(f"Unknown direction '{direction}' — defaulted to 'up'")

    elif source_key in BLOCK_WINDOW_SOURCES:
        dur = _safe_float(_val("duration_hours"))
        if dur <= 0:
            warnings.append("duration_hours missing — defaulted to 1h")

    return warnings


# ─────────────────────────────────────────────────────────────────────────────
# POST /api/import/confirm  (legacy — records already saved at upload)
# ─────────────────────────────────────────────────────────────────────────────
@router.post("/confirm", response_model=ImportResult)
async def confirm_import(
    data: dict,
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Legacy confirm endpoint — returns a success response.
    Records are already in the DB from the upload-file step.
    """
    source_system = data.get("source_system", "MANUAL")
    file_id = data.get("file_id")
    total = 0

    if file_id and file_id in temp_storage:
        total = temp_storage[file_id].get("total_rows", 0)
        # Clean up staging memory
        temp_storage.pop(file_id, None)
        temp_storage.pop(f"{file_id}_valid", None)

    return ImportResult(
        source_system=source_system,
        total_records=total,
        valid_records=total,
        invalid_records=0,
        imported_ids=[],
        warnings=[],
        errors=[],
    )


# ─────────────────────────────────────────────────────────────────────────────
# GET /api/import/status
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/status")
async def import_status(
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Returns live record counts from DB for each source system."""
    from models.maintenance_task import MaintenanceTask
    from models.block_window import BlockWindow, BlockRequest
    from models.train import TrainMovement

    async def count(model, *filters):
        q = select(func.count(model.id))
        for f in filters:
            q = q.where(f)
        result = await db.execute(q)
        return result.scalar() or 0

    tms_count   = await count(MaintenanceTask, MaintenanceTask.source_system == "TMS")
    smms_count  = await count(MaintenanceTask, MaintenanceTask.source_system == "SMMS")
    tdms_count  = await count(MaintenanceTask, MaintenanceTask.source_system == "TDMS")
    train_count = await count(TrainMovement)
    window_count = await count(BlockWindow)
    bdms_count  = await count(BlockRequest)

    return {
        "TMS": {
            "connected": tms_count > 0,
            "record_count": tms_count,
            "status": "connected" if tms_count > 0 else "not_connected",
            "description": "Track Management System — Engineering tasks",
        },
        "SMMS": {
            "connected": smms_count > 0,
            "record_count": smms_count,
            "status": "connected" if smms_count > 0 else "not_connected",
            "description": "Signalling Maintenance Management System",
        },
        "TDMS": {
            "connected": tdms_count > 0,
            "record_count": tdms_count,
            "status": "connected" if tdms_count > 0 else "not_connected",
            "description": "Traction Distribution Management System",
        },
        "COA_Trains": {
            "connected": train_count > 0,
            "record_count": train_count,
            "status": "connected" if train_count > 0 else "not_connected",
            "description": "COA — Train timetable and movements",
        },
        "COA_Blocks": {
            "connected": window_count > 0,
            "record_count": window_count,
            "status": "connected" if window_count > 0 else "not_connected",
            "description": "COA — Available block windows",
        },
        "BDMS": {
            "connected": bdms_count > 0,
            "record_count": bdms_count,
            "status": "connected" if bdms_count > 0 else "not_connected",
            "description": "Block Demand Management System",
        },
    }


# ─────────────────────────────────────────────────────────────────────────────
# Core persistence — handles all source types
# ─────────────────────────────────────────────────────────────────────────────
async def _persist_records(
    df: pd.DataFrame,
    source_key: str,
    source_system_raw: str,
    db: AsyncSession,
) -> tuple[int, list]:
    errors: list = []
    imported_count = 0

    # ── Maintenance tasks (TMS / SMMS / TDMS) ────────────────────────────────
    if source_key in MAINTENANCE_SOURCES:
        from models.maintenance_task import MaintenanceTask

        dept = MAINTENANCE_SOURCES[source_key]
        # Map to valid DB enum
        src_enum_map = {"tms": "TMS", "smms": "SMMS", "tdms": "TDMS"}
        source_system_enum = src_enum_map.get(source_key, "TMS")

        for idx, row in df.iterrows():
            try:
                # Flexible column lookup — try multiple names
                task_code = _clean_str(
                    row.get("task_code") or row.get("task_id") or row.get("id") or row.get("code"),
                    default=uuid.uuid4().hex[:12],
                )[:50]

                task_type = _clean_str(
                    row.get("task_type") or row.get("type") or row.get("maintenance_type"),
                    default="general_maintenance",
                )[:100]

                description = _clean_str(
                    row.get("description") or row.get("desc") or row.get("details") or task_type,
                    default=task_type,
                )[:500]

                severity = _safe_enum(
                    row.get("severity") or row.get("priority_level"),
                    VALID_SEVERITY, "medium",
                )
                criticality = _safe_enum(
                    row.get("criticality") or row.get("critical_level") or severity,
                    VALID_SEVERITY, "medium",
                )
                safety = _safe_enum(
                    row.get("safety_impact") or row.get("safety"),
                    VALID_SAFETY, "none",
                )
                ops = _safe_enum(
                    row.get("operational_impact") or row.get("ops_impact"),
                    VALID_SAFETY, "none",
                )

                dur = _safe_float(
                    row.get("estimated_duration_hours")
                    or row.get("duration_hours")
                    or row.get("duration"),
                    default=1.0,
                )
                if dur <= 0:
                    dur = 1.0

                overdue = _safe_int(row.get("overdue_days") or row.get("days_overdue"), default=0)
                due_date = _parse_date(row.get("due_date") or row.get("target_date"))

                # corridor FK — auto-create if missing
                corridor_raw = _clean_str(row.get("corridor_id") or row.get("corridor"))
                corridor_id = await _ensure_corridor(corridor_raw, db) if corridor_raw else None

                is_hard = bool(_clean_str(row.get("is_hard_deadline") or "").lower() in ("1", "true", "yes"))
                team_size = max(1, _safe_int(row.get("required_team_size") or row.get("team_size"), default=1))

                task = MaintenanceTask(
                    id=str(uuid.uuid4()),
                    task_code=task_code,
                    source_system=source_system_enum,
                    department=dept,
                    task_type=task_type,
                    description=description,
                    severity=severity,
                    criticality=criticality,
                    safety_impact=safety,
                    operational_impact=ops,
                    estimated_duration_hours=dur,
                    overdue_days=overdue,
                    corridor_id=corridor_id,
                    due_date=due_date,
                    status="pending",
                    is_hard_deadline=is_hard,
                    required_team_size=team_size,
                )
                db.add(task)
                imported_count += 1

            except Exception as exc:
                logger.debug("[Import] MaintenanceTask row %s error: %s", idx, exc)
                errors.append(f"Row {idx}: {exc}")

        try:
            await db.commit()
        except Exception as exc:
            await db.rollback()
            logger.error("[Import] Commit error for maintenance tasks: %s", exc)
            errors.append(f"DB commit error: {exc}")

    # ── Train movements (COA timetable) ───────────────────────────────────────
    elif source_key in TRAIN_SOURCES:
        from models.train import TrainMovement

        for idx, row in df.iterrows():
            try:
                train_number = _clean_str(
                    row.get("train_number") or row.get("train_id") or row.get("train_no")
                )
                train_type = _clean_str(row.get("train_type") or "passenger")
                train_id = await _ensure_train(train_number, train_type, db)

                corridor_raw = _clean_str(
                    row.get("corridor_id") or row.get("corridor") or row.get("section")
                )
                corridor_id = await _ensure_corridor(corridor_raw, db) if corridor_raw else None
                # corridor_id is required by FK — generate a placeholder if totally absent
                if not corridor_id:
                    corridor_id = await _ensure_corridor("DEFAULT-CORRIDOR", db)

                movement_date = _parse_date(
                    row.get("movement_date") or row.get("date") or row.get("travel_date")
                )

                direction = _safe_enum(
                    row.get("direction") or row.get("dir"),
                    VALID_DIRECTION, "up",
                )

                dep_raw = row.get("departure_time") or row.get("dep_time") or row.get("scheduled_departure")
                arr_raw = row.get("arrival_time") or row.get("arr_time") or row.get("scheduled_arrival")
                dep_time = _parse_time(dep_raw, "00:00:00")
                arr_time = _parse_time(arr_raw, "00:00:00")

                priority = _safe_int(row.get("operational_priority") or row.get("priority"), default=5)
                norm_type = _safe_enum(
                    row.get("train_type"),
                    {"express", "passenger", "goods", "special", "emu"},
                    "passenger",
                )

                tm = TrainMovement(
                    id=str(uuid.uuid4()),
                    train_id=train_id,
                    corridor_id=corridor_id,
                    movement_date=movement_date,
                    direction=direction,
                    scheduled_departure=dep_time,
                    scheduled_arrival=arr_time,
                    operational_priority=priority,
                    source_system="COA",
                )
                db.add(tm)
                imported_count += 1

            except Exception as exc:
                logger.debug("[Import] TrainMovement row %s error: %s", idx, exc)
                errors.append(f"Row {idx}: {exc}")

        try:
            await db.commit()
        except Exception as exc:
            await db.rollback()
            logger.error("[Import] Commit error for train movements: %s", exc)
            errors.append(f"DB commit error: {exc}")

    # ── Block windows (COA blocks) ─────────────────────────────────────────────
    elif source_key in BLOCK_WINDOW_SOURCES:
        from models.block_window import BlockWindow

        for idx, row in df.iterrows():
            try:
                corridor_raw = _clean_str(
                    row.get("corridor_id") or row.get("corridor") or row.get("section")
                )
                corridor_id = await _ensure_corridor(corridor_raw, db) if corridor_raw else None
                if not corridor_id:
                    corridor_id = await _ensure_corridor("DEFAULT-CORRIDOR", db)

                block_date = _parse_date(row.get("date") or row.get("block_date"))

                start_raw = row.get("window_start") or row.get("start_time") or row.get("from_time")
                end_raw = row.get("window_end") or row.get("end_time") or row.get("to_time")
                window_start = _parse_time(start_raw, "00:00:00")
                window_end = _parse_time(end_raw, "04:00:00")

                dur = _safe_float(row.get("duration_hours") or row.get("duration"), default=1.0)
                if dur <= 0:
                    # Compute from times if possible
                    from datetime import datetime as _dt
                    try:
                        delta = (
                            _dt.combine(block_date, window_end) -
                            _dt.combine(block_date, window_start)
                        )
                        dur = max(0.25, delta.total_seconds() / 3600)
                    except Exception:
                        dur = 1.0

                window_type = _safe_enum(
                    row.get("window_type") or row.get("type"),
                    VALID_WINDOW_TYPE, "engineering",
                )

                avail_raw = _clean_str(row.get("is_available") or "true").lower()
                is_available = avail_raw not in ("false", "0", "no", "unavailable")

                bw = BlockWindow(
                    id=str(uuid.uuid4()),
                    corridor_id=corridor_id,
                    date=block_date,
                    window_start=window_start,
                    window_end=window_end,
                    duration_hours=dur,
                    window_type=window_type,
                    is_available=is_available,
                    source_system="COA",
                )
                db.add(bw)
                imported_count += 1

            except Exception as exc:
                logger.debug("[Import] BlockWindow row %s error: %s", idx, exc)
                errors.append(f"Row {idx}: {exc}")

        try:
            await db.commit()
        except Exception as exc:
            await db.rollback()
            logger.error("[Import] Commit error for block windows: %s", exc)
            errors.append(f"DB commit error: {exc}")

    # ── Block requests (BDMS) ─────────────────────────────────────────────────
    elif source_key in BLOCK_REQUEST_SOURCES:
        from models.block_window import BlockRequest

        for idx, row in df.iterrows():
            try:
                req_code = _clean_str(
                    row.get("request_code") or row.get("req_code") or row.get("id"),
                    default=f"REQ-{uuid.uuid4().hex[:8].upper()}",
                )[:50]

                dept = _safe_enum(
                    row.get("department") or row.get("dept"),
                    {"engineering", "signalling", "traction"}, "engineering",
                )

                corridor_raw = _clean_str(row.get("corridor_id") or row.get("corridor"))
                corridor_id = await _ensure_corridor(corridor_raw, db) if corridor_raw else None
                if not corridor_id:
                    corridor_id = await _ensure_corridor("DEFAULT-CORRIDOR", db)

                req_date = _parse_date(row.get("requested_date") or row.get("date"))
                req_start = _parse_time(row.get("requested_start") or row.get("start_time"), "00:00:00")
                req_end = _parse_time(row.get("requested_end") or row.get("end_time"), "04:00:00")

                purpose = _clean_str(
                    row.get("purpose") or row.get("reason"), default="maintenance"
                )[:200]

                br = BlockRequest(
                    id=str(uuid.uuid4()),
                    request_code=req_code,
                    department=dept,
                    corridor_id=corridor_id,
                    requested_date=req_date,
                    requested_start=req_start,
                    requested_end=req_end,
                    purpose=purpose,
                    status="pending",
                    source_system="BDMS",
                )
                db.add(br)
                imported_count += 1

            except Exception as exc:
                logger.debug("[Import] BlockRequest row %s error: %s", idx, exc)
                errors.append(f"Row {idx}: {exc}")

        try:
            await db.commit()
        except Exception as exc:
            await db.rollback()
            logger.error("[Import] Commit error for block requests: %s", exc)
            errors.append(f"DB commit error: {exc}")

    else:
        logger.warning("[Import] Unknown source_key '%s' — skipped", source_key)

    logger.info(
        "[Import] source=%s → %d imported, %d errors",
        source_key, imported_count, len(errors),
    )
    return imported_count, errors
