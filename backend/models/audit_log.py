from sqlalchemy import Column, String, DateTime, ForeignKey, JSON
from datetime import datetime
import uuid
from database.base import Base

class AuditLog(Base):
    __tablename__ = 'audit_logs'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    timestamp = Column(DateTime, default=datetime.utcnow)
    user_id = Column(String, ForeignKey('users.id'), nullable=True)
    action = Column(String)
    entity_type = Column(String)
    entity_id = Column(String, nullable=True)
    details_json = Column(JSON, nullable=True)
    ip_address = Column(String, nullable=True)