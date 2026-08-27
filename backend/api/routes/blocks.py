from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from database.base import get_db
from models.block_window import BlockWindow, BlockRequest
from typing import Optional

router = APIRouter(prefix="/api", tags=["blocks"])

@router.get("/blocks/windows")
async def list_block_windows(
    corridor_id: Optional[str] = None,
    date: Optional[str] = None,
    is_available: Optional[bool] = None,
    db: AsyncSession = Depends(get_db)
):
    query = select(BlockWindow)
    if corridor_id: query = query.where(BlockWindow.corridor_id == corridor_id)
    if date: query = query.where(BlockWindow.date == date)
    if is_available is not None: query = query.where(BlockWindow.is_available == is_available)
    result = await db.execute(query)
    return result.scalars().all()

@router.get("/block-requests")
async def list_block_requests(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(BlockRequest))
    return result.scalars().all()
