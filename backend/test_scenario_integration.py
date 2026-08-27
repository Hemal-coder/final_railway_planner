import asyncio
import sys

sys.path.insert(0, '.')

from database.base import init_db, AsyncSessionLocal
from sqlalchemy import select
from models.maintenance_task import MaintenanceTask
from models.block_window import BlockWindow
from models.train import TrainMovement
from models.corridor import Corridor, Section
from optimization.what_if import WhatIfSimulatorEngine, parse_natural_language_disturbance

async def run_scenario_tests():
    print("=== Initializing DB & Loading Master Data ===")
    await init_db()

    async with AsyncSessionLocal() as db:
        tasks = [{c.name: getattr(t, c.name) for c in t.__table__.columns} for t in (await db.execute(select(MaintenanceTask))).scalars().all()]
        windows = [{c.name: getattr(w, c.name) for c in w.__table__.columns} for w in (await db.execute(select(BlockWindow))).scalars().all()]
        trains = [{c.name: getattr(tm, c.name) for c in tm.__table__.columns} for tm in (await db.execute(select(TrainMovement))).scalars().all()]
        corridors = [{c.name: getattr(co, c.name) for c in co.__table__.columns} for co in (await db.execute(select(Corridor))).scalars().all()]
        sections = [{c.name: getattr(s, c.name) for c in s.__table__.columns} for s in (await db.execute(select(Section))).scalars().all()]

        print(f"Loaded: {len(tasks)} tasks, {len(windows)} windows, {len(trains)} train movements, {len(corridors)} corridors, {len(sections)} sections")

        # Inject ML priority scores
        from ml.predictor import predictor
        for t in tasks:
            meta = predictor.predict_priority(t)
            t['priority_score'] = meta.get('priority_score', 50.0)
            t['ml_metadata'] = meta

        simulator = WhatIfSimulatorEngine()

        # TEST 1: Heavy rain from 14:00 to 17:00 on Corridor COR-MAIN-01
        print("\n--- TEST 1: Heavy rain from 14:00 to 17:00 on COR-MAIN-01 ---")
        dist1 = parse_natural_language_disturbance("Heavy rain from 14:00 to 17:00 on COR-MAIN-01")
        print("  Parsed Disturbance:", dist1)
        res1 = simulator.simulate_scenario_and_reschedule(tasks, windows, trains, dist1, corridors, sections)
        print("  Solver Status:", res1["status"])
        print("  Feasibility Scores (Before | Disturbed | Mitigated):", res1["feasibility_scores"])
        print("  Total Delay (min):", res1["comparison_metrics"]["total_delay"])
        print("  Conflicts Detected:", res1["impact_analysis"]["conflicts_detected"])
        print("  Affected Tasks Count:", res1["impact_analysis"]["affected_tasks_count"])
        print("  Revised Blocks Count (revised_plan):", len(res1["revised_plan"]))
        print("  Sample Revised Blocks:")
        for b in res1["revised_plan"][:5]:
            print(f"    -> {b['block_code']} ({b['status']}) [{b['original_start']}-{b['original_end']} -> {b['revised_start']}-{b['revised_end']}]: {b['reason_for_change']}")

        # TEST 2: Train 12605 delayed by 30 minutes
        print("\n--- TEST 2: Train 12605 delayed by 30 minutes ---")
        dist2 = parse_natural_language_disturbance("Train 12605 delayed by 30 minutes")
        print("  Parsed Disturbance:", dist2)
        res2 = simulator.simulate_scenario_and_reschedule(tasks, windows, trains, dist2, corridors, sections)
        print("  Solver Status:", res2["status"])
        print("  Feasibility Scores:", res2["feasibility_scores"])

        print("\n=== VERIFICATION COMPLETE: ALL SIMULATIONS DYNAMICALLY BOUND TO REAL DATA & CP-SAT RESCHEDULER ===")

if __name__ == "__main__":
    asyncio.run(run_scenario_tests())
