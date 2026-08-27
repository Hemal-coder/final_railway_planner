# Sample CSV Templates for Data Import
# These templates show the expected column format for each data source.
# Field names are configurable via the Data Integration page.
# 
# IMPORTANT: These are template column suggestions only.
# Actual TMS/SMMS/TDMS/COA/BDMS schemas may differ.
# Use the field mapping feature to map your actual columns.

# ============================================================
# TEMPLATE: TMS (Track Management System) — Engineering Tasks
# ============================================================
# task_code,description,task_type,severity,criticality,safety_impact,operational_impact,
# location_description,corridor_code,chainage_km,estimated_duration_hours,due_date,
# overdue_days,is_hard_deadline,required_team_size,status
#
# Severity/Criticality values: critical, high, medium, low
# Safety/Operational impact values: high, medium, low, none
# Status values: pending, scheduled, in_progress, completed, cancelled

# ============================================================
# TEMPLATE: SMMS (Signalling Maintenance) — S&T Tasks
# ============================================================
# task_code,description,task_type,severity,criticality,safety_impact,operational_impact,
# location_description,corridor_code,estimated_duration_hours,due_date,
# overdue_days,is_hard_deadline,required_team_size,status

# ============================================================
# TEMPLATE: TDMS (Traction Distribution) — OHE Tasks
# ============================================================
# task_code,description,task_type,severity,criticality,safety_impact,operational_impact,
# location_description,corridor_code,chainage_km,estimated_duration_hours,due_date,
# overdue_days,is_hard_deadline,required_team_size,status

# ============================================================
# TEMPLATE: COA — Train Timetable
# ============================================================
# train_number,train_name,train_type,corridor_code,movement_date,direction,
# scheduled_departure,scheduled_arrival,operational_priority
#
# train_type values: express, passenger, goods, special, emu
# direction values: up, down
# Time format: HH:MM (24-hour)
# Date format: YYYY-MM-DD

# ============================================================
# TEMPLATE: COA — Block Windows (Available Maintenance Windows)
# ============================================================
# corridor_code,date,window_start,window_end,window_type,existing_restrictions
#
# window_type values: traffic, engineering, planned, emergency
# Time format: HH:MM (24-hour)

# ============================================================
# TEMPLATE: COA — Goods Train Forecast
# ============================================================
# corridor_code,forecast_date,time_window_start,time_window_end,
# expected_movements,confidence_level
#
# confidence_level: 0.0 to 1.0 (optional)

# ============================================================
# TEMPLATE: BDMS — Block Requests
# ============================================================
# request_code,department,corridor_code,location_description,requested_date,
# requested_start,requested_end,purpose,status
#
# department values: engineering, signalling, traction
# status values: pending, approved, rejected, cancelled
