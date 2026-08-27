import asyncio
import sys
import pandas as pd
from datetime import datetime, date, time as dt_time

sys.path.insert(0, '.')

from api.routes.import_data import (
    _parse_time, _parse_date, _clean_str, _safe_float, _safe_int, _safe_enum, _clean_dataframe
)
from services.validation.validator import DataValidator

def test_parsing():
    print("Testing _parse_time...")
    assert _parse_time("14:30") == dt_time(14, 30)
    assert _parse_time("14:30:15") == dt_time(14, 30, 15)
    assert _parse_time("2026-08-26T14:30:00") == dt_time(14, 30)
    assert _parse_time("2026-08-26 09:15:00") == dt_time(9, 15)
    assert _parse_time(90) == dt_time(1, 30)
    print("  _parse_time OK!")

    print("Testing _parse_date...")
    assert _parse_date("2026-08-26") == date(2026, 8, 26)
    assert _parse_date("26/08/2026") == date(2026, 8, 26)
    print("  _parse_date OK!")

    print("Testing DataValidator...")
    validator = DataValidator()
    df = pd.DataFrame([
        {"description": "  Test task  ", "severity": "CRITICAL", "estimated_duration_hours": " 2.5 "},
        {"description": "", "severity": "unknown_sev", "estimated_duration_hours": "invalid"}
    ])
    valid_rows, invalid_rows, warnings = validator.validate_dataframe(df, {}, "maintenance_task")
    assert len(valid_rows) == 2
    assert len(invalid_rows) == 0
    print("  DataValidator OK! Valid rows:", len(valid_rows), "Warnings:", len(warnings))

if __name__ == "__main__":
    test_parsing()
    print("\nALL IMPORT LOGIC TESTS PASSED!")

