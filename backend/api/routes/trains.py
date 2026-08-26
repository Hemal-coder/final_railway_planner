from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from database.base import get_db
from models.train import Train, TrainMovement
from typing import Optional

router = APIRouter(prefix="/api/trains", tags=["trains"])

@router.get("")
async def list_trains(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Train))
    return result.scalars().all()

@router.get("/movements")
async def list_movements(
    corridor_id: Optional[str] = None,
    date: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    query = select(TrainMovement)
    if corridor_id:
        query = query.where(TrainMovement.corridor_id == corridor_id)
    if date:
        query = query.where(TrainMovement.movement_date == date)
    result = await db.execute(query)
    return result.scalars().all()
