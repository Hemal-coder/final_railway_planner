import pandas as pd
import io
import difflib

def read_csv_or_excel(file_bytes: bytes, filename: str) -> pd.DataFrame:
    if filename.endswith('.csv'):
        try:
            return pd.read_csv(io.BytesIO(file_bytes), encoding='utf-8')
        except UnicodeDecodeError:
            return pd.read_csv(io.BytesIO(file_bytes), encoding='latin-1')
    elif filename.endswith(('.xls', '.xlsx')):
        return pd.read_excel(io.BytesIO(file_bytes))
    raise ValueError("Unsupported file format")

def detect_schema(df: pd.DataFrame) -> dict:
    schema = {}
    for col in df.columns:
        dtype = str(df[col].dtype)
        if 'datetime' in dtype:
            schema[col] = 'date'
        elif 'int' in dtype or 'float' in dtype:
            schema[col] = 'numeric'
        elif 'bool' in dtype:
            schema[col] = 'boolean'
        else:
            # Check for time strings
            sample = df[col].dropna().head(10).astype(str)
            if sample.str.match(r'^\d{1,2}:\d{2}(:\d{2})?$').any():
                schema[col] = 'time'
            else:
                schema[col] = 'text'
    return schema

def suggest_field_mapping(columns: list, target_fields: list) -> dict:
    mapping = {}
    for target in target_fields:
        best_match = None
        best_ratio = 0
        for col in columns:
            ratio = difflib.SequenceMatcher(None, target.lower(), col.lower()).ratio()
            if ratio > best_ratio:
                best_ratio = ratio
                best_match = col
        if best_ratio > 0.5:
            mapping[target] = best_match
    return mapping
