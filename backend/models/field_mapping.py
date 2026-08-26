from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Enum
from datetime import datetime
import uuid
from database.base import Base

class FieldMapping(Base):
    __tablename__ = 'field_mappings'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    source_system = Column(Enum('TMS','SMMS','TDMS','COA','BDMS', name="mapping_sys"))
    source_field_name = Column(String)
    internal_field_name = Column(String)
    transformation = Column(String, nullable=True)
    is_required = Column(Boolean)
    created_by = Column(String, ForeignKey('users.id'), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)