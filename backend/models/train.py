from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Date, Time, Integer, JSON, Enum
from datetime import datetime
import uuid
from database.base import Base

class Train(Base):
    __tablename__ = 'trains'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    train_number = Column(String, unique=True)
    train_name = Column(String, nullable=True)
    train_type = Column(Enum('express','passenger','goods','special','emu', name="train_types"), default='passenger')
    operational_priority = Column(Integer, default=5)
    is_active = Column(Boolean, default=True)

class TrainMovement(Base):
    __tablename__ = 'train_movements'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    train_id = Column(String, ForeignKey('trains.id'))
    corridor_id = Column(String, ForeignKey('corridors.id'))
    movement_date = Column(Date)
    direction = Column(Enum('up','down', name="train_dirs"))
    scheduled_departure = Column(Time)
    scheduled_arrival = Column(Time)
    passes_through = Column(Boolean, default=False)
    operational_priority = Column(Integer)
    source_system = Column(String, default='COA')
    metadata_json = Column(JSON, nullable=True)
    imported_at = Column(DateTime, default=datetime.utcnow)