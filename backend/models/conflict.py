from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Enum
from datetime import datetime
import uuid
from database.base import Base

class Conflict(Base):
    __tablename__ = 'conflicts'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    planning_run_id = Column(String, ForeignKey('planning_runs.id'), nullable=True)
    conflict_type = Column(Enum('train_block','resource','deadline','corridor','department','duration','safety', name="conflict_types"))
    severity = Column(Enum('critical','high','medium','low', name="conflict_sev"))
    description = Column(String)
    maintenance_task_id = Column(String, ForeignKey('maintenance_tasks.id'), nullable=True)
    train_movement_id = Column(String, ForeignKey('train_movements.id'), nullable=True)
    block_window_id = Column(String, ForeignKey('block_windows.id'), nullable=True)
    suggested_resolution = Column(String, nullable=True)
    is_resolved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)