from sqlalchemy import Column, String, Float, DateTime, ForeignKey, Date, Time, Integer
from datetime import datetime
import uuid
from database.base import Base

class GoodsForecast(Base):
    __tablename__ = 'goods_forecasts'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    corridor_id = Column(String, ForeignKey('corridors.id'))
    forecast_date = Column(Date)
    time_window_start = Column(Time)
    time_window_end = Column(Time)
    expected_movements = Column(Integer)
    confidence_level = Column(Float, nullable=True)
    source_system = Column(String, default='COA')
    imported_at = Column(DateTime, default=datetime.utcnow)