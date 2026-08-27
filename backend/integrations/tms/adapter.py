import pandas as pd
from typing import Any
from integrations.base_adapter import BaseAdapter
from models.maintenance import MaintenanceTask
import uuid
import datetime

class TMSAdapter(BaseAdapter):
    source_system: str = 'TMS'
    
    async def fetch(self, source: Any) -> pd.DataFrame:
        return pd.DataFrame()
        
    def validate(self, df: pd.DataFrame, field_mapping: dict) -> tuple:
        errors = []
        warnings = []
        valid_rows = []
        
        severity_col = field_mapping.get('severity', 'severity')
        duration_col = field_mapping.get('estimated_duration_hours', 'estimated_duration_hours')
        
        for idx, row in df.iterrows():
            row_errors = []
            if severity_col in df.columns:
                val = str(row[severity_col]).lower()
                if val not in ['critical', 'high', 'medium', 'low'] and val != 'nan':
                    row_errors.append(f"Row {idx}: Invalid severity '{val}'")
            
            if duration_col in df.columns:
                try:
                    dur = float(row[duration_col])
                    if dur <= 0:
                        row_errors.append(f"Row {idx}: estimated_duration_hours must be > 0")
                except ValueError:
                    row_errors.append(f"Row {idx}: Invalid duration '{row[duration_col]}'")
            
            if row_errors:
                errors.extend(row_errors)
            else:
                valid_rows.append(row)
                
        return pd.DataFrame(valid_rows), errors, warnings
        
    def normalize(self, df: pd.DataFrame, field_mapping: dict) -> list:
        records = []
        for idx, row in df.iterrows():
            rec = {
                'source_system': self.source_system,
                'department': 'engineering',
                'task_code': f"{self.source_system}-{row.get(field_mapping.get('id', 'id'), idx)}"
            }
            for target, source in field_mapping.items():
                if source in row and not pd.isna(row[source]):
                    rec[target] = row[source]
            
            # defaults
            rec.setdefault('severity', 'medium')
            rec.setdefault('criticality', 'medium')
            rec.setdefault('status', 'pending')
            rec.setdefault('safety_impact', 'none')
            rec.setdefault('operational_impact', 'none')
            rec.setdefault('overdue_days', 0)
            rec.setdefault('is_hard_deadline', False)
            
            # parse date
            if 'due_date' in rec and isinstance(rec['due_date'], str):
                try:
                    rec['due_date'] = pd.to_datetime(rec['due_date']).date()
                except:
                    rec['due_date'] = None
                    
            records.append(rec)
        return records

    async def save_to_db(self, normalized_records: list, corridor_map: dict, db_session: Any):
        for rec in normalized_records:
            cid = rec.get('corridor_id')
            if cid in corridor_map:
                rec['corridor_id'] = corridor_map[cid]
            task = MaintenanceTask(id=str(uuid.uuid4()), **rec)
            db_session.add(task)
        await db_session.commit()
