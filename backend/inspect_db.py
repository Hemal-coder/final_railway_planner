import asyncio
from database.base import AsyncSessionLocal
from sqlalchemy import select
from models.maintenance_task import MaintenanceTask
from models.block_window import BlockWindow
from models.corridor import Corridor, Section

async def inspect():
    async with AsyncSessionLocal() as db:
        tasks = (await db.execute(select(MaintenanceTask))).scalars().all()
        windows = (await db.execute(select(BlockWindow))).scalars().all()
        corridors = (await db.execute(select(Corridor))).scalars().all()
        sections = (await db.execute(select(Section))).scalars().all()

        print("Tasks count:", len(tasks))
        print("Sample task corridors:", set(t.corridor_id for t in tasks))
        print("Sample task sections:", set(t.section_id for t in tasks))
        print("Windows corridors:", set(w.corridor_id for w in windows))
        print("Windows sections:", set(w.section_id for w in windows))
        print("Windows starts/ends:", [(w.window_start, w.window_end) for w in windows])
        print("Corridors in DB:", [(c.id, c.code, c.name) for c in corridors])
        print("Sections in DB:", [(s.id, s.name, s.corridor_id) for s in sections])

if __name__ == '__main__':
    asyncio.run(inspect())

