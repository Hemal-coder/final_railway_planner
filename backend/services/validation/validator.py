"""
DataValidator — Permissive quality-check only.
Warnings are emitted but NEVER cause rows to be rejected.
"""

VALID_SEVERITIES = ["critical", "high", "medium", "low"]
VALID_SAFETY = ["high", "medium", "low", "none"]
VALID_DIRECTIONS = ["up", "down"]


class DataValidator:
    """
    Validates records for data quality. All methods return (True, warnings)
    so that no row is ever classified as invalid — warnings are advisory only.
    """

    def validate_maintenance_task(self, data: dict) -> tuple[bool, list[str]]:
        warnings = []
        if not data.get("description") and not data.get("task_type"):
            warnings.append("description/task_type missing — will be defaulted")
        sev = str(data.get("severity", "medium")).lower()
        if sev and sev not in VALID_SEVERITIES:
            warnings.append(f"severity '{sev}' not recognised — defaulted to 'medium'")
        dur = data.get("estimated_duration_hours", 0)
        try:
            if float(dur) <= 0:
                warnings.append("estimated_duration_hours is 0 or missing — defaulted to 1h")
        except (ValueError, TypeError):
            warnings.append(f"estimated_duration_hours '{dur}' is not numeric — defaulted to 1h")
        # Always valid — warnings are advisory
        return True, warnings

    def validate_train_movement(self, data: dict) -> tuple[bool, list[str]]:
        warnings = []
        if not data.get("departure_time") and not data.get("scheduled_departure"):
            warnings.append("departure_time missing — defaulted to 00:00")
        direction = str(data.get("direction", "up")).lower()
        if direction not in VALID_DIRECTIONS:
            warnings.append(f"direction '{direction}' not recognised — defaulted to 'up'")
        return True, warnings

    def validate_block_window(self, data: dict) -> tuple[bool, list[str]]:
        warnings = []
        dur = data.get("duration_hours", 0)
        try:
            if float(dur) <= 0:
                warnings.append("duration_hours is 0 — will be computed from start/end times")
        except (ValueError, TypeError):
            warnings.append(f"duration_hours '{dur}' is not numeric — defaulted to 1h")
        return True, warnings

    def validate_dataframe(self, df, field_mapping: dict, target_schema: str) -> tuple:
        """
        Iterate all rows; collect advisory warnings; all rows are valid.
        Returns (valid_rows, invalid_rows=[], warnings).
        """
        valid_rows = []
        warnings = []

        for idx, row in df.iterrows():
            # Apply field mapping
            record = {field_mapping.get(col, col): val for col, val in row.items()}

            if target_schema == "maintenance_task":
                ok, row_warns = self.validate_maintenance_task(record)
            elif target_schema == "train_movement":
                ok, row_warns = self.validate_train_movement(record)
            elif target_schema == "block_window":
                ok, row_warns = self.validate_block_window(record)
            else:
                ok, row_warns = True, []

            valid_rows.append(record)  # always append
            for w in row_warns:
                warnings.append(f"Row {idx + 1}: {w}")

        # Cap warnings to keep response manageable
        return valid_rows, [], warnings[:50]
