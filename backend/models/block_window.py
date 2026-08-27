from sqlalchemy import Column, String, Float, Boolean, DateTime, ForeignKey, Date, Time, Enum
from datetime import datetime
import uuid
from database.base import Base

class BlockWindow(Base):
    __tablename__ = 'block_windows'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    corridor_id = Column(String, ForeignKey('corridors.id'))
    section_id = Column(String, ForeignKey('sections.id'), nullable=True)
    date = Column(Date)
    window_start = Column(Time)
    window_end = Column(Time)
    duration_hours = Column(Float)
    window_type = Column(Enum('traffic','engineering','planned','emergency', name="block_types"), default='engineering')
    is_available = Column(Boolean, default=True)
    existing_restrictions = Column(String, nullable=True)
    source_system = Column(String, default='COA')
    imported_at = Column(DateTime, default=datetime.utcnow)

class BlockRequest(Base):
    __tablename__ = 'block_requests'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    request_code = Column(String, unique=True)
    department = Column(Enum('engineering','signalling','traction', name="req_depts"))
    corridor_id = Column(String, ForeignKey('corridors.id'))
    section_id = Column(String, ForeignKey('sections.id'), nullable=True)
    location_description = Column(String, nullable=True)
    requested_date = Column(Date)
    requested_start = Column(Time)
    requested_end = Column(Time)
    purpose = Column(String)
    maintenance_task_id = Column(String, ForeignKey('maintenance_tasks.id'), nullable=True)
    status = Column(Enum('pending','approved','rejected','cancelled', name="req_status"), default='pending')
    approval_status = Column(String, nullable=True)
    source_system = Column(String, default='BDMS')
    imported_at = Column(DateTime, default=datetime.utcnow)