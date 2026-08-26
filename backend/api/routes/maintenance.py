from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, delete
from database.base import get_db
from models.maintenance_task import MaintenanceTask
from schemas.all_schemas import MaintenanceTaskCreate, MaintenanceTaskRead
from config.security import get_current_user
import uuid
from typing import Optional, List
from services.priority.engine import PriorityEngine

router = APIRouter(prefix="/api/maintenance", tags=["maintenance"])

@router.get("", response_model=List[MaintenanceTaskRead])
async def list_tasks(
    status: Optional[str] = None,
    department: Optional[str] = None,
    severity: Optional[str] = None,
    corridor_id: Optional[str] = None,
    overdue_only: bool = False,
    db: AsyncSession = Depends(get_db)
):
    query = select(MaintenanceTask)
    if status: query = query.where(MaintenanceTask.status == status)
    if department: query = query.where(MaintenanceTask.department == department)
    if severity: query = query.where(MaintenanceTask.severity == severity)
    if corridor_id: query = query.where(MaintenanceTask.corridor_id == corridor_id)
    if overdue_only: query = query.where(MaintenanceTask.overdue_days > 0)
    
    result = await db.execute(query)
    tasks = result.scalars().all()
    return [MaintenanceTaskRead.model_validate(t) for t in tasks]

@router.post("", response_model=MaintenanceTaskRead)
async def create_task(data: MaintenanceTaskCreate, current_user=Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    task_id = str(uuid.uuid4())
    task = MaintenanceTask(
        id=task_id,
        task_code=f"MANUAL-{task_id[:8]}",
        status="pending",
        **data.model_dump()
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)
    return MaintenanceTaskRead.model_validate(task)

@router.get("/{id}", response_model=MaintenanceTaskRead)
async def get_task(id: str, db: AsyncSession = Depends(get_db)):
    task = await db.get(MaintenanceTask, id)
    if not task: raise HTTPException(404, "Task not found")
    return MaintenanceTaskRead.model_validate(task)

@router.put("/{id}", response_model=MaintenanceTaskRead)
async def update_task(id: str, data: MaintenanceTaskCreate, current_user=Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    task = await db.get(MaintenanceTask, id)
    if not task: raise HTTPException(404, "Task not found")
    for k, v in data.model_dump().items():
        setattr(task, k, v)
    await db.commit()
    await db.refresh(task)
    return MaintenanceTaskRead.model_validate(task)

@router.delete("/{id}")
async def delete_task(id: str, current_user=Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    task = await db.get(MaintenanceTask, id)
    if not task: raise HTTPException(404, "Task not found")
    await db.delete(task)
    await db.commit()
    return {"message": "Deleted successfully"}

@router.post("/calculate-priorities")
async def calculate_priorities(current_user=Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(MaintenanceTask).where(MaintenanceTask.status == 'pending'))
    tasks = result.scalars().all()
    engine = PriorityEngine()
    count = 0
    for task in tasks:
        td = {c.name: getattr(task, c.name) for c in task.__table__.columns}
        score, expl = engine.calculate_score(td)
        task.priority_score = score
        task.priority_explanation = expl
        count += 1
    await db.commit()
    return {"message": f"Calculated priorities for {count} tasks"}
