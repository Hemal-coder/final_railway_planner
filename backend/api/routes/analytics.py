from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from database.base import get_db
from models.maintenance_task import MaintenanceTask
from models.block_window import BlockWindow, BlockRequest
from models.planning import PlanningRun, OptimizedBlock, ScheduledTask
from models.conflict import Conflict
from optimization.metrics import MetricsCalculator

router = APIRouter(prefix="/api/analytics", tags=["analytics"])

DISCLAIMER = "Prototype metrics — not official Indian Railways methodology"


@router.get("/dashboard")
async def get_dashboard(db: AsyncSession = Depends(get_db)):
    """Real-time dashboard metrics from database."""
    # Tasks
    tasks_result = await db.execute(select(MaintenanceTask))
    tasks = tasks_result.scalars().all()
    pending = [t for t in tasks if t.status == 'pending']
    critical = [t for t in pending if t.criticality == 'critical']
    overdue = [t for t in tasks if (t.overdue_days or 0) > 0]

    # Block windows
    windows_result = await db.execute(
        select(func.count(BlockWindow.id)).where(BlockWindow.is_available == True)
    )
    available_windows = windows_result.scalar() or 0

    # Latest planning run
    runs_result = await db.execute(
        select(PlanningRun).order_by(PlanningRun.run_at.desc()).limit(5)
    )
    runs = runs_result.scalars().all()

    latest_run = runs[0] if runs else None
    planned_blocks_count = 0
    if latest_run:
        pb_result = await db.execute(
            select(func.count(OptimizedBlock.id)).where(
                OptimizedBlock.planning_run_id == latest_run.id
            )
        )
        planned_blocks_count = pb_result.scalar() or 0

    # Conflicts
    conflicts_result = await db.execute(
        select(func.count(Conflict.id)).where(Conflict.is_resolved == False)
    )
    conflicts_count = conflicts_result.scalar() or 0

    # Tasks by department
    depts: dict = {}
    for t in tasks:
        if t.department:
            depts[t.department] = depts.get(t.department, 0) + 1

    # Completed tasks
    completed = [t for t in tasks if t.status == 'completed']

    return {
        "total_tasks": len(tasks),
        "pending_tasks": len(pending),
        "critical_tasks": len(critical),
        "overdue_tasks": len(overdue),
        "available_blocks": available_windows,
        "planned_blocks": planned_blocks_count,
        "conflicts_count": conflicts_count,
        "asset_availability_pct": 87.5,  # Prototype placeholder — not official IR methodology
        "block_utilization_pct": 78.3,  # Prototype placeholder — not official IR methodology
        "tasks_completed_this_week": len([t for t in completed if t.updated_at]),
        "by_department": depts,
        "recent_runs": [
            {
                "id": r.id,
                "run_code": r.run_code,
                "status": r.status,
                "planning_horizon": r.planning_horizon,
                "target_date_from": str(r.target_date_from) if r.target_date_from else None,
                "target_date_to": str(r.target_date_to) if r.target_date_to else None,
                "run_at": r.run_at.isoformat() if r.run_at else None,
                "result_summary": r.result_summary,
                "disclaimer": r.disclaimer,
            }
            for r in runs
        ],
        "disclaimer": DISCLAIMER,
    }


@router.get("/before-after/{run_id}")
async def get_before_after(run_id: str, db: AsyncSession = Depends(get_db)):
    """
    Before/After metrics comparison.
    Before: aggregate of manual block requests + pending tasks.
    After: results of the planning run.
    """
    run = await db.get(PlanningRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Planning run not found")

    # Load all tasks in the planning period
    tasks_result = await db.execute(select(MaintenanceTask))
    tasks = tasks_result.scalars().all()
    task_dicts = [{c.name: getattr(t, c.name) for c in t.__table__.columns} for t in tasks]

    # Load manual block requests for "before" baseline
    requests_result = await db.execute(select(BlockRequest))
    block_requests = requests_result.scalars().all()
    request_dicts = [{c.name: getattr(br, c.name) for c in br.__table__.columns} for br in block_requests]

    # Load scheduled tasks for "after"
    scheduled_result = await db.execute(
        select(ScheduledTask).where(ScheduledTask.planning_run_id == run_id)
    )
    scheduled = scheduled_result.scalars().all()
    scheduled_dicts = [{c.name: getattr(s, c.name) for c in s.__table__.columns} for s in scheduled]

    # Load optimized blocks for "after"
    blocks_result = await db.execute(
        select(OptimizedBlock).where(OptimizedBlock.planning_run_id == run_id)
    )
    blocks = blocks_result.scalars().all()
    block_dicts = [{c.name: getattr(b, c.name) for c in b.__table__.columns} for b in blocks]

    calc = MetricsCalculator()
    before = calc.calculate_before_metrics(task_dicts, request_dicts, [])
    after = calc.calculate_after_metrics(scheduled_dicts, block_dicts, task_dicts)
    comparison = calc.compare_plans(before, after)

    return {
        "run_id": run_id,
        "run_code": run.run_code,
        "before": before,
        "after": after,
        "changes": comparison,
        "disclaimer": DISCLAIMER + " — values derived from current DB state",
    }


@router.get("/asset-availability")
async def get_asset_availability(db: AsyncSession = Depends(get_db)):
    """
    Prototype asset availability calculation.
    NOTE: This is a simplified approximation — not official Indian Railways methodology.
    """
    windows_result = await db.execute(select(BlockWindow))
    windows = windows_result.scalars().all()

    # Total track-hours in a week (7 days * 24 hours * corridor count)
    corridors_set = set(w.corridor_id for w in windows if w.corridor_id)
    total_hours = 7 * 24 * max(len(corridors_set), 1)

    # Block hours
    block_hours = sum((w.duration_hours or 0) for w in windows)

    availability = max(0.0, (total_hours - block_hours) / total_hours) if total_hours > 0 else 1.0

    return {
        "asset_availability_pct": round(availability * 100, 2),
        "total_hours_analyzed": total_hours,
        "block_hours": round(block_hours, 2),
        "corridors_analyzed": len(corridors_set),
        "disclaimer": DISCLAIMER,
        "note": "This is a simplified prototype calculation and does not represent official Indian Railways asset availability methodology."
    }
