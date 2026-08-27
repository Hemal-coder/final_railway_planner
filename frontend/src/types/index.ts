// TypeScript interfaces for the Railway Block Planning System
// These match the backend Pydantic schemas

export type Department = 'engineering' | 'signalling' | 'traction' | 'operations' | 'admin';
export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type TaskStatus = 'pending' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
export type PlanStatus = 'pending' | 'running' | 'completed' | 'failed' | 'approved' | 'rejected';
export type UserRole =
  | 'administrator'
  | 'control_officer'
  | 'engineering_planner'
  | 'st_planner'
  | 'traction_planner'
  | 'maintenance_supervisor'
  | 'viewer';

export interface User {
  id: string;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  department?: Department;
  is_active: boolean;
}

export interface AuthToken {
  access_token: string;
  token_type: string;
}

// ──────────────────────────────────────────────────────────────────────────────
// ML Metadata — live inference from priority_model.joblib
// ──────────────────────────────────────────────────────────────────────────────
export interface MLMetadata {
  priority_score: number;          // 0–100 (ML predicted)
  risk_level: 'low' | 'medium' | 'high';
  confidence: number;              // 0–1 from predict_proba
  model_version: string;           // 'v1' | 'fallback-heuristic'
}

export interface ModelInfo {
  priority_model_loaded: boolean;
  bundling_model_loaded: boolean;
  priority_model_type: 'classifier' | 'regressor' | 'none';
  model_version: string;
}

export interface BundlingGroup {
  group_id: string;
  departments: string[];
  task_ids: string[];
  compatibility_score: number;
  model_version: string;
}

// ──────────────────────────────────────────────────────────────────────────────
// OR-Tools CP-SAT solver metrics
// ──────────────────────────────────────────────────────────────────────────────
export interface SolverMetrics {
  solver_status: 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE' | 'UNKNOWN' | string;
  objective_value: number;
  solve_time_ms: number;
  num_tasks: number;
  num_windows: number;
}

// ──────────────────────────────────────────────────────────────────────────────
// Core domain models
// ──────────────────────────────────────────────────────────────────────────────
export interface MaintenanceTask {
  id: string;
  task_code: string;
  source_system: 'TMS' | 'SMMS' | 'TDMS' | 'MANUAL';
  department: Department;
  task_type: string;
  description: string;
  severity: Severity;
  criticality: Severity;
  safety_impact: 'high' | 'medium' | 'low' | 'none';
  operational_impact: 'high' | 'medium' | 'low' | 'none';
  overdue_days: number;
  due_date?: string;
  estimated_duration_hours: number;
  required_team_size: number;
  status: TaskStatus;
  priority_score?: number;
  is_hard_deadline: boolean;
  corridor_id?: string;
  location_description?: string;
  location_chainage_km?: number;
  imported_at?: string;
  created_at?: string;
  // ML enrichment fields
  ml_metadata?: MLMetadata;
  bottleneck_reason?: string;    // unscheduled tasks only
}

export interface Corridor {
  id: string;
  name: string;
  code: string;
  from_station: string;
  to_station: string;
  total_length_km?: number;
  is_electrified: boolean;
  track_type?: string;
  zone?: string;
  division?: string;
}

export interface BlockWindow {
  id: string;
  corridor_id: string;
  date: string;
  window_start: string;
  window_end: string;
  duration_hours: number;
  window_type: 'traffic' | 'engineering' | 'planned' | 'emergency';
  is_available: boolean;
  existing_restrictions?: string;
}

export interface BlockRequest {
  id: string;
  request_code: string;
  department: Department;
  corridor_id: string;
  requested_date: string;
  requested_start: string;
  requested_end: string;
  purpose: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
}

export interface TrainMovement {
  id: string;
  train_id: string;
  train_number?: string;
  corridor_id: string;
  movement_date: string;
  direction: 'up' | 'down';
  scheduled_departure: string;
  scheduled_arrival: string;
  operational_priority: number;
  train_type?: string;
  departure_time?: string;  // alias column from COA import
  arrival_time?: string;    // alias column from COA import
}

export interface GoodsForecast {
  id: string;
  corridor_id: string;
  forecast_date: string;
  time_window_start: string;
  time_window_end: string;
  expected_movements: number;
  confidence_level?: number;
}

export interface OptimizedBlock {
  id: string;
  block_code: string;
  corridor_id: string;
  corridor_name?: string;
  block_date: string;
  block_start: string;       // HH:MM:SS  (stored in DB)
  block_end: string;         // HH:MM:SS
  duration_hours: number;
  departments: Department[];
  task_count: number;
  critical_task_count: number;
  status: 'proposed' | 'approved' | 'rejected' | 'modified';
  explanation_json?: BlockExplanation;
  tasks?: Array<MaintenanceTask & { ml_metadata?: MLMetadata }>;
}

