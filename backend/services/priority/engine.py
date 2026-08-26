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