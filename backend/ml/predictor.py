"""
ML Predictor Service
====================
Loads trained joblib models once at startup and provides live inference for:
  - predict_priority(task_dict)  → priority score, risk level, confidence
  - predict_bundling(task_list)  → compatible cross-department task groups

Feature vector (11 features, exact order expected by priority_model pipeline):
  traffic_block_required, department, severity, safety_critical,
  failure_consequence, estimated_duration_min, criticality_score,
  condition_score, power_block_required, overdue_days, disconnection_required
"""
import sklearn.compose._column_transformer

# Backward-compatibility alias for older scikit-learn models
if not hasattr(sklearn.compose._column_transformer, '_RemainderColsList'):
    class _RemainderColsList(list):
        pass
    sklearn.compose._column_transformer._RemainderColsList = _RemainderColsList
import os
import logging
import joblib
import pandas as pd
import numpy as np
from typing import Dict, Any, List, Optional

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Encoding maps — must match the LabelEncoder used during model training
# ---------------------------------------------------------------------------
DEPARTMENT_ENCODE: Dict[str, int] = {
    "engineering": 0,
    "engg": 0,
    "signalling": 1,
    "s&t": 1,
    "st": 1,
    "traction": 2,
    "trd": 2,
}

SEVERITY_ENCODE: Dict[str, int] = {
    "low": 0,
    "medium": 1,
    "high": 2,
    "critical": 3,
}

# Class label → priority score (0-100 scale) and risk level
# If the model is a regressor the raw float is used directly.
CLASS_TO_SCORE: Dict[int, float] = {0: 25.0, 1: 60.0, 2: 90.0}
CLASS_TO_RISK: Dict[int, str] = {0: "low", 1: "medium", 2: "high"}

# Bundling compatibility — departments that can share a block
COMPATIBLE_DEPT_GROUPS: List[List[str]] = [
    ["engineering", "signalling"],
    ["engineering", "traction"],
    ["signalling", "traction"],
    ["engineering", "signalling", "traction"],
]


