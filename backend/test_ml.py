import sys
sys.path.insert(0, '.')
from ml.predictor import predictor

info = predictor.get_model_info()
print("=== Model Info ===")
print("  Priority loaded:", info["priority_model_loaded"])
print("  Bundling loaded:", info["bundling_model_loaded"])
print("  Type:", info["priority_model_type"])

tasks = [
    {"id": "T001", "department": "engineering", "severity": "critical", "criticality": "critical",
     "safety_critical": 1, "failure_consequence": 4, "estimated_duration_hours": 3.0,
     "criticality_score": 10, "condition_score": 1, "power_block_required": 1,
     "overdue_days": 15, "disconnection_required": 1, "traffic_block_required": 1},
    {"id": "T002", "department": "signalling", "severity": "high", "criticality": "high",
     "safety_critical": 0, "failure_consequence": 3, "estimated_duration_hours": 1.5,
     "criticality_score": 7, "condition_score": 4, "power_block_required": 0,
     "overdue_days": 5, "disconnection_required": 0, "traffic_block_required": 1},
    {"id": "T003", "department": "traction", "severity": "medium", "criticality": "medium",
     "safety_critical": 0, "failure_consequence": 2, "estimated_duration_hours": 1.0,
     "criticality_score": 5, "condition_score": 6, "power_block_required": 1,
     "overdue_days": 0, "disconnection_required": 1, "traffic_block_required": 0},
]

print("\n=== Priority Predictions ===")
all_ok = True
for t in tasks:
    r = predictor.predict_priority(t)
    model_ver = r["model_version"]
    if model_ver == "fallback-heuristic":
        print("  WARN: fallback used for", t["id"])
        all_ok = False
    print("  ", t["id"], t["department"], t["severity"], "->",
          "score="+str(r["priority_score"]),
          "risk="+r["risk_level"],
          "conf="+str(r["confidence"]),
          "ver="+model_ver)

print("\n=== Bundling Predictions ===")
groups = predictor.predict_bundling(tasks)
print("  Found", len(groups), "groups")
for g in groups:
    print("  ", g["group_id"], "depts:", g["departments"], "score:", g["compatibility_score"])

print("\n=== MLSchedulerService Test ===")
from services.planning import MLSchedulerService
svc = MLSchedulerService()
windows = [
    {"id": "W001", "corridor_id": "COR-01", "date": "2026-09-01",
     "window_start": "01:00:00", "window_end": "05:00:00", "duration_hours": 4.0,
     "is_available": True},
    {"id": "W002", "corridor_id": "COR-01", "date": "2026-09-02",
     "window_start": "02:00:00", "window_end": "06:00:00", "duration_hours": 4.0,
     "is_available": True},
]
for t in tasks:
    t["corridor_id"] = "COR-01"
result = svc.run(
    tasks=tasks,
    windows=windows,
    train_movements=[],
    hard_constraints={"enforce_train_conflicts": False, "enforce_corridor_match": False},
    time_limit_seconds=10,
)
print("  Solver status:", result["status"])
print("  Scheduled tasks:", len(result["scheduled_tasks"]))
print("  Optimized blocks:", len(result["optimized_blocks"]))
print("  Objective value:", result["solver_metrics"]["objective_value"])
for st in result["scheduled_tasks"]:
    print("   -> task", st["task_id"], "score:", st["priority_score"], "ml:", st["ml_metadata"])

if all_ok:
    print("\nSUCCESS - All ML predictions using real model (not fallback)!")
else:
    print("\nWARN - Some predictions fell back to heuristic")

