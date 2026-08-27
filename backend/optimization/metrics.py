class MetricsCalculator:
    DISCLAIMER = "Prototype asset availability calculation — not official Indian Railways methodology"
    
    def calculate_asset_availability(self, total_hours: float, block_hours: float) -> float:
        if total_hours <= 0: return 1.0
        return max(0.0, (total_hours - block_hours) / total_hours)
    
    def calculate_block_utilization(self, scheduled_tasks: list, blocks: list) -> float:
        if not blocks: return 0.0
        total_block_hours = sum(b.get('duration_hours', 0) for b in blocks)
        productive_hours = sum(t.get('estimated_duration_hours', 0) for t in scheduled_tasks)
        return min(1.0, productive_hours / total_block_hours) if total_block_hours > 0 else 0.0
    
    def calculate_before_metrics(self, tasks: list, block_requests: list, train_movements: list) -> dict:
        total_blocks = len(block_requests)
        dept_blocks = {}
        for br in block_requests:
            dept = br.get('department', 'unknown')
            dept_blocks[dept] = dept_blocks.get(dept, 0) + 1
        
        total_block_hours = sum(
            (br.get('requested_end_hour', 0) - br.get('requested_start_hour', 0))
            for br in block_requests
        ) if block_requests else 0
        
        pending_tasks = [t for t in tasks if t.get('status') == 'pending']
        critical_unresolved = sum(1 for t in pending_tasks if t.get('criticality') == 'critical')
        overdue = sum(1 for t in tasks if t.get('overdue_days', 0) > 0)
        
        single_dept_blocks = total_blocks
        
        return {
            'total_blocks': total_blocks,
            'total_block_hours': round(total_block_hours, 2),
            'tasks_scheduled': len(tasks) - len(pending_tasks),
            'critical_tasks_unresolved': critical_unresolved,
            'overdue_tasks': overdue,
            'multi_dept_blocks': 0,
            'single_dept_blocks': single_dept_blocks,
            'avg_tasks_per_block': (len(tasks) / total_blocks) if total_blocks > 0 else 0,
            'coordination_score': 0.0,
            'asset_availability_pct': 85.0,
            'disclaimer': self.DISCLAIMER
        }
    
    def calculate_after_metrics(self, scheduled_tasks: list, blocks: list, all_tasks: list) -> dict:
        if not blocks:
            return {'total_blocks': 0, 'total_block_hours': 0, 'tasks_scheduled': 0,
                    'critical_tasks_resolved': 0, 'multi_dept_blocks': 0}
        
        total_block_hours = sum(b.get('duration_hours', 0) for b in blocks)
        multi_dept = [b for b in blocks if len(b.get('departments', [])) > 1]
        critical_resolved = sum(
            1 for st in scheduled_tasks
            for t in all_tasks
            if t.get('id') == st.get('maintenance_task_id') and t.get('criticality') == 'critical'
        )
        
        coord_score = len(multi_dept) / len(blocks) if blocks else 0.0
        
        return {
            'total_blocks': len(blocks),
            'total_block_hours': round(total_block_hours, 2),
            'tasks_scheduled': len(scheduled_tasks),
            'critical_tasks_resolved': critical_resolved,
            'multi_dept_blocks': len(multi_dept),
            'single_dept_blocks': len(blocks) - len(multi_dept),
            'avg_tasks_per_block': round(len(scheduled_tasks) / len(blocks), 2) if blocks else 0,
            'coordination_score': round(coord_score, 3),
            'block_utilization': round(self.calculate_block_utilization(scheduled_tasks, blocks), 3),
            'disclaimer': self.DISCLAIMER
        }
    
    def compare_plans(self, before: dict, after: dict) -> dict:
        metrics_to_compare = [
            ('total_blocks', 'Total Blocks', False),
            ('total_block_hours', 'Total Block Hours', False),
            ('tasks_scheduled', 'Tasks Scheduled', True),
            ('critical_tasks_resolved', 'Critical Tasks Resolved', True),
            ('multi_dept_blocks', 'Multi-Dept Coordination Blocks', True),
            ('coordination_score', 'Coordination Score', True),
        ]
        
        comparison = {}
        for key, label, higher_is_better in metrics_to_compare:
            bv = before.get(key, 0)
            av = after.get(key, 0)
            if bv == 0:
                pct = None
            else:
                pct = round(((av - bv) / abs(bv)) * 100, 2)
            improved = (av > bv) if higher_is_better else (av < bv)
            comparison[key] = {
                'label': label,
                'before': bv,
                'after': av,
                'change': round(av - bv, 2),
                'pct_change': pct,
                'improved': improved,
                'higher_is_better': higher_is_better
            }
        
        comparison['_disclaimer'] = self.DISCLAIMER
        return comparison