class MLPredictorService:
    """Singleton ML inference service for the Railway Block Planner backend."""

    def __init__(self) -> None:
        current_dir = os.path.dirname(os.path.abspath(__file__))
        self._priority_path = os.path.join(current_dir, "priority_model.joblib")
        self._bundling_path = os.path.join(current_dir, "bundling_model.joblib")

        self.priority_model = None
        self.bundling_model = None
        self._priority_is_regressor: bool = False
        self._model_version: str = "v1"

        self.load_models()

    # ------------------------------------------------------------------
    # Model loading
    # ------------------------------------------------------------------
    def load_models(self) -> None:
        """Load both models into memory exactly once at startup."""
        try:
            if os.path.exists(self._priority_path):
                self.priority_model = joblib.load(self._priority_path)
                # Detect regressor vs classifier
                self._priority_is_regressor = not hasattr(
                    self.priority_model, "predict_proba"
                )
                logger.info(
                    "[ML] Priority model loaded (type=%s).",
                    "regressor" if self._priority_is_regressor else "classifier",
                )
            else:
                logger.warning("[ML] priority_model.joblib not found at %s", self._priority_path)

            if os.path.exists(self._bundling_path):
                self.bundling_model = joblib.load(self._bundling_path)
                logger.info("[ML] Bundling model loaded.")
            else:
                logger.warning("[ML] bundling_model.joblib not found at %s", self._bundling_path)

        except Exception as exc:
            logger.error("[ML] Model load failed: %s", exc)

    # ------------------------------------------------------------------
    # Feature engineering
    # ------------------------------------------------------------------
    def _build_feature_vector(self, task: Dict[str, Any]) -> pd.DataFrame:
        """
        Transform a raw task dict into the feature DataFrame expected by the
        priority model pipeline (sklearn Pipeline with ColumnTransformer).

        ColumnTransformer expects:
          cat (OneHotEncoder): department, severity, failure_consequence  → raw strings
          num (scaler):        remaining 8 columns                        → float64

        Column order is determined by model.feature_names_in_ if available.
        """
        dept_raw = str(task.get("department", "engineering")).lower().strip()
        # Normalise dept aliases to the training vocabulary
        dept_vocab = {
            "engg": "engineering", "eng": "engineering",
            "s&t": "signalling", "st": "signalling", "sig": "signalling",
            "trd": "traction", "trc": "traction",
        }
        dept = dept_vocab.get(dept_raw, dept_raw)

        sev_raw = str(task.get("severity", "medium")).lower().strip()
        severity = sev_raw if sev_raw in ("low", "medium", "high", "critical") else "medium"

        # failure_consequence: int 1–4 kept as object (categorical in the model)
        crit_to_consequence = {"low": 1, "medium": 2, "high": 3, "critical": 4}
        crit_raw = str(task.get("criticality", "medium")).lower()
        failure_consequence = int(
            task.get("failure_consequence")
            or crit_to_consequence.get(crit_raw, 2)
        )

        # safety_critical flag
        safety_critical = float(bool(
            task.get("safety_critical", 0)
            or task.get("safety_impact") in ("high", "critical")
        ))

        # Duration in minutes
        dur_hours = float(
            task.get("estimated_duration_hours")
            or (float(task.get("estimated_duration_min", 60) or 60) / 60)
        )
        dur_min = float(dur_hours * 60)

        # criticality_score 1–10
        crit_map = {"low": 2, "medium": 5, "high": 8, "critical": 10}
        criticality_score = float(task.get("criticality_score") or crit_map.get(crit_raw, 5))

        # condition_score 1–10 (best→worst inverted)
        condition_score = float(task.get("condition_score") or 5)

        overdue_days = float(task.get("overdue_days") or 0)

        power_block = float(bool(task.get("power_block_required", 0)))
        disconnection = float(bool(task.get("disconnection_required", 0)))
        traffic_block = float(bool(
            task.get("traffic_block_required", 0) or task.get("requires_block", 0)
        ))

        # Build row matching EXACTLY the ColumnTransformer's expected columns
        # Cat columns: raw strings; num columns: float64
        row = {
            "department": dept,                        # object (OHE)
            "severity": severity,                      # object (OHE)
            "overdue_days": overdue_days,               # float64
            "estimated_duration_min": dur_min,          # float64
            "traffic_block_required": traffic_block,    # float64
            "power_block_required": power_block,        # float64
            "disconnection_required": disconnection,    # float64
            "safety_critical": safety_critical,         # float64
            "criticality_score": criticality_score,     # float64
            "condition_score": condition_score,         # float64
            "failure_consequence": failure_consequence, # object (OHE)
        }

        df = pd.DataFrame([row])

        # Ensure categorical columns have object dtype (not pandas StringDtype)
        for col in ("department", "severity"):
            df[col] = df[col].astype(object)
        df["failure_consequence"] = df["failure_consequence"].astype(object)

        # Ensure numeric columns are float64
        num_cols = [c for c in df.columns if c not in ("department", "severity", "failure_consequence")]
        df[num_cols] = df[num_cols].astype(np.float64)

        # Reorder columns to match model.feature_names_in_ if available
        if self.priority_model is not None and hasattr(self.priority_model, "feature_names_in_"):
            expected_cols = list(self.priority_model.feature_names_in_)
            # Add any missing columns with defaults
            for col in expected_cols:
                if col not in df.columns:
                    df[col] = 0.0
            df = df[expected_cols]

        return df

    # ------------------------------------------------------------------
    # Priority prediction
    # ------------------------------------------------------------------
    def predict_priority(self, task: Dict[str, Any]) -> Dict[str, Any]:
        """
        Return ML-computed priority metadata for a single maintenance task.

        Returns:
            {
              "priority_score": float (0–100),
              "risk_level": "low" | "medium" | "high",
              "confidence": float (0–1),
              "model_version": str,
            }
        """
        if self.priority_model is None:
            return self._fallback_priority(task)

        try:
            df = self._build_feature_vector(task)

            raw_pred = self.priority_model.predict(df)[0]

            if self._priority_is_regressor:
                # Regression: output is directly the score (assumed 0-100 range)
                priority_score = float(np.clip(raw_pred, 0.0, 100.0))
                confidence = 1.0  # regressors don't provide probability
                if priority_score >= 70:
                    risk_level = "high"
                elif priority_score >= 40:
                    risk_level = "medium"
                else:
                    risk_level = "low"
            else:
                # Classifier: raw_pred is a class label (0, 1, 2)
                label = int(raw_pred)
                priority_score = CLASS_TO_SCORE.get(label, 50.0)
                risk_level = CLASS_TO_RISK.get(label, "medium")

                proba = self.priority_model.predict_proba(df)[0]
                confidence = float(np.max(proba))

                # If model has decision_function but no predict_proba, use that
                if hasattr(self.priority_model, "decision_function") and confidence == 1.0:
                    try:
                        df_vals = self.priority_model.decision_function(df)[0]
                        exp = np.exp(df_vals - np.max(df_vals))
                        confidence = float(np.max(exp / exp.sum()))
                    except Exception:
                        pass

            return {
                "priority_score": round(priority_score, 2),
                "risk_level": risk_level,
                "confidence": round(confidence, 4),
                "model_version": self._model_version,
            }

        except Exception as exc:
            logger.error("[ML] predict_priority error for task %s: %s", task.get("id"), exc)
            return self._fallback_priority(task)

    def _fallback_priority(self, task: Dict[str, Any]) -> Dict[str, Any]:
        """
        Rule-based fallback used only when the ML model is unavailable.
        Scores are clearly labelled as heuristic estimates.
        """
        crit_map = {"critical": 90.0, "high": 70.0, "medium": 45.0, "low": 20.0}
        crit = str(task.get("criticality", "medium")).lower()
        base_score = crit_map.get(crit, 45.0)

        overdue = int(task.get("overdue_days") or 0)
        score = min(100.0, base_score + overdue * 0.5)

        if score >= 70:
            risk = "high"
        elif score >= 40:
            risk = "medium"
        else:
            risk = "low"

        return {
            "priority_score": round(score, 2),
            "risk_level": risk,
            "confidence": 0.0,
            "model_version": "fallback-heuristic",
        }

    # ------------------------------------------------------------------
    # Bundling prediction
    # ------------------------------------------------------------------
    def predict_bundling(self, task_list: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Use bundling_model to evaluate which tasks can be grouped into a single
        block, returning a list of compatible department groups with task IDs.

        If the bundling model is unavailable, falls back to rule-based department
        compatibility grouping.

        Returns:
            List of group dicts:
            {
              "group_id": str,
              "departments": List[str],
              "task_ids": List[str],
              "compatibility_score": float,
              "model_version": str,
            }
        """
        if not task_list:
            return []

        if self.bundling_model is None:
            return self._fallback_bundling(task_list)

        try:
            groups: List[Dict[str, Any]] = []

            # Build pairwise feature matrix for bundling model
            # The bundling model evaluates pairs of tasks
            for i, task_a in enumerate(task_list):
                for j, task_b in enumerate(task_list):
                    if j <= i:
                        continue

                    feat_a = self._build_feature_vector(task_a)
                    feat_b = self._build_feature_vector(task_b)

                    # Combine features: element-wise difference + concatenation
                    combined = pd.concat([feat_a, feat_b], axis=1)
                    combined.columns = [f"a_{c}" for c in feat_a.columns] + [f"b_{c}" for c in feat_b.columns]

                    try:
                        pred = self.bundling_model.predict(combined)[0]
                        compatible = bool(pred)
                        if hasattr(self.bundling_model, "predict_proba"):
                            proba = self.bundling_model.predict_proba(combined)[0]
                            compat_score = float(max(proba))
                        else:
                            compat_score = 1.0 if compatible else 0.0
                    except Exception:
                        # Column mismatch — fall back to department rule
                        compatible = (task_a.get("department") != task_b.get("department"))
                        compat_score = 0.7 if compatible else 0.0

                    if compatible and compat_score > 0.5:
                        depts = list({
                            str(task_a.get("department", "engineering")),
                            str(task_b.get("department", "engineering")),
                        })
                        groups.append({
                            "group_id": f"GRP-{i}-{j}",
                            "departments": depts,
                            "task_ids": [task_a.get("id", str(i)), task_b.get("id", str(j))],
                            "compatibility_score": round(compat_score, 4),
                            "model_version": self._model_version,
                        })

            return groups

        except Exception as exc:
            logger.error("[ML] predict_bundling error: %s", exc)
            return self._fallback_bundling(task_list)

    def _fallback_bundling(self, task_list: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Rule-based department compatibility grouping fallback."""
        dept_groups: Dict[str, List[str]] = {}
        for task in task_list:
            dept = str(task.get("department", "engineering"))
            dept_groups.setdefault(dept, []).append(task.get("id", ""))

        groups = []
        for i, allowed_depts in enumerate(COMPATIBLE_DEPT_GROUPS):
            matching_tasks = [
                tid
                for dept in allowed_depts
                if dept in dept_groups
                for tid in dept_groups[dept]
            ]
            if len(matching_tasks) >= 2:
                groups.append({
                    "group_id": f"GRP-RULE-{i}",
                    "departments": allowed_depts,
                    "task_ids": matching_tasks,
                    "compatibility_score": 0.0,
                    "model_version": "fallback-heuristic",
                })
        return groups

    def get_model_info(self) -> Dict[str, Any]:
        """Return metadata about loaded models for health checks."""
        return {
            "priority_model_loaded": self.priority_model is not None,
            "bundling_model_loaded": self.bundling_model is not None,
            "priority_model_type": (
                "regressor" if self._priority_is_regressor else "classifier"
                if self.priority_model else "none"
            ),
            "model_version": self._model_version,
        }


# ---------------------------------------------------------------------------
# Singleton — imported by planning route and scheduler
# ---------------------------------------------------------------------------
predictor = MLPredictorService()