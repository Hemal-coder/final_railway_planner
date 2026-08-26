import pandas as pd
from typing import Any
from integrations.base_adapter import BaseAdapter
from models.train import Train, TrainMovement
from models.block import BlockWindow, BlockRequest
import uuid
import datetime

class COAAdapter(BaseAdapter):
    source_system: str = 'COA'
    
    def __init__(self, mode: str = 'train_timetable'):
        self.mode = mode
        
    async def fetch(self, source: Any) -> pd.DataFrame:
        return pd.DataFrame()
        
    def validate(self, df: pd.DataFrame, field_mapping: dict) -> tuple:
        errors = []
        warnings = []
        valid_rows = []
        
        for idx, row in df.iterrows():
            valid_rows.append(row)
                
        return pd.DataFrame(valid_rows), errors, warnings
        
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
        if self.mode == 'train_timetable':
            for rec in normalized_records:
                train_id = str(uuid.uuid4())
                train = Train(
                    id=train_id,
                    train_number=rec.get('train_number', 'UNKNOWN'),
                    train_type=rec.get('train_type', 'passenger'),
                    start_station=rec.get('start_station', ''),
                    end_station=rec.get('end_station', ''),
                    priority_level=int(rec.get('priority_level', 1))
                )
                db_session.add(train)
                
                mov = TrainMovement(
                    id=str(uuid.uuid4()),
                    train_id=train_id,
                    corridor_id=corridor_map.get(rec.get('corridor_id')) or rec.get('corridor_id'),
                    movement_date=pd.to_datetime(rec.get('movement_date', datetime.date.today())).date(),
                    scheduled_departure=pd.to_datetime(rec.get('scheduled_departure', '00:00:00')).time(),
                    scheduled_arrival=pd.to_datetime(rec.get('scheduled_arrival', '23:59:59')).time(),
                    direction=rec.get('direction', 'UP')
                )
                db_session.add(mov)
        elif self.mode == 'block_windows':
            for rec in normalized_records:
                bw = BlockWindow(
                    id=str(uuid.uuid4()),
                    corridor_id=corridor_map.get(rec.get('corridor_id')) or rec.get('corridor_id'),
                    date=pd.to_datetime(rec.get('date', datetime.date.today())).date(),
                    window_start=pd.to_datetime(rec.get('window_start', '00:00:00')).time(),
                    window_end=pd.to_datetime(rec.get('window_end', '23:59:59')).time(),
                    duration_hours=float(rec.get('duration_hours', 0)),
                    is_available=bool(rec.get('is_available', True))
                )
                db_session.add(bw)
        await db_session.commit()
