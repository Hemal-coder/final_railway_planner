class PlanExplainer:
    def explain_block(self, block: dict, scheduled_tasks: list, available_windows_count: int = 0) -> dict:
        depts = list(set(t.get('department') for t in scheduled_tasks))
        critical_count = sum(1 for t in scheduled_tasks if t.get('criticality') == 'critical')
        high_priority = sum(1 for t in scheduled_tasks if t.get('priority_score', 0) >= 70)
        
        reasons = []
        if len(scheduled_tasks) > 1:
            reasons.append(f"{len(scheduled_tasks)} compatible maintenance tasks grouped into one block")
        if critical_count > 0:
            reasons.append(f"{critical_count} critical task(s) included")
        if len(depts) > 1:
            reasons.append(f"Multi-department coordination achieved: {', '.join(depts)}")
        if high_priority > 0:
            reasons.append(f"{high_priority} high-priority tasks scheduled")
        reasons.append("No conflicting protected train movements in this window")
        reasons.append("Corridor availability confirmed")
        if available_windows_count > 0:
            reasons.append(f"Selected as best window from {available_windows_count} available options")
        
        constraints_satisfied = [
            "Corridor compatibility",
            "Task duration fits within block",
            "No train movement conflicts",
            "Resource constraints satisfied"
        ]
        if any(t.get('is_hard_deadline') for t in scheduled_tasks):
            constraints_satisfied.append("Hard deadline constraints satisfied")
        
        return {
            'block_code': block.get('block_code'),
            'summary': f"Coordinated block for {', '.join(depts)} department(s) with {len(scheduled_tasks)} task(s)",
            'reasons': reasons,
            'departments_coordinated': depts,
            'constraints_satisfied': constraints_satisfied,
            'expected_outcomes': {
                'tasks_completed': len(scheduled_tasks),
                'critical_resolved': critical_count,
                'departments_coordinated': len(depts),
                'estimated_duration_hours': block.get('duration_hours', 0)
            },
            'tasks_included': [
                {
                    'task_id': t.get('id'),
                    'task_code': t.get('task_code'),
                    'task_type': t.get('task_type'),
                    'department': t.get('department'),
                    'priority_score': t.get('priority_score'),
                    'criticality': t.get('criticality')
                } for t in scheduled_tasks
            ]
        }
    
    def explain_unscheduled(self, task: dict, reasons: list) -> dict:
        suggestions = []
        for reason in reasons:
            if 'corridor' in reason.lower():
                suggestions.append('Add block windows on the required corridor')
            elif 'duration' in reason.lower():
                suggestions.append('Add longer block windows that can accommodate task duration')
            elif 'train' in reason.lower():
                suggestions.append('Add block windows outside train movement times')
            elif 'deadline' in reason.lower():
                suggestions.append('Review and add earlier block windows')
        if not suggestions:
            suggestions.append('Review block window availability')
        return {
            'task_id': task.get('id'),
            'task_code': task.get('task_code'),
            'reasons_not_scheduled': reasons,
            'suggested_actions': list(set(suggestions))
        }
    
    def generate_run_explanation(self, run_result: dict) -> dict:
        scheduled = run_result.get('scheduled_tasks', [])
        blocks = run_result.get('optimized_blocks', [])
        unscheduled = run_result.get('unscheduled_tasks', [])
        multi_dept_blocks = [b for b in blocks if len(b.get('departments', [])) > 1]
        return {
            'status': run_result.get('status'),
            'disclaimer': run_result.get('disclaimer', ''),
            'total_tasks_scheduled': len(scheduled),
            'total_blocks_created': len(blocks),
            'unscheduled_count': len(unscheduled),
            'multi_department_blocks': len(multi_dept_blocks),
            'summary': f"Optimization {run_result.get('status')}: {len(scheduled)} tasks scheduled into {len(blocks)} blocks. {len(multi_dept_blocks)} blocks coordinate multiple departments."
        }
