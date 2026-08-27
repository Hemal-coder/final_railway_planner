import pandas as pd
from typing import Any
from integrations.base_adapter import BaseAdapter
from models.block import BlockRequest
import uuid
import datetime

class BDMSAdapter(BaseAdapter):
    source_system: str = 'BDMS'
    
    async def fetch(self, source: Any) -> pd.DataFrame:
        return pd.DataFrame()
        
    def validate(self, df: pd.DataFrame, field_mapping: dict) -> tuple:
        valid_rows = []
        for idx, row in df.iterrows():
            valid_rows.append(row)
        return pd.DataFrame(valid_rows), [], []
        
    def normalize(self, df: pd.DataFrame, field_mapping: dict) -> list:
        records = []
        for idx, row in df.iterrows():
            rec = {}
            for target, source in field_mapping.items():
                if source in row and not pd.isna(row[source]):
                    rec[target] = row[source]
            records.append(rec)
        return records

    async def save_to_db(self, normalized_records: list, corridor_map: dict, db_session: Any):
        for rec in normalized_records:
            br = BlockRequest(
                id=str(uuid.uuid4()),
                source_system=self.source_system,
                department=rec.get('department', 'unknown'),
                corridor_id=corridor_map.get(rec.get('corridor_id')) or rec.get('corridor_id'),
                requested_date=pd.to_datetime(rec.get('requested_date', datetime.date.today())).date(),
                requested_duration_hours=float(rec.get('requested_duration_hours', 0))
            )
            db_session.add(br)
        await db_session.commit()
