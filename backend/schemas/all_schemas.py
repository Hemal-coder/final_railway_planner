from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import date

class UserCreate(BaseModel):
    username: str
    email: str
    password: str
    full_name: str = ''
    role: str = 'viewer'
    department: Optional[str] = None

class UserRead(BaseModel):
    id: str
    username: str
    email: str
    role: str
    full_name: str = ''
    department: Optional[str] = None
    is_active: bool = True
    model_config = {'from_attributes': True}

class Token(BaseModel):
    access_token: str
    token_type: str

class MaintenanceTaskCreate(BaseModel):
    task_type: str
    description: str
    department: str
    severity: str = 'medium'
    criticality: str = 'medium'
    safety_impact: str = 'none'
    operational_impact: str = 'none'
    estimated_duration_hours: float
    source_system: str = 'MANUAL'
    corridor_id: Optional[str] = None
    due_date: Optional[date] = None
    overdue_days: int = 0
    is_hard_deadline: bool = False
    required_team_size: int = 1

class MaintenanceTaskRead(BaseModel):
    id: str
    task_code: str
    source_system: str
    department: str
    task_type: str
    description: str
    severity: str
    criticality: str
    safety_impact: str
    operational_impact: str
    overdue_days: int
    due_date: Optional[date]
    estimated_duration_hours: float
    status: str
    priority_score: Optional[float]
    is_hard_deadline: bool
    corridor_id: Optional[str]
    location_description: Optional[str]
    model_config = {'from_attributes': True}

class PlanningRunCreate(BaseModel):
    planning_horizon: str  
    target_date_from: date
    target_date_to: date
    optimizer_params: Optional[dict] = None
    hard_constraints: Optional[dict] = None
    soft_objectives: Optional[dict] = None

class CorridorCreate(BaseModel):
    name: str
    code: str
    from_station: str
    to_station: str
    total_length_km: Optional[float] = None
    is_electrified: bool = True
    is_active: bool = True

class CorridorRead(BaseModel):
    id: str
    name: str
    code: str
    from_station: str
    to_station: str
    total_length_km: Optional[float]
    is_electrified: bool
    model_config = {'from_attributes': True}

class ImportResult(BaseModel):
    source_system: str
    total_records: int
    valid_records: int
    invalid_records: int
    warnings: list[str] = []
    errors: list[str] = []
    imported_ids: list[str] = []

class ScenarioCreate(BaseModel):
    name: str = "What-If Scenario"
    base_planning_run_id: Optional[str] = None
    modifications: list[dict] = []
    disturbance_type: Optional[str] = "weather"
    target_entity_type: Optional[str] = "corridor"
    target_entity_id: Optional[str] = "COR-MAIN-01"
    start_time: Optional[str] = "14:00"
    end_time: Optional[str] = "17:00"
    impact_minutes: Optional[int] = 30
    severity: Optional[str] = "high"
    description: Optional[str] = None
    natural_language_query: Optional[str] = None

class WhatIfModification(BaseModel):
    type: str
    description: str
    parameters: dict = {}