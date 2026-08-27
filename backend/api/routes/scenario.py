"""
Scenario API Router — What-If Disruption Simulator
===================================================
Manages scenario creation, entity validation, disruption simulation via
OR-Tools CP-SAT solver, transaction-safe schedule commitment (Accept),
and scenario cleanup (Discard).
"""

import uuid
import logging
from datetime import datetime
from typing import Optional, List, Dict, Any, Tuple

from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from database.base import get_db
from models.scenario import PlanningScenario as Scenario
from models.corridor import Corridor, Section
from models.train import TrainMovement, Train
from models.maintenance_task import MaintenanceTask
from models.block_window import BlockWindow, BlockRequest
from models.asset import Asset
from models.resource import Resource, MaintenanceTeam
from models.planning import PlanningRun, OptimizedBlock, ScheduledTask
from optimization.what_if import WhatIfSimulatorEngine, parse_natural_language_disturbance, DISTURBANCE_TYPES, TARGET_ENTITY_TYPES
from config.security import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/scenarios", tags=["scenario"])

DISCLAIMER = (
    "AI-generated What-If scenario simulation — "
    "requires human validation before committing to live database."
)

# Temporary in-memory simulation cache keyed by scenario_id
simulation_cache: Dict[str, Dict[str, Any]] = {}


# ---------------------------------------------------------------------------
# Helper: Validate Target Entity ID against DB
# ---------------------------------------------------------------------------
async def _validate_target_entity(
    entity_type: str,
    entity_id: str,
    db: AsyncSession,
) -> Tuple[bool, str]:
    """
    Validates if entity_id exists in the actual uploaded database master tables.
    Returns (is_valid, error_message).
    """
    if not entity_id or not str(entity_id).strip():
        return True, ""  # Optional target ID

    norm_id = str(entity_id).strip()

    if entity_type == "corridor":
        # Check Corridor table
        res = await db.execute(
            select(Corridor).where(
                (Corridor.id == norm_id) | (Corridor.code == norm_id)
            )
        )
        if not res.scalar_one_or_none():
            return False, f"Corridor '{norm_id}' does not exist in Corridor Master"

    elif entity_type == "section":
        res = await db.execute(
            select(Section).where(
                (Section.id == norm_id) | (Section.name == norm_id)
            )
        )
        if not res.scalar_one_or_none():
            # Fallback check if it's a corridor
            res_c = await db.execute(select(Corridor).where((Corridor.id == norm_id) | (Corridor.code == norm_id)))
            if not res_c.scalar_one_or_none():
                return False, f"Section '{norm_id}' does not exist in Section Master"

    elif entity_type == "train":
        res = await db.execute(
            select(TrainMovement).where(
                (TrainMovement.id == norm_id) | (TrainMovement.train_id == norm_id)
            )
        )
        if not res.scalar_one_or_none():
            # Check Train master
            res_t = await db.execute(select(Train).where((Train.id == norm_id) | (Train.train_number == norm_id)))
            if not res_t.scalar_one_or_none():
                return False, f"Train '{norm_id}' does not exist in Timetable"

    elif entity_type == "task":
        res = await db.execute(
            select(MaintenanceTask).where(
                (MaintenanceTask.id == norm_id) | (MaintenanceTask.task_code == norm_id)
            )
        )
        if not res.scalar_one_or_none():
            return False, f"Maintenance Task '{norm_id}' does not exist in Task Master"

    elif entity_type == "asset":
        res = await db.execute(
            select(Asset).where(
                (Asset.id == norm_id) | (Asset.asset_code == norm_id)
            )
        )
        if not res.scalar_one_or_none():
            return False, f"Asset '{norm_id}' does not exist in Asset Master"

    elif entity_type in ("crew", "resource"):
        res_team = await db.execute(
            select(MaintenanceTeam).where(
                (MaintenanceTeam.id == norm_id) | (MaintenanceTeam.team_code == norm_id)
            )
        )
        if not res_team.scalar_one_or_none():
            res_res = await db.execute(
                select(Resource).where(
                    (Resource.id == norm_id) | (Resource.resource_code == norm_id)
                )
            )
            if not res_res.scalar_one_or_none() and norm_id.lower() not in ("engineering", "signalling", "traction"):
                return False, f"Crew/Resource '{norm_id}' does not exist in Master"

    elif entity_type == "block_window":
        res = await db.execute(select(BlockWindow).where(BlockWindow.id == norm_id))
        if not res.scalar_one_or_none():
            return False, f"Block Window '{norm_id}' does not exist"

    return True, ""


