from sqlalchemy import Column, String, Float, Boolean, DateTime, ForeignKey, Date, JSON, Enum
from datetime import datetime
import uuid
from database.base import Base

class Asset(Base):
    __tablename__ = 'assets'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    asset_code = Column(String, unique=True)
    name = Column(String)
    asset_type = Column(Enum('track','signal','overhead_equipment','substation','point','crossing','bridge','other', name="asset_types"))
    department = Column(Enum('engineering','signalling','traction', name="asset_depts"))
    corridor_id = Column(String, ForeignKey('corridors.id'), nullable=True)
    section_id = Column(String, ForeignKey('sections.id'), nullable=True)
    location_chainage_km = Column(Float, nullable=True)
    criticality = Column(Enum('critical','high','medium','low', name="asset_criticality"), default='medium')
    is_active = Column(Boolean, default=True)
    installation_date = Column(Date, nullable=True)
    last_maintenance_date = Column(Date, nullable=True)
    metadata_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)