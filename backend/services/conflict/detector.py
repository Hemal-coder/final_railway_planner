from datetime import datetime, time, date

class ConflictDetector:
    def time_ranges_overlap(self, start1: time, end1: time, start2: time, end2: time) -> bool:
        def to_min(t): return t.hour * 60 + t.minute
        s1, e1 = to_min(start1), to_min(end1)
        s2, e2 = to_min(start2), to_min(end2)
        if e1 < s1: e1 += 24*60
        if e2 < s2: e2 += 24*60
        return s1 < e2 and s2 < e1
    
    def detect_train_block_conflicts(self, proposed_blocks: list, train_movements: list) -> list:
        conflicts = []
        for block in proposed_blocks:
            for tm in train_movements:
                if str(tm.get('corridor_id')) == str(block.get('corridor_id')):
                    if str(tm.get('movement_date')) == str(block.get('date')):
                        overlaps = self.time_ranges_overlap(
                            block.get('window_start'), block.get('window_end'),
                            tm.get('scheduled_departure'), tm.get('scheduled_arrival')
                        )
                        if overlaps:
                            conflicts.append({
                                'conflict_type': 'train_block',
                                'severity': 'critical',
                                'description': f"Block on corridor {block.get('corridor_id')} at {block.get('window_start')}-{block.get('window_end')} conflicts with train movement {tm.get('train_number', 'UNKNOWN')} at {tm.get('scheduled_departure')}-{tm.get('scheduled_arrival')}",
                                'block': block,
                                'train_movement': tm,
                                'suggested_resolution': 'Reschedule block to a time outside train movement window'
                            })
        return conflicts
    
    def detect_resource_conflicts(self, scheduled_tasks: list, teams: list) -> list:
        conflicts = []
        team_tasks = {}
        for task in scheduled_tasks:
            team_id = task.get('assigned_team_id')
            if team_id:
                if team_id not in team_tasks:
                    team_tasks[team_id] = []
                team_tasks[team_id].append(task)
        for team_id, tasks in team_tasks.items():
            for i, t1 in enumerate(tasks):
                for t2 in tasks[i+1:]:
                    if t1.get('block_date') == t2.get('block_date'):
                        overlap = self.time_ranges_overlap(
                            t1.get('block_start'), t1.get('block_end'),
                            t2.get('block_start'), t2.get('block_end')
                        )
                        if overlap:
                            conflicts.append({
                                'conflict_type': 'resource',
                                'severity': 'high',
                                'description': f'Team {team_id} has overlapping task assignments',
                                'suggested_resolution': 'Assign different team or reschedule'
                            })
        return conflicts
    
    def detect_deadline_conflicts(self, tasks: list, scheduled_tasks: list) -> list:
        conflicts = []
        scheduled_task_ids = {st.get('maintenance_task_id') for st in scheduled_tasks}
        for task in tasks:
            if task.get('is_hard_deadline') and task.get('due_date'):
                if task.get('id') not in scheduled_task_ids:
                    conflicts.append({
                        'conflict_type': 'deadline',
                        'severity': 'critical' if task.get('criticality') == 'critical' else 'high',
                        'description': f"Task {task.get('task_code')} has hard deadline {task.get('due_date')} but could not be scheduled",
                        'maintenance_task_id': task.get('id'),
                        'suggested_resolution': 'Add more block windows or extend availability window'
                    })
        return conflicts
    
    def get_conflict_summary(self, conflicts: list) -> dict:
        by_type = {}
        by_severity = {'critical': 0, 'high': 0, 'medium': 0, 'low': 0}
        for c in conflicts:
            ct = c.get('conflict_type', 'unknown')
            by_type[ct] = by_type.get(ct, 0) + 1
            sev = c.get('severity', 'medium')
            by_severity[sev] = by_severity.get(sev, 0) + 1
        return {'total': len(conflicts), 'by_type': by_type, 'by_severity': by_severity}