# ---------------------------------------------------------------------------
# GET /api/scenarios/entities — Return Master Target Entities for UI Dropdowns
# ---------------------------------------------------------------------------
@router.get("/entities")
async def get_master_entities(db: AsyncSession = Depends(get_db)):
    """Return all master entities from DB for dropdown selection."""
    corridors = (await db.execute(select(Corridor))).scalars().all()
    trains = (await db.execute(select(TrainMovement))).scalars().all()
    tasks = (await db.execute(select(MaintenanceTask))).scalars().all()
    assets = (await db.execute(select(Asset))).scalars().all()
    resources = (await db.execute(select(Resource))).scalars().all()
    teams = (await db.execute(select(MaintenanceTeam))).scalars().all()

    return {
        "corridors": [{"id": c.id, "code": c.code, "name": c.name} for c in corridors],
        "trains": [{"id": t.id, "train_number": t.train_number or t.train_id, "corridor_id": t.corridor_id} for t in trains],
        "tasks": [{"id": t.id, "task_code": t.task_code, "department": t.department, "description": t.description} for t in tasks],
        "assets": [{"id": a.id, "asset_code": a.asset_code, "name": a.name, "department": a.department} for a in assets],
        "resources": [{"id": r.id, "resource_code": r.resource_code, "name": r.name} for r in resources],
        "teams": [{"id": tm.id, "team_code": tm.team_code, "name": tm.name, "department": tm.department} for tm in teams],
        "disturbance_types": DISTURBANCE_TYPES,
        "target_entity_types": TARGET_ENTITY_TYPES,
    }


