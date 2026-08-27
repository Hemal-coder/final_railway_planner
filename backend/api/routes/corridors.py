from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from database.base import get_db
from models.corridor import Corridor
from schemas.all_schemas import CorridorCreate, CorridorRead
import uuid

router = APIRouter(prefix="/api/corridors", tags=["corridors"])

@router.get("", response_model=list[CorridorRead])
async def list_corridors(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Corridor))
    return [CorridorRead.model_validate(c) for c in result.scalars().all()]

@router.post("", response_model=CorridorRead)
async def create_corridor(data: CorridorCreate, db: AsyncSession = Depends(get_db)):
    c = Corridor(id=str(uuid.uuid4()), **data.model_dump())
    db.add(c)
    await db.commit()
    await db.refresh(c)
    return CorridorRead.model_validate(c)

@router.get("/{id}", response_model=CorridorRead)
async def get_corridor(id: str, db: AsyncSession = Depends(get_db)):
    c = await db.get(Corridor, id)
    if not c: raise HTTPException(404)
    return CorridorRead.model_validate(c)
