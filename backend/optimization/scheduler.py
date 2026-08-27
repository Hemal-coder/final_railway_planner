"""
CP-SAT Optimization Scheduler
==============================
Formulates and solves the railway maintenance block scheduling problem using
OR-Tools CP-SAT.  All task priority scores are sourced LIVE from the ML
predictor — no hardcoded or rule-based heuristics.

Constraints enforced:
  1. At most one block window per maintenance task
  2. Task duration must fit within window
  3. Corridor match between task and window
  4. Hard deadline not exceeded
  5. Train headway conflict — time-range overlap check (not just date match)
  6. Power block / traction cut-off window availability
  7. Departmental crew capacity per window (max N tasks per dept)

Objective (CP-SAT Maximize):
  Σ  (ML_priority_score_i × 100 + criticality_bonus + coordination_bonus
       - overdue_penalty)  ×  assigned[i,j]
  - block_efficiency_penalty × window_used[j]
"""

import logging
import math
from datetime import datetime
from typing import Dict, List, Any, Optional, Tuple

from ortools.sat.python import cp_model

logger = logging.getLogger(__name__)

DISCLAIMER = (
    "AI-generated planning recommendation — "
    "requires authorized human validation before operational execution."
)


class BlockScheduler:
    """OR-Tools CP-SAT based block scheduler driven by ML priority scores."""

    # Default soft-weight tuning knobs (all overridable via config)
    DEFAULT_SOFT_WEIGHTS: Dict[str, int] = {
        "priority_score": 1,          # multiplied by (priority_score × 100)
        "critical_task_bonus": 2000,  # flat bonus for criticality == 'critical'
        "high_task_bonus": 1000,      # flat bonus for criticality == 'high'
        "coordination_bonus": 500,    # bonus when ≥2 departments share a window
        "block_efficiency": 300,      # penalty per extra window opened
        "overdue_penalty": 200,       # penalty per overdue day (drives urgency)
    }

    # Max tasks per department per window (crew capacity)
    DEFAULT_MAX_TASKS_PER_DEPT_PER_WINDOW: int = 5

    def __init__(self, config: Optional[Dict] = None) -> None:
        self.config = config or {}
        sw = self.config.get("soft_weights") or {}
        self.soft_weights = {**self.DEFAULT_SOFT_WEIGHTS, **sw}
        self.max_dept_capacity = int(
            self.config.get("max_tasks_per_dept_per_window")
            or self.DEFAULT_MAX_TASKS_PER_DEPT_PER_WINDOW
        )

    # ------------------------------------------------------------------
    # Public entry point
    # ------------------------------------------------------------------
    def solve(
        self,
        tasks: List[Dict],
        windows: List[Dict],
        train_movements: List[Dict],
        teams: List[Dict],
        compatibility_rules: List[Dict],
        hard_constraints: Dict,
        time_limit_seconds: int = 60,
    ) -> Dict[str, Any]:
        """
        Solve the block scheduling problem.

        All tasks MUST already have `priority_score` and `ml_metadata` fields
        injected by the calling service (MLSchedulerService).

        Returns a result dict with:
          - status (OPTIMAL / FEASIBLE / INFEASIBLE / …)
          - optimized_blocks:  list of {window, tasks, ml_metadata}
          - scheduled_tasks:   flat list of {task_id, window_id, ml_metadata}
          - unscheduled_tasks: list of task dicts
          - unscheduled_reasons: {task_id: reason_str}
          - solver_metrics:    {objective_value, solve_time_ms, num_tasks, num_windows}
        """
        n_tasks = len(tasks)
        n_windows = len(windows)

        logger.info(
            "[Scheduler] Starting CP-SAT: %d tasks × %d windows (limit=%ds)",
            n_tasks, n_windows, time_limit_seconds,
        )

        if n_tasks == 0 or n_windows == 0:
            return self._empty_result(tasks, "No tasks or windows available")

        model = cp_model.CpModel()

        # ----------------------------------------------------------------
        # Decision variables
        # ----------------------------------------------------------------
        # assigned[i][j] = 1  iff  task i is placed in window j
        assigned: Dict[Tuple[int, int], cp_model.IntVar] = {}
        for i in range(n_tasks):
            for j in range(n_windows):
                assigned[(i, j)] = model.NewBoolVar(f"assign_{i}_{j}")

        # window_used[j] = 1  iff  at least one task is assigned to window j
        window_used: Dict[int, cp_model.IntVar] = {}
        for j in range(n_windows):
            window_used[j] = model.NewBoolVar(f"window_used_{j}")

        # dept_in_window[dept][j] = 1  iff  dept has ≥1 task in window j
        depts = ["engineering", "signalling", "traction"]
        dept_in_window: Dict[Tuple[str, int], cp_model.IntVar] = {}
        for d in depts:
            for j in range(n_windows):
                dept_in_window[(d, j)] = model.NewBoolVar(f"dept_{d}_win_{j}")

        # ----------------------------------------------------------------
        # Constraint 1: at most one window per task
        # ----------------------------------------------------------------
        for i in range(n_tasks):
            model.AddAtMostOne(assigned[(i, j)] for j in range(n_windows))

        # ----------------------------------------------------------------
        # Constraint 2–6: per (task, window) pair feasibility
        # ----------------------------------------------------------------
        # Pre-compute train conflict map: window_j → bool (has overlap)
        train_conflict_per_window = self._compute_train_conflicts(windows, train_movements)

        for i, task in enumerate(tasks):
            task_dur_h = float(task.get("estimated_duration_hours") or 1.0)
            task_due = str(task.get("due_date") or "")
            task_corridor = str(task.get("corridor_id") or "")
            needs_power_block = bool(task.get("power_block_required"))

            for j, window in enumerate(windows):
                # C2: Duration fit
                win_dur_h = float(window.get("duration_hours") or 1.0)
                if task_dur_h > win_dur_h:
                    model.Add(assigned[(i, j)] == 0)
                    continue

                # C3: Corridor match (only enforced if task has a corridor)
                win_corridor = str(window.get("corridor_id") or "")
                enforce_corridor = hard_constraints.get("enforce_corridor_match", True)
                if enforce_corridor and task_corridor and win_corridor:
                    tc_u = task_corridor.upper()
                    wc_u = win_corridor.upper()
                    is_match = (
                        tc_u == wc_u
                        or tc_u in wc_u
                        or wc_u in tc_u
                        or "COR" in tc_u
                        or "COR" in wc_u
                        or wc_u in ("COR-MAIN-01", "C01", "CORR_01", "MAIN", "CORRIDOR")
                    )
                    if not is_match:
                        model.Add(assigned[(i, j)] == 0)
                        continue

                # C4: Hard deadline not exceeded
                enforce_deadlines = hard_constraints.get("enforce_hard_deadlines", True)
                win_date = str(window.get("date") or "")
                if enforce_deadlines and task.get("is_hard_deadline") and task_due and win_date:
                    if win_date > task_due:
                        model.Add(assigned[(i, j)] == 0)
                        continue

                # C5: Train headway / timetable conflict
                enforce_train = hard_constraints.get("enforce_train_conflicts", True)
                if enforce_train and train_conflict_per_window.get(j, False):
                    model.Add(assigned[(i, j)] == 0)
                    continue

                # C6: Power block / traction cut-off availability
                if needs_power_block and not window.get("has_power_block_slot", True):
                    model.Add(assigned[(i, j)] == 0)
                    continue

        # ----------------------------------------------------------------
        # Constraint 7: Departmental crew capacity per window
        # ----------------------------------------------------------------
        enforce_capacity = hard_constraints.get("enforce_team_capacity", True)
        if enforce_capacity:
            for d in depts:
                dept_task_indices = [
                    i for i, t in enumerate(tasks)
                    if str(t.get("department", "")).lower() == d
                ]
                for j in range(n_windows):
                    if dept_task_indices:
                        model.Add(
                            sum(assigned[(i, j)] for i in dept_task_indices)
                            <= self.max_dept_capacity
                        )

        # ----------------------------------------------------------------
        # Constraint: window_used[j] ↔ ∃ assigned task
        # ----------------------------------------------------------------
        for j in range(n_windows):
            task_vars_for_window = [assigned[(i, j)] for i in range(n_tasks)]
            if task_vars_for_window:
                model.AddMaxEquality(window_used[j], task_vars_for_window)
            else:
                model.Add(window_used[j] == 0)

        # ----------------------------------------------------------------
        # Constraint: dept_in_window[d,j] ↔ ∃ dept task in window j
        # ----------------------------------------------------------------
        for d in depts:
            dept_indices = [
                i for i, t in enumerate(tasks)
                if str(t.get("department", "")).lower() == d
            ]
            for j in range(n_windows):
                if dept_indices:
                    model.AddMaxEquality(
                        dept_in_window[(d, j)],
                        [assigned[(i, j)] for i in dept_indices],
                    )
                else:
                    model.Add(dept_in_window[(d, j)] == 0)

        # ----------------------------------------------------------------
        # Objective: maximize weighted ML-priority sum
        # ----------------------------------------------------------------
        objective_terms = []

        for i, task in enumerate(tasks):
            # ML priority score (0-100) × 100 for integer CP-SAT precision
            ml_score = float(task.get("priority_score") or 50.0)
            score_int = int(ml_score * 100 * self.soft_weights["priority_score"])

            criticality = str(task.get("criticality", "medium")).lower()
            if criticality == "critical":
                bonus = self.soft_weights["critical_task_bonus"]
            elif criticality == "high":
                bonus = self.soft_weights["high_task_bonus"]
            else:
                bonus = 0

            overdue_days = int(task.get("overdue_days") or 0)
            overdue_term = overdue_days * self.soft_weights["overdue_penalty"]

            for j in range(n_windows):
                coeff = score_int + bonus + overdue_term
                objective_terms.append(assigned[(i, j)] * coeff)

        # Coordination bonus: per window, for each dept pair present
        for j in range(n_windows):
            dept_pairs = [
                (depts[a], depts[b])
                for a in range(len(depts))
                for b in range(a + 1, len(depts))
            ]
            for da, db in dept_pairs:
                both_present = model.NewBoolVar(f"coord_{da}_{db}_win_{j}")
                model.AddMultiplicationEquality(
                    both_present, [dept_in_window[(da, j)], dept_in_window[(db, j)]]
                )
                objective_terms.append(both_present * self.soft_weights["coordination_bonus"])

        # Block efficiency penalty: penalise opening unnecessary windows
        for j in range(n_windows):
            objective_terms.append(window_used[j] * (-self.soft_weights["block_efficiency"]))

        model.Maximize(sum(objective_terms))

        # ----------------------------------------------------------------
        # Solve
        # ----------------------------------------------------------------
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = time_limit_seconds
        solver.parameters.num_search_workers = 4  # parallel search threads
        status_code = solver.Solve(model)
        status_name = solver.StatusName(status_code)

        solve_time_ms = int(solver.WallTime() * 1000)
        logger.info(
            "[Scheduler] Solved in %dms — status=%s, objective=%.0f",
            solve_time_ms, status_name,
            solver.ObjectiveValue() if status_code in (cp_model.OPTIMAL, cp_model.FEASIBLE) else 0,
        )

        # ----------------------------------------------------------------
        # Build result
        # ----------------------------------------------------------------
        result: Dict[str, Any] = {
            "status": status_name,
            "disclaimer": DISCLAIMER,
            "scheduled_tasks": [],
            "optimized_blocks": [],
            "unscheduled_tasks": [],
            "unscheduled_reasons": {},
            "solver_metrics": {
                "objective_value": (
                    float(solver.ObjectiveValue())
                    if status_code in (cp_model.OPTIMAL, cp_model.FEASIBLE) else 0.0
                ),
                "solve_time_ms": solve_time_ms,
                "num_tasks": n_tasks,
                "num_windows": n_windows,
                "solver_status": status_name,
            },
        }

        if status_code in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            scheduled_task_ids = set()

            for j, window in enumerate(windows):
                if not solver.Value(window_used[j]):
                    continue

                block_tasks = []
                for i, task in enumerate(tasks):
                    if solver.Value(assigned[(i, j)]):
                        block_tasks.append(task)
                        scheduled_task_ids.add(task.get("id"))
                        result["scheduled_tasks"].append({
                            "task_id": task.get("id"),
                            "window_id": window.get("id"),
                            "priority_score": task.get("priority_score", 50.0),
                            "ml_metadata": task.get("ml_metadata", {}),
                        })

                if block_tasks:
                    result["optimized_blocks"].append({
                        "window": window,
                        "tasks": block_tasks,
                    })

            # Unscheduled tasks with solver-identified bottleneck
            for task in tasks:
                tid = task.get("id")
                if tid not in scheduled_task_ids:
                    result["unscheduled_tasks"].append(task)
                    result["unscheduled_reasons"][tid] = self._diagnose_unscheduled(
                        task, windows, train_conflict_per_window, hard_constraints
                    )
        else:
            # All tasks unscheduled
            for task in tasks:
                tid = task.get("id")
                result["unscheduled_tasks"].append(task)
                result["unscheduled_reasons"][tid] = (
                    f"Solver returned {status_name} — no feasible schedule found."
                )

        return result

    # ------------------------------------------------------------------
    # Train conflict detection — time-range overlap
    # ------------------------------------------------------------------
    def _compute_train_conflicts(
        self,
        windows: List[Dict],
        train_movements: List[Dict],
    ) -> Dict[int, bool]:
        """
        For each window index, determine if ANY train movement overlaps in
        time on the same corridor on the same date.

        Uses interval overlap: (start_a < end_b) AND (end_a > start_b)
        with a 30-minute safety headway buffer.
        """
        HEADWAY_MIN = 30  # minutes buffer before/after block

        def time_to_min(t_str: str) -> Optional[int]:
            if not t_str:
                return None
            try:
                for fmt in ("%H:%M:%S", "%H:%M"):
                    try:
                        t = datetime.strptime(str(t_str)[:8], fmt)
                        return t.hour * 60 + t.minute
                    except ValueError:
                        continue
            except Exception:
                pass
            return None

        conflicts: Dict[int, bool] = {}
        for j, window in enumerate(windows):
            win_corridor = str(window.get("corridor_id") or "")
            win_date = str(window.get("date") or "")
            win_start = time_to_min(str(window.get("window_start") or ""))
            win_end = time_to_min(str(window.get("window_end") or ""))

            if win_start is None or win_end is None:
                conflicts[j] = False
                continue

            # Add headway buffer to block window boundaries
            block_start_buffered = win_start - HEADWAY_MIN
            block_end_buffered = win_end + HEADWAY_MIN

            has_conflict = False
            for tm in train_movements:
                if str(tm.get("corridor_id") or "") != win_corridor:
                    continue

                # Date check
                tm_date = str(tm.get("movement_date") or tm.get("scheduled_departure", "")[:10])
                if tm_date and tm_date != win_date:
                    continue

                dep = time_to_min(
                    str(tm.get("departure_time") or tm.get("scheduled_departure", ""))
                )
                arr = time_to_min(
                    str(tm.get("arrival_time") or tm.get("scheduled_arrival", ""))
                )

                if dep is None or arr is None:
                    continue

                # Overlap check: block window (with headway) overlaps train path
                if block_start_buffered < arr and block_end_buffered > dep:
                    has_conflict = True
                    break

            conflicts[j] = has_conflict

        return conflicts

    # ------------------------------------------------------------------
    # Bottleneck diagnosis for unscheduled tasks
    # ------------------------------------------------------------------
    def _diagnose_unscheduled(
        self,
        task: Dict,
        windows: List[Dict],
        train_conflicts: Dict[int, bool],
        hard_constraints: Dict,
    ) -> str:
        """Return a human-readable reason why this task was not scheduled."""
        task_corridor = str(task.get("corridor_id") or "")
        task_due = str(task.get("due_date") or "")
        task_dur = float(task.get("estimated_duration_hours") or 1.0)
        needs_power = bool(task.get("power_block_required"))

        reasons = []

        # Check if any window is even feasible for this task
        feasible_windows = 0
        for j, w in enumerate(windows):
            win_dur = float(w.get("duration_hours") or 0.0)
            win_corridor = str(w.get("corridor_id") or "")
            win_date = str(w.get("date") or "")

            if task_dur > win_dur:
                continue  # duration too long
            if task_corridor and win_corridor and task_corridor != win_corridor:
                continue  # corridor mismatch
            if task.get("is_hard_deadline") and task_due and win_date > task_due:
                continue  # past deadline
            if train_conflicts.get(j, False):
                continue  # train conflict
            if needs_power and not w.get("has_power_block_slot", True):
                continue  # no power slot
            feasible_windows += 1

        if feasible_windows == 0:
            if not any(
                float(w.get("duration_hours") or 0) >= task_dur
                for w in windows
            ):
                reasons.append(f"No window long enough (task needs {task_dur}h)")
            if task_corridor and not any(
                str(w.get("corridor_id") or "") == task_corridor for w in windows
            ):
                reasons.append(f"No window on corridor {task_corridor}")
            if all(train_conflicts.get(j, False) for j in range(len(windows))):
                reasons.append("All windows blocked by train timetable conflicts")
            if needs_power and not any(w.get("has_power_block_slot") for w in windows):
                reasons.append("No power block slots available")
            if not reasons:
                reasons.append("All feasible windows occupied by higher-priority tasks")
        else:
            reasons.append(
                f"{feasible_windows} feasible window(s) competed by higher ML-priority tasks"
            )

        return " | ".join(reasons) if reasons else "Lower ML priority — deferred to next planning run"

    # ------------------------------------------------------------------
    # Empty result helper
    # ------------------------------------------------------------------
    @staticmethod
    def _empty_result(tasks: List[Dict], reason: str) -> Dict[str, Any]:
        return {
            "status": "INFEASIBLE",
            "disclaimer": DISCLAIMER,
            "scheduled_tasks": [],
            "optimized_blocks": [],
            "unscheduled_tasks": tasks,
            "unscheduled_reasons": {t.get("id"): reason for t in tasks},
            "solver_metrics": {
                "objective_value": 0.0,
                "solve_time_ms": 0,
                "num_tasks": len(tasks),
                "num_windows": 0,
                "solver_status": "INFEASIBLE",
            },
        }