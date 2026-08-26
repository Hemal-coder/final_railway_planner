from datetime import date, time
from typing import Any

class WhatIfSimulator:
    def apply_modification(self, base_inputs: dict, modification: dict) -> dict:
        import copy
        modified = copy.deepcopy(base_inputs)
        mod_type = modification.get('type')
        params = modification.get('parameters', {})
        
        if mod_type == 'add_train_movement':
            modified.setdefault('train_movements', []).append(params)
        
        elif mod_type == 'remove_block_window':
            window_id = params.get('window_id')
            modified['windows'] = [w for w in modified.get('windows', []) 
                                    if str(w.get('id')) != str(window_id)]
        
        elif mod_type == 'add_maintenance_task':
            import uuid
            new_task = params.copy()
            new_task.setdefault('id', str(uuid.uuid4()))
            new_task.setdefault('status', 'pending')
            modified.setdefault('tasks', []).append(new_task)
        
        elif mod_type == 'change_task_priority':
            task_id = params.get('task_id')
            new_score = params.get('new_priority_score')
            for task in modified.get('tasks', []):
                if str(task.get('id')) == str(task_id):
                    task['priority_score'] = new_score
                    break
        
        elif mod_type == 'change_deadline':
            task_id = params.get('task_id')
            for task in modified.get('tasks', []):
                if str(task.get('id')) == str(task_id):
                    task['due_date'] = params.get('new_due_date')
                    task['is_hard_deadline'] = params.get('is_hard', False)
                    break
        
        elif mod_type == 'change_objective_weights':
            modified.setdefault('config', {})['soft_weights'] = params
        
        return modified
    
    def detect_impact(self, original_result: dict, modified_result: dict) -> dict:
        orig_scheduled = {st.get('task_id') for st in original_result.get('scheduled_tasks', [])}
        mod_scheduled = {st.get('task_id') for st in modified_result.get('scheduled_tasks', [])}
        
        newly_scheduled = mod_scheduled - orig_scheduled
        dropped = orig_scheduled - mod_scheduled
        
        orig_blocks = len(original_result.get('optimized_blocks', []))
        mod_blocks = len(modified_result.get('optimized_blocks', []))
        
        return {
            'tasks_newly_scheduled': list(newly_scheduled),
            'tasks_dropped': list(dropped),
            'blocks_before': orig_blocks,
            'blocks_after': mod_blocks,
            'blocks_change': mod_blocks - orig_blocks,
            'tasks_scheduled_before': len(orig_scheduled),
            'tasks_scheduled_after': len(mod_scheduled),
            'net_task_change': len(mod_scheduled) - len(orig_scheduled),
            'summary': f"Impact: {len(mod_scheduled) - len(orig_scheduled):+d} tasks, {mod_blocks - orig_blocks:+d} blocks"
        }
