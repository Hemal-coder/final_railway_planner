from sqlalchemy import Column, String, Float, Boolean, DateTime, ForeignKey
from datetime import datetime
import uuid
from database.base import Base

class Corridor(Base):
    __tablename__ = 'corridors'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String)
    code = Column(String, unique=True)
    from_station = Column(String)
    to_station = Column(String)
    total_length_km = Column(Float, nullable=True)
    track_type = Column(String, nullable=True)
    zone = Column(String, nullable=True)
    division = Column(String, nullable=True)
    is_electrified = Column(Boolean)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class Section(Base):
    __tablename__ = 'sections'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    corridor_id = Column(String, ForeignKey('corridors.id'))
    name = Column(String)
    from_chainage_km = Column(Float)
    to_chainage_km = Column(Float)
    is_active = Column(Boolean, default=True)