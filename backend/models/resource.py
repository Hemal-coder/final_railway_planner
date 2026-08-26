from sqlalchemy import Column, String, Boolean, ForeignKey, Integer, JSON, Enum
import uuid
from database.base import Base

class MaintenanceTeam(Base):
    __tablename__ = 'maintenance_teams'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    team_code = Column(String, unique=True)
    name = Column(String)
    department = Column(Enum('engineering','signalling','traction', name="team_depts"))
    size = Column(Integer)
    specializations = Column(JSON, nullable=True)
    is_available = Column(Boolean, default=True)
    corridor_id = Column(String, ForeignKey('corridors.id'), nullable=True)
    base_location = Column(String, nullable=True)

class Resource(Base):
    __tablename__ = 'resources'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    resource_code = Column(String, unique=True)
    name = Column(String)
    resource_type = Column(String)
    department = Column(String, nullable=True)
    quantity_available = Column(Integer)
    is_available = Column(Boolean, default=True)