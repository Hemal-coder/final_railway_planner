from sqlalchemy import Column, String, Float, Boolean, DateTime, ForeignKey, Date, Time, JSON, Enum, Integer
from datetime import datetime
import uuid
from database.base import Base

class PlanningRun(Base):
    __tablename__ = 'planning_runs'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    run_code = Column(String, unique=True)
    created_by = Column(String, ForeignKey('users.id'))
    run_at = Column(DateTime, default=datetime.utcnow)
    planning_horizon = Column(Enum('daily','weekly','monthly', name="horizon_enum"))
    target_date_from = Column(Date)
    target_date_to = Column(Date)
    status = Column(Enum('pending','running','completed','failed','approved','rejected', name="run_status"), default='pending')
    optimizer_params = Column(JSON, nullable=True)
    hard_constraints_json = Column(JSON, nullable=True)
    soft_objectives_json = Column(JSON, nullable=True)
    result_summary = Column(JSON, nullable=True)
    error_message = Column(String, nullable=True)
    approved_by = Column(String, ForeignKey('users.id'), nullable=True)
    approved_at = Column(DateTime, nullable=True)
    approval_notes = Column(String, nullable=True)
    disclaimer = Column(String, default='AI-generated planning recommendation — requires authorized human validation before operational execution.')

class OptimizedBlock(Base):
    __tablename__ = 'optimized_blocks'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    planning_run_id = Column(String, ForeignKey('planning_runs.id'))
    block_code = Column(String)
    corridor_id = Column(String, ForeignKey('corridors.id'))
    section_id = Column(String, ForeignKey('sections.id'), nullable=True)
    block_date = Column(Date)
    block_start = Column(Time)
    block_end = Column(Time)
    duration_hours = Column(Float)
    departments = Column(JSON)
    task_count = Column(Integer)
    critical_task_count = Column(Integer)
    status = Column(Enum('proposed','approved','rejected','modified', name="opt_block_status"), default='proposed')
    explanation_json = Column(JSON, nullable=True)
    before_metrics = Column(JSON, nullable=True)
    after_metrics = Column(JSON, nullable=True)

class ScheduledTask(Base):
    __tablename__ = 'scheduled_tasks'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    planning_run_id = Column(String, ForeignKey('planning_runs.id'))
    optimized_block_id = Column(String, ForeignKey('optimized_blocks.id'))
    maintenance_task_id = Column(String, ForeignKey('maintenance_tasks.id'))
    assigned_team_id = Column(String, ForeignKey('maintenance_teams.id'), nullable=True)
    scheduled_start = Column(DateTime)
    scheduled_end = Column(DateTime)
    priority_score_used = Column(Float)
    explanation_json = Column(JSON, nullable=True)
    is_grouped = Column(Boolean, default=False)
    grouped_with_task_ids = Column(JSON, nullable=True)