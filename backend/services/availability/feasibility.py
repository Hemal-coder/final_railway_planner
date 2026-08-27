from datetime import time

class FeasibilityChecker:
    def __init__(self, conflict_detector=None):
        from services.conflict.detector import ConflictDetector
        self.conflict_detector = conflict_detector or ConflictDetector()
    
    def is_task_feasible_in_window(self, task: dict, window: dict, train_movements: list, goods_forecasts: list, teams: list) -> tuple[bool, list[str]]:
        reasons = []
        
        if task.get('corridor_id') and str(task.get('corridor_id')) != str(window.get('corridor_id')):
            reasons.append(f"Corridor mismatch: task on {task.get('corridor_id')}, window on {window.get('corridor_id')}")
        
        if task.get('estimated_duration_hours', 0) > window.get('duration_hours', 0):
            reasons.append(f"Task duration {task.get('estimated_duration_hours')}h exceeds window {window.get('duration_hours')}h")
        
        if not window.get('is_available', True):
            reasons.append('Window is not available')
        
        conflicts = self.conflict_detector.detect_train_block_conflicts([window], train_movements)
        if conflicts:
            reasons.append(f"{len(conflicts)} train movement conflict(s) in this window")
        
        high_goods = [gf for gf in goods_forecasts 
                      if str(gf.get('corridor_id')) == str(window.get('corridor_id'))
                      and str(gf.get('forecast_date')) == str(window.get('date'))
                      and gf.get('expected_movements', 0) > 5]
        
        return len(reasons) == 0, reasons
    
    def find_feasible_windows(self, task: dict, windows: list, train_movements: list, goods_forecasts: list, teams: list) -> list:
        results = []
        for window in windows:
            feasible, reasons = self.is_task_feasible_in_window(task, window, train_movements, goods_forecasts, teams)
            results.append({
                'window': window,
                'feasible': feasible,
                'reasons': reasons,
                'feasibility_score': 100 if feasible else 0
            })
        return [r for r in results if r['feasible']]
    
    def group_compatible_tasks(self, tasks: list, compatibility_rules: list = None, location_proximity_km: float = 10.0) -> list[list]:
        if not compatibility_rules:
            compatibility_rules = []
        
        incompatible_pairs = set()
        for rule in compatibility_rules:
            if rule.get('type') == 'incompatible':
                d1 = rule.get('dept1')
                d2 = rule.get('dept2')
                if d1 and d2:
                    incompatible_pairs.add((d1, d2))
                    incompatible_pairs.add((d2, d1))
        
        by_corridor = {}
        for task in tasks:
            cid = str(task.get('corridor_id', 'unknown'))
            if cid not in by_corridor:
                by_corridor[cid] = []
            by_corridor[cid].append(task)
        
        groups = []
        for corridor_tasks in by_corridor.values():
            used = [False] * len(corridor_tasks)
            for i, base_task in enumerate(corridor_tasks):
                if used[i]: continue
                group = [base_task]
                used[i] = True
                for j, candidate in enumerate(corridor_tasks):
                    if used[j] or i == j: continue
                    compatible = True
                    for existing in group:
                        pair = (existing.get('department'), candidate.get('department'))
                        if pair in incompatible_pairs:
                            compatible = False
                            break
                    if compatible and base_task.get('location_chainage_km') and candidate.get('location_chainage_km'):
                        dist = abs(base_task['location_chainage_km'] - candidate['location_chainage_km'])
                        if dist > location_proximity_km:
                            compatible = False
                    if compatible:
                        group.append(candidate)
                        used[j] = True
                groups.append(group)
        
        return groups
