from sqlalchemy import Column, String, Float, Boolean, DateTime, ForeignKey, Date, JSON, Enum, Integer
from datetime import datetime
import uuid
from database.base import Base

# INTERNAL NORMALIZED MODEL — not official IR schema
class MaintenanceTask(Base):
    __tablename__ = 'maintenance_tasks'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    task_code = Column(String, unique=True)
    source_system = Column(Enum('TMS','SMMS','TDMS','MANUAL', name="sys_enum"))
    source_record_id = Column(String, nullable=True)
    department = Column(Enum('engineering','signalling','traction', name="task_dept"))
    asset_id = Column(String, ForeignKey('assets.id'), nullable=True)
    corridor_id = Column(String, ForeignKey('corridors.id'), nullable=True)
    section_id = Column(String, ForeignKey('sections.id'), nullable=True)
    location_chainage_km = Column(Float, nullable=True)
    location_description = Column(String, nullable=True)
    task_type = Column(String)
    description = Column(String)
    severity = Column(Enum('critical','high','medium','low', name="task_sev"), default='medium')
    criticality = Column(Enum('critical','high','medium','low', name="task_crit"), default='medium')
    safety_impact = Column(Enum('high','medium','low','none', name="task_safety"), default='none')
    operational_impact = Column(Enum('high','medium','low','none', name="task_ops"), default='none')
    overdue_days = Column(Integer, default=0)
    due_date = Column(Date, nullable=True)
    estimated_duration_hours = Column(Float)
    required_resources = Column(JSON, nullable=True)
    required_team_size = Column(Integer, default=1)
    earliest_start = Column(DateTime, nullable=True)
    latest_finish = Column(DateTime, nullable=True)
    status = Column(Enum('pending','scheduled','in_progress','completed','cancelled', name="task_status"), default='pending')
    priority_score = Column(Float, nullable=True)
    is_hard_deadline = Column(Boolean, default=False)
    metadata_json = Column(JSON, nullable=True)
    imported_at = Column(DateTime, default=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)