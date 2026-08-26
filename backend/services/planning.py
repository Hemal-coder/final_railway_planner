"""
ML Scheduling Service
=====================
Bridge between the FastAPI planning route and the CP-SAT BlockScheduler.
Enriches every maintenance task with a live ML prediction before scheduling.
"""

import logging
from typing import List, Dict, Any

from ml.predictor import predictor
from optimization.scheduler import BlockScheduler

logger = logging.getLogger(__name__)


class MLSchedulerService:
    """
    Orchestrates ML inference → CP-SAT optimization for block planning.

    Usage:
        service = MLSchedulerService(config=optimizer_config)
        result  = service.run(tasks, windows, train_movements, hard_constraints)
    """

    def __init__(self, config: Dict[str, Any] | None = None) -> None:
        self._scheduler = BlockScheduler(config=config)

    def run(
        self,
        tasks: List[Dict[str, Any]],
        windows: List[Dict[str, Any]],
        train_movements: List[Dict[str, Any]],
        hard_constraints: Dict[str, Any],
        time_limit_seconds: int = 60,
    ) -> Dict[str, Any]:
        """
        1. For every task: call predictor.predict_priority() → inject ML metadata.
        2. Pass ML-enriched tasks to BlockScheduler.solve().
        3. Return enriched result including ml_metadata on every task.
        """
        logger.info(
            "[MLScheduler] Enriching %d tasks with ML predictions...", len(tasks)
        )

        enriched_tasks = []
        for task in tasks:
            ml_meta = predictor.predict_priority(task)
            enriched = dict(task)
            enriched["priority_score"] = ml_meta["priority_score"]
            enriched["ml_metadata"] = ml_meta
            enriched_tasks.append(enriched)
            logger.debug(
                "[MLScheduler] Task %s → score=%.1f risk=%s conf=%.2f",
                task.get("id"), ml_meta["priority_score"],
                ml_meta["risk_level"], ml_meta["confidence"],
            )

        # Run bundling prediction for cross-dept grouping insight
        bundling_groups = predictor.predict_bundling(enriched_tasks)
        logger.info(
            "[MLScheduler] Bundling model identified %d compatible groups.",
            len(bundling_groups),
        )

        result = self._scheduler.solve(
            tasks=enriched_tasks,
            windows=windows,
            train_movements=train_movements,
            teams=[],
            compatibility_rules=[],
            hard_constraints=hard_constraints,
            time_limit_seconds=time_limit_seconds,
        )

        result["ml_bundling_groups"] = bundling_groups
        result["model_info"] = predictor.get_model_info()

        return result