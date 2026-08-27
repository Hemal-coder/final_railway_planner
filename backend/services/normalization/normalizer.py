import datetime
import pandas as pd

class DataNormalizer:
    def normalize_maintenance_task(self, raw: dict, source_system: str) -> dict:
        norm = raw.copy()
        norm['source_system'] = source_system
        if 'due_date' in norm:
            norm['due_date'] = self._parse_date(norm['due_date'])
        norm['estimated_duration_hours'] = self._safe_float(norm.get('estimated_duration_hours'))
        norm['severity'] = self._clamp_enum(str(norm.get('severity', '')).lower(), ['critical', 'high', 'medium', 'low'], 'medium')
        if not norm.get('task_code'):
            import uuid
            norm['task_code'] = f"{source_system}-{str(uuid.uuid4())[:8]}"
        return norm

    def normalize_train_movement(self, raw: dict) -> dict:
        norm = raw.copy()
        if 'movement_date' in norm:
            norm['movement_date'] = self._parse_date(norm['movement_date'])
        if 'scheduled_departure' in norm:
            norm['scheduled_departure'] = self._parse_time(norm['scheduled_departure'])
        if 'scheduled_arrival' in norm:
            norm['scheduled_arrival'] = self._parse_time(norm['scheduled_arrival'])
        return norm

    def normalize_block_window(self, raw: dict) -> dict:
        norm = raw.copy()
        if 'date' in norm:
            norm['date'] = self._parse_date(norm['date'])
        if 'window_start' in norm:
            norm['window_start'] = self._parse_time(norm['window_start'])
        if 'window_end' in norm:
            norm['window_end'] = self._parse_time(norm['window_end'])
        norm['duration_hours'] = self._safe_float(norm.get('duration_hours'))
        return norm

    def normalize_goods_forecast(self, raw: dict) -> dict:
        return raw

    def normalize_block_request(self, raw: dict) -> dict:
        return raw

    def _parse_date(self, value) -> datetime.date | None:
        if pd.isna(value) or not value: return None
        if isinstance(value, datetime.date): return value
        if isinstance(value, datetime.datetime): return value.date()
        try:
            return pd.to_datetime(value).date()
        except:
            return None

    def _parse_time(self, value) -> datetime.time | None:
        if pd.isna(value) or not value: return None
        if isinstance(value, datetime.time): return value
        if isinstance(value, datetime.datetime): return value.time()
        try:
            return pd.to_datetime(str(value)).time()
        except:
            return None

    def _safe_float(self, value, default=0.0) -> float:
        try:
            return float(value)
        except (ValueError, TypeError):
            return default

    def _safe_int(self, value, default=0) -> int:
        try:
            return int(value)
        except (ValueError, TypeError):
            return default

    def _clamp_enum(self, value, valid_values, default) -> str:
        if value in valid_values: return value
        return default
