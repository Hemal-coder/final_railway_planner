from sqlalchemy import Column, String, DateTime, ForeignKey, JSON
from datetime import datetime
import uuid
from database.base import Base

class PlanningScenario(Base):
    __tablename__ = 'planning_scenarios'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String)
    base_planning_run_id = Column(String, ForeignKey('planning_runs.id'), nullable=True)
    created_by = Column(String, ForeignKey('users.id'))
    created_at = Column(DateTime, default=datetime.utcnow)
    modifications_json = Column(JSON)
    result_planning_run_id = Column(String, ForeignKey('planning_runs.id'), nullable=True)
    comparison_metrics = Column(JSON, nullable=True)