export interface BlockExplanation {
  block_code: string;
  summary: string;
  reasons: string[];
  departments_coordinated: Department[];
  constraints_satisfied: string[];
  expected_outcomes: {
    tasks_completed: number;
    critical_resolved: number;
    departments_coordinated: number;
    estimated_duration_hours: number;
  };
  tasks_included: Array<{
    task_id: string;
    task_code: string;
    task_type: string;
    department: Department;
    priority_score: number;
    criticality: Severity;
    ml_metadata?: MLMetadata;
  }>;
}

export interface ScheduledTask {
  id: string;
  maintenance_task_id: string;
  optimized_block_id: string;
  scheduled_start: string;
  scheduled_end: string;
  priority_score_used: number;
  is_grouped: boolean;
  task?: MaintenanceTask;
  ml_metadata?: MLMetadata;
}

export interface PlanningRun {
  id: string;
  run_id?: string;           // alias from POST /generate response
  run_code: string;
  planning_horizon: 'daily' | 'weekly' | 'monthly';
  target_date_from: string;
  target_date_to: string;
  status: PlanStatus;
  result_summary?: PlanResultSummary;
  summary?: PlanResultSummary;   // alias from POST /generate response
  created_at: string;
  run_at?: string;
  disclaimer: string;
  optimizer_params?: Record<string, unknown>;
  approved_by?: string;
  approved_at?: string;
  approval_notes?: string;
  blocks?: OptimizedBlock[];
  unscheduled_tasks?: Array<MaintenanceTask & { bottleneck_reason?: string }>;
  solver_metrics?: SolverMetrics;
  model_info?: ModelInfo;
}

export interface PlanResultSummary {
  solver_status: string;
  total_tasks_scheduled: number;
  total_blocks: number;
  unscheduled_count: number;
  critical_scheduled: number;
  multi_dept_blocks: number;
  metrics?: Record<string, unknown>;
  solver_metrics?: SolverMetrics;
  ml_bundling_groups?: BundlingGroup[];
  model_info?: ModelInfo;
  explanation?: Record<string, unknown>;
  unscheduled_reasons?: Record<string, string>;
}

export interface DashboardMetrics {
  total_tasks: number;
  pending_tasks: number;
  critical_tasks: number;
  overdue_tasks: number;
  available_blocks: number;
  planned_blocks: number;
  conflicts_count: number;
  asset_availability_pct: number;
  block_utilization_pct: number;
  tasks_completed_this_week: number;
  by_department: Record<string, number>;
  recent_runs: PlanningRun[];
  disclaimer: string;
}

export interface ImportResult {
  source_system: string;
  total_records: number;
  valid_records: number;
  invalid_records: number;
  warnings: string[];
  errors: string[];
  imported_ids: string[];
  imported_count?: number;
  status?: 'imported' | 'partial' | 'error';
}

export interface ImportStatus {
  source_system?: string;
  connected: boolean;
  last_import?: string;
  record_count: number;
  status: 'connected' | 'not_connected' | 'partial' | 'error';
  description?: string;
}

export interface Conflict {
  id: string;
  conflict_type: 'train_block' | 'resource' | 'deadline' | 'corridor' | 'department' | 'duration' | 'safety';
  severity: Severity;
  description: string;
  maintenance_task_id?: string;
  train_movement_id?: string;
  suggested_resolution?: string;
  is_resolved: boolean;
  created_at: string;
}

export interface WhatIfModification {
  type: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface Scenario {
  id: string;
  name: string;
  base_planning_run_id?: string;
  created_at: string;
  modifications_json: WhatIfModification[];
  result_planning_run_id?: string;
  comparison_metrics?: Record<string, unknown>;
}

export interface BeforeAfterMetricItem {
  label: string;
  before: number;
  after: number;
  change: number;
  pct_change: number | null;
  improved: boolean;
  higher_is_better: boolean;
}

export interface BeforeAfterMetrics {
  run_id: string;
  before: Record<string, number>;
  after: Record<string, number>;
  changes: Record<string, BeforeAfterMetricItem>;
  disclaimer: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user_id?: string;
  username?: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  details_json?: Record<string, unknown>;
  ip_address?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

// Optimizer config
export interface OptimizerWeights {
  priority_score: number;
  critical_task_bonus: number;
  grouping_bonus: number;
  block_efficiency: number;
  coordination_bonus: number;
  deadline_penalty: number;
}

export interface PlanningConfig {
  planning_horizon: 'weekly' | 'monthly';
  target_date_from: string;
  target_date_to: string;
  optimizer_params?: {
    soft_weights?: OptimizerWeights;
    time_limit_seconds?: number;
  };
  hard_constraints?: {
    enforce_train_conflicts: boolean;
    enforce_corridor_match: boolean;
    enforce_team_capacity: boolean;
    enforce_hard_deadlines: boolean;
  };
}