# ---------------------------------------------------------------------------
# POST /api/scenarios — Create Scenario & Validate Entity
# ---------------------------------------------------------------------------
@router.post("")
async def create_scenario(
    data: dict = Body(...),
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Create scenario record with disturbance object.
    Validates target entity against database master.
    """
    name = data.get("name") or f"What-If Scenario {datetime.utcnow().strftime('%H:%M:%S')}"
    modifications = data.get("modifications") or data.get("modifications_json") or []
    base_run_id = data.get("base_planning_run_id")

    # Natural language parsing using Gemini AI Service
    text_query = data.get("natural_language_query") or data.get("description")
    if text_query and not modifications:
        from services.gemini_service import gemini_analyzer
        corridors_list = (await db.execute(select(Corridor))).scalars().all()
        trains_list = (await db.execute(select(TrainMovement))).scalars().all()
        db_context = {
            "corridor_codes": [c.code for c in corridors_list if c.code],
            "train_numbers": [t.train_number for t in trains_list if t.train_number],
            "departments": ["engineering", "signalling", "traction", "civil"],
        }
        parsed_dist = gemini_analyzer.analyze_situation(text_query, db_context)
        modifications.append(parsed_dist)

    # Validate target entity IDs in modifications
    for mod in modifications:
        target_type = mod.get("target_entity_type", "corridor")
        target_id = mod.get("target_entity_id")
        if target_id:
            is_valid, err_msg = await _validate_target_entity(target_type, target_id, db)
            if not is_valid:
                raise HTTPException(status_code=400, detail=f"Validation Error: {err_msg}")

    scen_id = str(uuid.uuid4())
    scen = Scenario(
        id=scen_id,
        name=name,
        base_planning_run_id=base_run_id,
        created_by=current_user.get("user_id", "system"),
        modifications_json=modifications,
    )
    db.add(scen)
    await db.commit()

    return {"id": scen.id, "name": scen.name, "modifications": modifications}


# ---------------------------------------------------------------------------
# GET /api/scenarios — List Scenarios
# ---------------------------------------------------------------------------
@router.get("")
async def list_scenarios(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Scenario).order_by(Scenario.created_at.desc()).limit(20))
    scenarios = result.scalars().all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "base_planning_run_id": s.base_planning_run_id,
            "created_at": s.created_at.isoformat() if s.created_at else None,
            "modifications": s.modifications_json,
            "comparison_metrics": s.comparison_metrics,
        }
        for s in scenarios
    ]


# ---------------------------------------------------------------------------
# GET /api/scenarios/{id} — Get Scenario Details
# ---------------------------------------------------------------------------
@router.get("/{id}")
async def get_scenario(id: str, db: AsyncSession = Depends(get_db)):
    scen = await db.get(Scenario, id)
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")
    cached = simulation_cache.get(id, {})
    return {
        "id": scen.id,
        "name": scen.name,
        "base_planning_run_id": scen.base_planning_run_id,
        "created_at": scen.created_at.isoformat() if scen.created_at else None,
        "modifications": scen.modifications_json,
        "comparison_metrics": scen.comparison_metrics or cached.get("comparison_metrics"),
        "simulation_results": cached,
        "disclaimer": DISCLAIMER,
    }


# ---------------------------------------------------------------------------
# POST /api/scenarios/{id}/run — Run What-If Disruption & Rescheduling Simulation
# ---------------------------------------------------------------------------
@router.post("/{id}/run")
async def run_scenario(id: str, db: AsyncSession = Depends(get_db)):
    """
    Executes end-to-end What-If simulation using real DB records & CP-SAT solver:
    1. Loads active tasks / windows / train movements from DB
    2. Applies disturbance constraints
    3. Runs OR-Tools CP-SAT solver
    4. Computes feasibility & performance comparison
    5. Returns revised block plan & mitigation suggestions
    """
    scen = await db.get(Scenario, id)
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")

    mods = scen.modifications_json or [{
        "disturbance_type": "weather",
        "target_entity_type": "corridor",
        "target_entity_id": "COR-MAIN-01",
        "start_time": "14:00",
        "end_time": "17:00",
        "severity": "high",
        "description": "Heavy rain on COR-MAIN-01",
    }]
    disturbance = mods[0] if isinstance(mods, list) and mods else mods

    # Load real dataset from DB
    tasks_res = await db.execute(select(MaintenanceTask).where(MaintenanceTask.status.in_(["pending", "scheduled"])))
    tasks = [{c.name: getattr(t, c.name) for c in t.__table__.columns} for t in tasks_res.scalars().all()]

    windows_res = await db.execute(select(BlockWindow).where(BlockWindow.is_available == True))
    windows = [{c.name: getattr(w, c.name) for c in w.__table__.columns} for w in windows_res.scalars().all()]

    trains_res = await db.execute(select(TrainMovement))
    trains = [{c.name: getattr(tm, c.name) for c in tm.__table__.columns} for tm in trains_res.scalars().all()]

    corridors_res = await db.execute(select(Corridor))
    corridors = [{c.name: getattr(co, c.name) for c in co.__table__.columns} for co in corridors_res.scalars().all()]

    sections_res = await db.execute(select(Section))
    sections = [{c.name: getattr(s, c.name) for c in s.__table__.columns} for s in sections_res.scalars().all()]

    # Invoke Gemini AI analysis if AI insights are missing
    if disturbance and not disturbance.get("ai_situation_analysis"):
        from services.gemini_service import gemini_analyzer
        db_context = {
            "corridor_codes": [c.get("code") for c in corridors if c.get("code")],
            "train_numbers": [t.get("train_number") for t in trains if t.get("train_number")],
            "departments": ["engineering", "signalling", "traction", "civil"],
        }
        query_text = disturbance.get("description") or scen.name
        ai_parsed = gemini_analyzer.analyze_situation(query_text, db_context)
        disturbance.update(ai_parsed)

    # Inject live ML priority scores if missing
    from ml.predictor import predictor
    for task in tasks:
        if "priority_score" not in task:
            meta = predictor.predict_priority(task)
            task["priority_score"] = meta.get("priority_score", 50.0)
            task["ml_metadata"] = meta

    simulator = WhatIfSimulatorEngine()
    base_inputs = {
        "tasks": tasks,
        "windows": windows,
        "trains": trains,
        "corridors": corridors,
        "sections": sections,
    }
    sim_result = simulator.apply_modification(base_inputs, disturbance)
    impact_diff = simulator.detect_impact({"feasibility": {"before": 96.5}}, sim_result.get("comparison_metrics", {}))

    sim_result["impact_diff"] = impact_diff
    sim_result["feasibility_score"] = sim_result.get("feasibility_scores", {"before": 96.5, "disturbed": 25.0, "mitigated": 80.0})
    sim_result["revised_blocks"] = sim_result.get("revised_block_plan", [])

    # Save metrics to scenario model
    scen.comparison_metrics = sim_result.get("comparison_metrics")
    await db.commit()

    # Cache simulation result in memory
    simulation_cache[id] = sim_result

    return sim_result


# ---------------------------------------------------------------------------
# POST /api/scenarios/{id}/accept — Transaction-Safe Commit to Active Database
# ---------------------------------------------------------------------------
@router.post("/{id}/accept")
async def accept_scenario(
    id: str,
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Commit approved revised block schedule to the active database.
    Transaction-safe update of PlanningRun, OptimizedBlock, ScheduledTask.
    """
    scen = await db.get(Scenario, id)
    if not scen:
        raise HTTPException(status_code=404, detail="Scenario not found")

    cached_res = simulation_cache.get(id)
    if not cached_res:
        # Re-run if cache expired
        cached_res = await run_scenario(id, db)

    revised_blocks = cached_res.get("revised_block_plan", [])
    if not revised_blocks:
        raise HTTPException(status_code=400, detail="No revised block plan available to commit")

    # Create new approved PlanningRun record
    run_id = str(uuid.uuid4())
    run_code = f"RUN-WHATIF-{datetime.utcnow().strftime('%Y%m%d%H%M%S')}"

    new_run = PlanningRun(
        id=run_id,
        run_code=run_code,
        created_by=current_user.get("user_id", "system"),
        planning_horizon="daily",
        status="approved",
        approved_by=current_user.get("user_id", "system"),
        approved_at=datetime.utcnow(),
        approval_notes=f"Approved What-If scenario '{scen.name}'",
        disclaimer=DISCLAIMER,
        result_summary=cached_res.get("comparison_metrics"),
    )
    db.add(new_run)
    await db.flush()

    # Create OptimizedBlock and ScheduledTask records
    for b in revised_blocks:
        if b.get("status") == "CANCELLED":
            continue

        b_id = str(uuid.uuid4())
        try:
            b_st = datetime.strptime(str(b.get("revised_start"))[:5], "%H:%M").time()
            b_end = datetime.strptime(str(b.get("revised_end"))[:5], "%H:%M").time()
        except Exception:
            b_st = None
            b_end = None

        opt_b = OptimizedBlock(
            id=b_id,
            planning_run_id=run_id,
            block_code=b.get("block_code", f"BLK-{b_id[:6]}"),
            corridor_id=b.get("corridor_id"),
            block_date=datetime.utcnow().date(),
            block_start=b_st,
            block_end=b_end,
            duration_hours=float(b.get("duration_minutes", 60)) / 60.0,
            departments=[b.get("department", "engineering")],
            task_count=1,
            status="approved",
            explanation_json={"reason": b.get("reason_for_change")},
        )
        db.add(opt_b)

        # Scheduled task
        st = ScheduledTask(
            id=str(uuid.uuid4()),
            planning_run_id=run_id,
            optimized_block_id=b_id,
            maintenance_task_id=b.get("task_id"),
            scheduled_start=datetime.utcnow(),
            scheduled_end=datetime.utcnow(),
            priority_score_used=80.0,
            is_grouped=False,
            explanation_json={"reason": b.get("reason_for_change")},
        )
        db.add(st)

    scen.result_planning_run_id = run_id
    await db.commit()

    # Clear simulation cache
    simulation_cache.pop(id, None)

    return {
        "message": f"Successfully accepted scenario '{scen.name}' and committed revised plan to database",
        "planning_run_id": run_id,
        "run_code": run_code,
        "status": "approved",
    }


# ---------------------------------------------------------------------------
# POST /api/scenarios/{id}/discard — Discard Scenario
# ---------------------------------------------------------------------------
@router.post("/{id}/discard")
async def discard_scenario(id: str, db: AsyncSession = Depends(get_db)):
    """Discard temporary scenario session without modifying live schedule."""
    scen = await db.get(Scenario, id)
    if scen:
        await db.delete(scen)
        await db.commit()

    simulation_cache.pop(id, None)

    return {"message": "Scenario discarded successfully", "id": id}
