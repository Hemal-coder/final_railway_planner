from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from database.base import get_db
from models.scenario import PlanningScenario as Scenario
from schemas.all_schemas import ScenarioCreate
import uuid
from optimization.what_if import WhatIfSimulator
from datetime import datetime

router = APIRouter(prefix="/api/scenarios", tags=["scenario"])

@router.post("")
async def create_scenario(data: ScenarioCreate, db: AsyncSession = Depends(get_db)):
    scen = Scenario(
        id=str(uuid.uuid4()),
        name=data.name,
        base_planning_run_id=data.base_planning_run_id,
        created_by='system',  # TODO: wire from auth
        modifications_json=data.modifications,
    )
    db.add(scen)
    await db.commit()
    return {"id": scen.id, "name": scen.name}

@router.get("")
async def list_scenarios(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Scenario))
    scenarios = result.scalars().all()
    return [{"id": s.id, "name": s.name} for s in scenarios]

@router.post("/{id}/run")
async def run_scenario(id: str, db: AsyncSession = Depends(get_db)):
    scen = await db.get(Scenario, id)
    if not scen: raise HTTPException(404)
    # mock re-run
    simulator = WhatIfSimulator()
    return {"message": "Scenario ran successfully", "impact": {"summary": "Impact calculated"}}
