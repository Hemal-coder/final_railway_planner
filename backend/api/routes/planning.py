from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from database.base import get_db
from models.maintenance_task import MaintenanceTask
from models.block_window import BlockWindow, BlockRequest
from models.train import TrainMovement
from models.planning import PlanningRun, OptimizedBlock, ScheduledTask
from schemas.all_schemas import PlanningRunCreate
from config.security import get_current_user
from services.planning import MLSchedulerService
from optimization.explainer import PlanExplainer
from optimization.metrics import MetricsCalculator
import uuid
from datetime import datetime
from typing import Optional
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/planning", tags=["planning"])

DISCLAIMER = (
    "AI-generated planning recommendation — "
    "requires authorized human validation before operational execution."
)


# ---------------------------------------------------------------------------
# Helper: serialize SQLAlchemy row → dict with ISO strings
# ---------------------------------------------------------------------------
def _row_to_dict(obj) -> dict:
    d = {c.name: getattr(obj, c.name) for c in obj.__table__.columns}
    for k, v in d.items():
        if hasattr(v, "isoformat"):
            d[k] = v.isoformat()
        elif hasattr(v, "strftime"):
            d[k] = str(v)
    return d


# ---------------------------------------------------------------------------
# POST /api/planning/generate
# ---------------------------------------------------------------------------
@router.post("/generate")
async def generate_plan(
    request: PlanningRunCreate,
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Full ML + CP-SAT optimization pipeline:
    1. Load tasks / block windows / train movements from DB
    2. Run live ML inference (priority_model.joblib) on every task
    3. Feed ML-scored tasks into OR-Tools CP-SAT solver
    4. Persist optimized blocks and scheduled tasks to DB
    5. Return enriched plan with ML metadata badges and solver metrics
    """
    run_id = str(uuid.uuid4())
    run_code = f"RUN-{datetime.utcnow().strftime('%Y%m%d%H%M%S')}"

    # Create planning run record (status=running)
    pr = PlanningRun(
        id=run_id,
        run_code=run_code,
        created_by=current_user.get("user_id", "system"),
        planning_horizon=request.planning_horizon,
        target_date_from=request.target_date_from,
        target_date_to=request.target_date_to,
        status="running",
        optimizer_params=request.optimizer_params,
        hard_constraints_json=request.hard_constraints,
        soft_objectives_json=request.soft_objectives,
        disclaimer=DISCLAIMER,
    )
    db.add(pr)
    await db.commit()

    try:
        # ----------------------------------------------------------------
        # Load data from DB
        # ----------------------------------------------------------------
        tasks_result = await db.execute(
            select(MaintenanceTask).where(
                MaintenanceTask.status.in_(["pending", "scheduled"])
            )
        )
        tasks = tasks_result.scalars().all()

        windows_result = await db.execute(
            select(BlockWindow).where(BlockWindow.is_available == True)
        )
        windows = windows_result.scalars().all()

        trains_result = await db.execute(select(TrainMovement))
        trains = trains_result.scalars().all()

        task_dicts = [_row_to_dict(t) for t in tasks]
        window_dicts = [_row_to_dict(w) for w in windows]
        train_dicts = [_row_to_dict(tm) for tm in trains]

        logger.info(
            "[Planning] Run %s — %d tasks, %d windows, %d movements",
            run_code, len(task_dicts), len(window_dicts), len(train_dicts),
        )

        # ----------------------------------------------------------------
        # Build optimizer config from request params
        # ----------------------------------------------------------------
        optimizer_config: dict = {}
        if request.optimizer_params:
            if "soft_weights" in request.optimizer_params:
                optimizer_config["soft_weights"] = request.optimizer_params["soft_weights"]
            if "time_limit_seconds" in request.optimizer_params:
                pass  # handled below

        time_limit = int(
            (request.optimizer_params or {}).get("time_limit_seconds", 60)
        )
        hard_constraints = request.hard_constraints or {
            "enforce_train_conflicts": True,
            "enforce_corridor_match": True,
            "enforce_team_capacity": True,
            "enforce_hard_deadlines": True,
        }

        # ----------------------------------------------------------------
        # Run ML inference + CP-SAT via MLSchedulerService
        # ----------------------------------------------------------------
        scheduler_service = MLSchedulerService(config=optimizer_config)
        result = scheduler_service.run(
            tasks=task_dicts,
            windows=window_dicts,
            train_movements=train_dicts,
            hard_constraints=hard_constraints,
            time_limit_seconds=time_limit,
        )

        # ----------------------------------------------------------------
        # Generate explanations
        # ----------------------------------------------------------------
        explainer = PlanExplainer()
        run_explanation = explainer.generate_run_explanation(result)

        # ----------------------------------------------------------------
        # Persist optimized blocks and scheduled tasks
        # ----------------------------------------------------------------
        block_ids = []
        for block_idx, block_result in enumerate(result.get("optimized_blocks", [])):
            window = block_result.get("window", {})
            block_tasks = block_result.get("tasks", [])
            departments = list(set(t.get("department") for t in block_tasks if t.get("department")))
            critical_count = sum(
                1 for t in block_tasks if str(t.get("criticality", "")).lower() == "critical"
            )

            block_explanation = explainer.explain_block(
                block={"block_code": f"BLK-{run_code[-6:]}-{block_idx + 1:03d}", **window},
                scheduled_tasks=block_tasks,
            )

            block_id = str(uuid.uuid4())
            block_code = f"BLK-{run_code[-6:]}-{block_idx + 1:03d}"

            # Parse window times
            try:
                block_start = datetime.strptime(
                    str(window.get("window_start", "00:00:00"))[:8], "%H:%M:%S"
                ).time()
                block_end = datetime.strptime(
                    str(window.get("window_end", "00:00:00"))[:8], "%H:%M:%S"
                ).time()
                block_date_str = str(window.get("date", ""))
                block_date = (
                    datetime.strptime(block_date_str, "%Y-%m-%d").date()
                    if block_date_str else None
                )
            except (ValueError, AttributeError):
                block_start = None
                block_end = None
                block_date = None

            opt_block = OptimizedBlock(
                id=block_id,
                planning_run_id=run_id,
                block_code=block_code,
                corridor_id=window.get("corridor_id"),
                block_date=block_date,
                block_start=block_start,
                block_end=block_end,
                duration_hours=window.get("duration_hours", 0),
                departments=departments,
                task_count=len(block_tasks),
                critical_task_count=critical_count,
                status="proposed",
                explanation_json=block_explanation,
            )
            db.add(opt_block)
            block_ids.append(block_id)

            # Save scheduled tasks with ML metadata
            for task in block_tasks:
                ml_meta = task.get("ml_metadata", {})
                try:
                    sched_start_time = block_start
                    sched_end_time = block_end
                    sched_start = datetime.combine(block_date or datetime.utcnow().date(), sched_start_time) if sched_start_time else datetime.utcnow()
                    sched_end = datetime.combine(block_date or datetime.utcnow().date(), sched_end_time) if sched_end_time else datetime.utcnow()
                except Exception:
                    sched_start = datetime.utcnow()
                    sched_end = datetime.utcnow()

                sched_task = ScheduledTask(
                    id=str(uuid.uuid4()),
                    planning_run_id=run_id,
                    optimized_block_id=block_id,
                    maintenance_task_id=task.get("id"),
                    scheduled_start=sched_start,
                    scheduled_end=sched_end,
                    priority_score_used=task.get("priority_score", 0),
                    is_grouped=len(block_tasks) > 1,
                    explanation_json={
                        "ml_metadata": ml_meta,
                        "block_code": block_code,
                    },
                )
                db.add(sched_task)

        # ----------------------------------------------------------------
        # Compute metrics
        # ----------------------------------------------------------------
        metrics_calc = MetricsCalculator()
        after_metrics = metrics_calc.calculate_after_metrics(
            scheduled_tasks=result.get("scheduled_tasks", []),
            blocks=result.get("optimized_blocks", []),
            all_tasks=task_dicts,
        )

        solver_metrics = result.get("solver_metrics", {})

        # ----------------------------------------------------------------
        # Build result summary
        # ----------------------------------------------------------------
        result_summary = {
            "solver_status": result.get("status"),
            "total_tasks_scheduled": len(result.get("scheduled_tasks", [])),
            "total_blocks": len(result.get("optimized_blocks", [])),
            "unscheduled_count": len(result.get("unscheduled_tasks", [])),
            "critical_scheduled": sum(
                1 for t in result.get("scheduled_tasks", [])
                if any(
                    td.get("id") == t.get("task_id")
                    and str(td.get("criticality", "")).lower() == "critical"
                    for td in task_dicts
                )
            ),
            "multi_dept_blocks": sum(
                1 for b in result.get("optimized_blocks", [])
                if len(set(t.get("department") for t in b.get("tasks", []))) > 1
            ),
            "metrics": after_metrics,
            "solver_metrics": solver_metrics,
            "explanation": run_explanation,
            "unscheduled_reasons": result.get("unscheduled_reasons", {}),
            "ml_bundling_groups": result.get("ml_bundling_groups", []),
            "model_info": result.get("model_info", {}),
        }

        final_status = (
            "completed"
            if result.get("status") in ("OPTIMAL", "FEASIBLE")
            else "failed"
        )
        pr.status = final_status
        pr.result_summary = result_summary
        await db.commit()

        # ----------------------------------------------------------------
        # Build rich API response
        # ----------------------------------------------------------------
        optimized_blocks_response = []
        for block_result in result.get("optimized_blocks", []):
            window = block_result.get("window", {})
            tasks_in_block = block_result.get("tasks", [])
            optimized_blocks_response.append({
                "window": window,
                "tasks": [
                    {
                        **t,
                        "ml_metadata": t.get("ml_metadata", {}),
                    }
                    for t in tasks_in_block
                ],
                "department_count": len(set(t.get("department") for t in tasks_in_block)),
            })

        unscheduled_response = [
            {
                **t,
                "ml_metadata": t.get("ml_metadata", {}),
                "bottleneck_reason": result.get("unscheduled_reasons", {}).get(t.get("id"), ""),
            }
            for t in result.get("unscheduled_tasks", [])
        ]

        return {
            "run_id": run_id,
            "run_code": run_code,
            "status": final_status,
            "summary": result_summary,
            "optimized_blocks": optimized_blocks_response,
            "unscheduled_tasks": unscheduled_response,
            "solver_metrics": solver_metrics,
            "model_info": result.get("model_info", {}),
            "disclaimer": DISCLAIMER,
        }

    except Exception as exc:
        logger.exception("[Planning] Run %s failed: %s", run_id, exc)
        pr.status = "failed"
        pr.error_message = str(exc)
        await db.commit()
        raise HTTPException(
            status_code=500,
            detail={
                "error": "Optimization failed",
                "message": str(exc),
                "run_id": run_id,
                "suggested_actions": [
                    "Verify that maintenance tasks and block windows are loaded",
                    "Check that corridors are assigned to tasks",
                    "Review ML model files (priority_model.joblib, bundling_model.joblib)",
                ],
            },
        )


# ---------------------------------------------------------------------------
# GET /api/planning/
# ---------------------------------------------------------------------------
@router.get("/")
async def list_planning_runs(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(PlanningRun).order_by(PlanningRun.run_at.desc()).limit(50)
    )
    runs = result.scalars().all()
    return [
        {**_row_to_dict(r), "disclaimer": DISCLAIMER}
        for r in runs
    ]


# ---------------------------------------------------------------------------
# GET /api/planning/weekly
# ---------------------------------------------------------------------------
@router.get("/weekly")
async def get_weekly_plan(date_from: str, date_to: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(OptimizedBlock)
        .where(
            OptimizedBlock.block_date >= date_from,
            OptimizedBlock.block_date <= date_to,
        )
        .order_by(OptimizedBlock.block_date, OptimizedBlock.block_start)
    )
    blocks = result.scalars().all()
    by_date: dict = {}
    for block in blocks:
        date_str = str(block.block_date)
        if date_str not in by_date:
            by_date[date_str] = []
        by_date[date_str].append(_row_to_dict(block))
    return {"weeks": by_date, "disclaimer": DISCLAIMER}


# ---------------------------------------------------------------------------
# GET /api/planning/monthly
# ---------------------------------------------------------------------------
@router.get("/monthly")
async def get_monthly_plan(year: int, month: int, db: AsyncSession = Depends(get_db)):
    from datetime import date
    import calendar

    _, last_day = calendar.monthrange(year, month)
    date_from = date(year, month, 1)
    date_to = date(year, month, last_day)

    result = await db.execute(
        select(OptimizedBlock).where(
            OptimizedBlock.block_date >= date_from,
            OptimizedBlock.block_date <= date_to,
        )
    )
    blocks = result.scalars().all()
    by_date: dict = {}
    for block in blocks:
        date_str = str(block.block_date)
        if date_str not in by_date:
            by_date[date_str] = {"blocks": [], "task_count": 0, "has_critical": False}
        bd = _row_to_dict(block)
        by_date[date_str]["blocks"].append(bd)
        by_date[date_str]["task_count"] += block.task_count or 0
        if block.critical_task_count and block.critical_task_count > 0:
            by_date[date_str]["has_critical"] = True
    return {"month": by_date, "year": year, "month_num": month, "disclaimer": DISCLAIMER}


# ---------------------------------------------------------------------------
# GET /api/planning/{run_id}
# ---------------------------------------------------------------------------
@router.get("/{run_id}")
async def get_planning_run(run_id: str, db: AsyncSession = Depends(get_db)):
    run = await db.get(PlanningRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Planning run not found")

    run_data = _row_to_dict(run)
    run_data["disclaimer"] = DISCLAIMER

    # Also fetch associated blocks for this run
    blocks_result = await db.execute(
        select(OptimizedBlock).where(OptimizedBlock.planning_run_id == run_id)
    )
    blocks = blocks_result.scalars().all()
    run_data["blocks"] = [_row_to_dict(b) for b in blocks]

    # Unscheduled task IDs from result_summary
    result_summary = run.result_summary or {}
    unscheduled_reasons = result_summary.get("unscheduled_reasons", {})
    run_data["unscheduled_tasks"] = [
        {"id": tid, "bottleneck_reason": reason}
        for tid, reason in unscheduled_reasons.items()
    ]
    run_data["solver_metrics"] = result_summary.get("solver_metrics", {})
    run_data["model_info"] = result_summary.get("model_info", {})

    return run_data


# ---------------------------------------------------------------------------
# GET /api/planning/{run_id}/blocks
# ---------------------------------------------------------------------------
@router.get("/{run_id}/blocks")
async def get_run_blocks(run_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(OptimizedBlock).where(OptimizedBlock.planning_run_id == run_id)
    )
    blocks = result.scalars().all()

    block_list = []
    for b in blocks:
        bd = _row_to_dict(b)

        # Fetch associated scheduled tasks for this block
        tasks_result = await db.execute(
            select(ScheduledTask).where(ScheduledTask.optimized_block_id == b.id)
        )
        scheduled = tasks_result.scalars().all()
        bd["tasks"] = []
        for st in scheduled:
            std = _row_to_dict(st)
            # Attach ML metadata from explanation_json
            std["ml_metadata"] = (st.explanation_json or {}).get("ml_metadata", {})
            bd["tasks"].append(std)

        block_list.append(bd)

    return block_list


# ---------------------------------------------------------------------------
# GET /api/planning/{run_id}/scheduled-tasks
# ---------------------------------------------------------------------------
@router.get("/{run_id}/scheduled-tasks")
async def get_run_scheduled_tasks(run_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ScheduledTask).where(ScheduledTask.planning_run_id == run_id)
    )
    tasks = result.scalars().all()
    return [
        {
            **_row_to_dict(t),
            "ml_metadata": (t.explanation_json or {}).get("ml_metadata", {}),
        }
        for t in tasks
    ]


# ---------------------------------------------------------------------------
# GET /api/planning/{run_id}/conflicts
# ---------------------------------------------------------------------------
@router.get("/{run_id}/conflicts")
async def get_run_conflicts(run_id: str, db: AsyncSession = Depends(get_db)):
    from models.conflict import Conflict

    result = await db.execute(
        select(Conflict).where(Conflict.planning_run_id == run_id)
    )
    conflicts = result.scalars().all()
    return [_row_to_dict(cf) for cf in conflicts]


# ---------------------------------------------------------------------------
# GET /api/planning/{run_id}/explanation
# ---------------------------------------------------------------------------
@router.get("/{run_id}/explanation")
async def get_run_explanation(run_id: str, db: AsyncSession = Depends(get_db)):
    run = await db.get(PlanningRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Planning run not found")
    explainer = PlanExplainer()
    explanation = explainer.generate_run_explanation(run.result_summary or {})
    explanation["disclaimer"] = DISCLAIMER
    return explanation


# ---------------------------------------------------------------------------
# POST /api/planning/{run_id}/approve
# ---------------------------------------------------------------------------
@router.post("/{run_id}/approve")
async def approve_plan(
    run_id: str,
    notes: Optional[str] = Body(default=None),
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.get("role") not in ("administrator", "control_officer", "engineering_planner"):
        raise HTTPException(
            status_code=403,
            detail="Only Control Officers and Administrators can approve plans",
        )
    run = await db.get(PlanningRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Planning run not found")
    if run.status not in ("completed", "pending"):
        raise HTTPException(status_code=400, detail=f"Cannot approve plan in status: {run.status}")

    run.status = "approved"
    run.approved_by = current_user.get("user_id")
    run.approved_at = datetime.utcnow()
    run.approval_notes = notes
    await db.commit()

    from models.audit_log import AuditLog

    audit = AuditLog(
        id=str(uuid.uuid4()),
        user_id=current_user.get("user_id"),
        action="APPROVE_PLAN",
        entity_type="PlanningRun",
        entity_id=run_id,
        details_json={"notes": notes, "run_code": run.run_code},
    )
    db.add(audit)
    await db.commit()

    return {"message": "Plan approved", "run_id": run_id, "disclaimer": DISCLAIMER}


# ---------------------------------------------------------------------------
# POST /api/planning/{run_id}/reject
# ---------------------------------------------------------------------------
@router.post("/{run_id}/reject")
async def reject_plan(
    run_id: str,
    reason: str = Body(default=""),
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.get("role") not in ("administrator", "control_officer", "engineering_planner"):
        raise HTTPException(
            status_code=403,
            detail="Only Control Officers and Administrators can reject plans",
        )
    run = await db.get(PlanningRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Planning run not found")

    run.status = "rejected"
    run.approval_notes = reason
    await db.commit()

    return {"message": "Plan rejected", "run_id": run_id, "disclaimer": DISCLAIMER}


# ---------------------------------------------------------------------------
# Kept for backward compat
# ---------------------------------------------------------------------------
PlanExplainer = PlanExplainer  # re-export if needed downstream