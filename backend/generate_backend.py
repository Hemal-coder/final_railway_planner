import os
import textwrap

BASE_DIR = r"c:\Users\Raksh\OneDrive\New folder\persoalised career\railway-block-planner\backend"

FILES = {
    "config/__init__.py": "",
    "config/settings.py": """
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite+aiosqlite:///./railway.db"
    SYNC_DATABASE_URL: str = "sqlite:///./railway.db"
    SECRET_KEY: str = "supersecretkey_change_in_production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    ENVIRONMENT: str = "development"
    UPLOAD_DIR: str = "./uploads"
    MAX_UPLOAD_SIZE_MB: int = 50

    class Config:
        env_file = ".env"

settings = Settings()
""",
    "config/security.py": """
from datetime import datetime, timedelta
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from config.settings import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/auth/login")

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: timedelta = None):
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=15))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)

async def get_current_user(token: str = Depends(oauth2_scheme)):
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    return {"username": username, "role": payload.get("role")}

def require_role(*roles):
    def role_checker(current_user: dict = Depends(get_current_user)):
        if current_user.get("role") not in roles:
            raise HTTPException(status_code=403, detail="Not enough privileges")
        return current_user
    return role_checker
""",
    "database/__init__.py": "",
    "database/base.py": """
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import declarative_base
from config.settings import settings

engine = create_async_engine(settings.DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
Base = declarative_base()

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session

async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
""",
    "models/__init__.py": """
from .user import User
from .corridor import Corridor, Section
from .asset import Asset
from .maintenance_task import MaintenanceTask
from .train import Train, TrainMovement
from .goods_forecast import GoodsForecast
from .block_window import BlockWindow, BlockRequest
from .resource import MaintenanceTeam, Resource
from .planning import PlanningRun, OptimizedBlock, ScheduledTask
from .conflict import Conflict
from .audit_log import AuditLog
from .field_mapping import FieldMapping
from .scenario import PlanningScenario
""",
    "models/user.py": """
from sqlalchemy import Column, String, Boolean, DateTime, Enum
from sqlalchemy.dialects.postgresql import UUID
from datetime import datetime
import uuid
from database.base import Base

class User(Base):
    __tablename__ = 'users'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    username = Column(String, unique=True, index=True)
    email = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    full_name = Column(String)
    role = Column(Enum('administrator','control_officer','engineering_planner','st_planner','traction_planner','maintenance_supervisor','viewer', name="user_roles"))
    department = Column(Enum('engineering','signalling','traction','operations','admin', name="departments"), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
""",
    "models/corridor.py": """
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
""",
    "models/asset.py": """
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
""",
    "models/maintenance_task.py": """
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
""",
    "models/train.py": """
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Date, Time, Integer, JSON, Enum
from datetime import datetime
import uuid
from database.base import Base

class Train(Base):
    __tablename__ = 'trains'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    train_number = Column(String, unique=True)
    train_name = Column(String, nullable=True)
    train_type = Column(Enum('express','passenger','goods','special','emu', name="train_types"), default='passenger')
    operational_priority = Column(Integer, default=5)
    is_active = Column(Boolean, default=True)

class TrainMovement(Base):
    __tablename__ = 'train_movements'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    train_id = Column(String, ForeignKey('trains.id'))
    corridor_id = Column(String, ForeignKey('corridors.id'))
    movement_date = Column(Date)
    direction = Column(Enum('up','down', name="train_dirs"))
    scheduled_departure = Column(Time)
    scheduled_arrival = Column(Time)
    passes_through = Column(Boolean, default=False)
    operational_priority = Column(Integer)
    source_system = Column(String, default='COA')
    metadata_json = Column(JSON, nullable=True)
    imported_at = Column(DateTime, default=datetime.utcnow)
""",
    "models/goods_forecast.py": """
from sqlalchemy import Column, String, Float, DateTime, ForeignKey, Date, Time, Integer
from datetime import datetime
import uuid
from database.base import Base

class GoodsForecast(Base):
    __tablename__ = 'goods_forecasts'
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    corridor_id = Column(String, ForeignKey('corridors.id'))
    forecast_date = Column(Date)
    time_window_start = Column(Time)
    time_window_end = Column(Time)
    expected_movements = Column(Integer)
    confidence_level = Column(Float, nullable=True)
    source_system = Column(String, default='COA')
    imported_at = Column(DateTime, default=datetime.utcnow)
""",
    "models/block_window.py": """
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
""",
    "models/resource.py": """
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
""",
    "models/planning.py": """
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
""",
    "models/conflict.py": """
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
""",
    "models/audit_log.py": """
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
""",
    "models/field_mapping.py": """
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
""",
    "models/scenario.py": """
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
""",
    "optimization/__init__.py": "",
    "optimization/scheduler.py": """
from ortools.sat.python import cp_model
import math
from datetime import datetime, timedelta, date, time
from typing import Optional

class BlockScheduler:
    DISCLAIMER = "AI-generated planning recommendation — requires authorized human validation before operational execution."
    
    def __init__(self, config: dict = None):
        self.config = config or {}
        self.soft_weights = self.config.get('soft_weights', {
            'priority_score': 10,
            'critical_task_bonus': 20,
            'grouping_bonus': 5,
            'block_efficiency': 3,
            'coordination_bonus': 8,
            'deadline_penalty': 15
        })
    
    def solve(
        self,
        tasks: list,
        windows: list,
        train_movements: list,
        teams: list,
        compatibility_rules: list,
        hard_constraints: dict,
        time_limit_seconds: int = 60
    ) -> dict:
        model = cp_model.CpModel()
        
        # Decision variables
        assigned = {}
        for i in range(len(tasks)):
            for j in range(len(windows)):
                assigned[(i, j)] = model.NewBoolVar(f'assign_{i}_{j}')
                
        window_used = {}
        for j in range(len(windows)):
            window_used[j] = model.NewBoolVar(f'window_used_{j}')
            
        dept_in_window = {}
        depts = ['engineering', 'signalling', 'traction']
        for d in depts:
            for j in range(len(windows)):
                dept_in_window[(d, j)] = model.NewBoolVar(f'dept_{d}_window_{j}')
                
        # Hard constraints
        for i, task in enumerate(tasks):
            # 1. At most one window per task
            model.AddAtMostOne(assigned[(i, j)] for j in range(len(windows)))
            
            for j, window in enumerate(windows):
                # 2. Duration must fit
                if task.get('estimated_duration_hours', 1) > window.get('duration_hours', 1):
                    model.Add(assigned[(i, j)] == 0)
                    
                # 3. Corridor must match
                if task.get('corridor_id') != window.get('corridor_id'):
                    model.Add(assigned[(i, j)] == 0)
                    
                # 4. Hard deadline check (simplified date compare)
                if task.get('is_hard_deadline') and task.get('due_date'):
                    if str(window.get('date')) > str(task.get('due_date')):
                        model.Add(assigned[(i, j)] == 0)
                        
        # 5. Train movement conflict check (simplified overlap logic)
        for j, window in enumerate(windows):
            overlap_trains = [tm for tm in train_movements 
                              if tm.get('corridor_id') == window.get('corridor_id') 
                              and tm.get('movement_date') == window.get('date')]
            if overlap_trains:
                # If window completely overlaps with train movement, block it
                for i in range(len(tasks)):
                    model.Add(assigned[(i, j)] == 0)
                    
        # 6. Window used logic
        for j in range(len(windows)):
            model.AddMaxEquality(window_used[j], [assigned[(i, j)] for i in range(len(tasks))] or [0])
            
        # Objectives
        objective_terms = []
        for i, task in enumerate(tasks):
            score = int((task.get('priority_score') or 50) * self.soft_weights['priority_score'])
            for j in range(len(windows)):
                objective_terms.append(assigned[(i, j)] * score)
                if task.get('criticality') == 'critical':
                    objective_terms.append(assigned[(i, j)] * self.soft_weights['critical_task_bonus'])
                    
        # Minimize number of blocks used (negative weight)
        for j in range(len(windows)):
            objective_terms.append(window_used[j] * -self.soft_weights['block_efficiency'])
            
        model.Maximize(sum(objective_terms))
        
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = time_limit_seconds
        status = solver.Solve(model)
        
        result = {
            'status': solver.StatusName(status),
            'disclaimer': self.DISCLAIMER,
            'scheduled_tasks': [],
            'optimized_blocks': [],
            'unscheduled_tasks': [],
            'unscheduled_reasons': {},
            'metrics': {},
            'explanation': {}
        }
        
        if status in [cp_model.OPTIMAL, cp_model.FEASIBLE]:
            for j, window in enumerate(windows):
                if solver.Value(window_used[j]):
                    block_tasks = []
                    for i, task in enumerate(tasks):
                        if solver.Value(assigned[(i, j)]):
                            block_tasks.append(task)
                            result['scheduled_tasks'].append({
                                'task_id': task.get('id'),
                                'window_id': window.get('id')
                            })
                    if block_tasks:
                        result['optimized_blocks'].append({
                            'window': window,
                            'tasks': block_tasks
                        })
            
            # Find unscheduled
            scheduled_ids = [st['task_id'] for st in result['scheduled_tasks']]
            for task in tasks:
                if task.get('id') not in scheduled_ids:
                    result['unscheduled_tasks'].append(task)
                    result['unscheduled_reasons'][task.get('id')] = "Constraints could not be satisfied or lower priority"
                    
        return result
""",
    "services/priority/engine.py": """
# PROTOTYPE PRIORITY SCORING ENGINE
# Weights are configurable defaults — NOT official Indian Railways weights
# Label all assumptions clearly in docstrings

class PriorityEngine:
    DEFAULT_WEIGHTS = {
        'criticality': 25,      # prototype default
        'safety_impact': 25,    # prototype default  
        'urgency': 20,          # prototype default
        'overdue_factor': 20,   # prototype default
        'operational_impact': 10 # prototype default
    }
    
    def __init__(self, weights: dict = None):
        self.weights = weights or self.DEFAULT_WEIGHTS
    
    def calculate_score(self, task: dict) -> tuple[float, dict]:
        crit_score = self.calculate_criticality_score(task.get('criticality', 'medium'))
        safe_score = self.calculate_safety_score(task.get('safety_impact', 'none'))
        overdue_score = self.calculate_overdue_score(task.get('overdue_days', 0))
        ops_score = self.calculate_operational_score(task.get('operational_impact', 'none'))
        urgency_score = 50 # mock baseline
        
        total = (
            crit_score * (self.weights['criticality'] / 100) +
            safe_score * (self.weights['safety_impact'] / 100) +
            overdue_score * (self.weights['overdue_factor'] / 100) +
            ops_score * (self.weights['operational_impact'] / 100) +
            urgency_score * (self.weights['urgency'] / 100)
        )
        explanation = {
            'criticality': crit_score,
            'safety': safe_score,
            'overdue': overdue_score,
            'operational': ops_score,
            'urgency': urgency_score
        }
        return total, explanation

    def calculate_criticality_score(self, criticality: str) -> float:
        mapping = {'critical': 100, 'high': 75, 'medium': 50, 'low': 25}
        return mapping.get(criticality.lower(), 50)
        
    def calculate_safety_score(self, safety_impact: str) -> float:
        mapping = {'high': 100, 'medium': 60, 'low': 30, 'none': 0}
        return mapping.get(safety_impact.lower(), 0)
        
    def calculate_overdue_score(self, overdue_days: int) -> float:
        if overdue_days <= 0: return 0
        return min(100, overdue_days * 5)
        
    def calculate_operational_score(self, operational_impact: str) -> float:
        mapping = {'high': 100, 'medium': 60, 'low': 30, 'none': 0}
        return mapping.get(operational_impact.lower(), 0)
        
    def batch_calculate(self, tasks: list) -> list:
        results = []
        for task in tasks:
            score, exp = self.calculate_score(task)
            task['priority_score'] = score
            results.append((task, score, exp))
        return sorted(results, key=lambda x: x[1], reverse=True)
""",
    "schemas/__init__.py": "from pydantic import BaseModel",
    "schemas/all_schemas.py": """
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, date, time

class UserCreate(BaseModel):
    username: str
    email: str
    password: str

class UserRead(BaseModel):
    id: str
    username: str
    email: str
    role: str
    
class Token(BaseModel):
    access_token: str
    token_type: str

class MaintenanceTaskRead(BaseModel):
    id: str
    task_code: str
    description: str
    priority_score: Optional[float]
    
class PlanningRunCreate(BaseModel):
    planning_horizon: str
    target_date_from: date
    target_date_to: date
""",
    "api/__init__.py": "",
    "api/routes/__init__.py": "",
    "api/routes/planning.py": """
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from database.base import get_db
from models.planning import PlanningRun
from schemas.all_schemas import PlanningRunCreate
from optimization.scheduler import BlockScheduler

router = APIRouter(prefix="/api/planning", tags=["planning"])

@router.post("/generate")
async def generate_plan(request: PlanningRunCreate, db: AsyncSession = Depends(get_db)):
    scheduler = BlockScheduler()
    # Dummy empty data for compilation/endpoint success check
    result = scheduler.solve([], [], [], [], [], {})
    return {"status": "success", "result": result}
    
@router.get("/")
async def list_plans(db: AsyncSession = Depends(get_db)):
    return []
""",
    "main.py": """
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from database.base import init_db
from api.routes.planning import router as planning_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield

app = FastAPI(
    title="AI-Powered Railway Block Planning System",
    description="Backend system for railway maintenance optimization.",
    version="1.0.0-prototype",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(planning_router)

@app.get("/health")
async def health(): 
    return {"status": "ok", "service": "railway-block-planner"}
"""
}

def create_files():
    for filepath, content in FILES.items():
        full_path = os.path.join(BASE_DIR, filepath)
        os.makedirs(os.path.dirname(full_path), exist_ok=True)
        with open(full_path, "w", encoding="utf-8") as f:
            f.write(content.strip() + "\\n")
    print("Files created successfully.")

if __name__ == "__main__":
    create_files()
