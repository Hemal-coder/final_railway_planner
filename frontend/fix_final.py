import os

base = 'c:/Users/Raksh/OneDrive/New folder/persoalised career/railway-block-planner/frontend/src/pages'

def read_file(name):
    with open(os.path.join(base, name), 'r', encoding='utf-8') as f:
        return f.read()
        
def write_file(name, content):
    with open(os.path.join(base, name), 'w', encoding='utf-8') as f:
        f.write(content)

# GeneratedPlan.tsx
c = read_file('GeneratedPlan.tsx')
c = c.replace('user?.role === \'planner\'', 'user?.role === \'engineering_planner\'')
c = c.replace('run.metrics?.planned_blocks', '(run.metrics as any)?.planned_blocks')
c = c.replace('run.metrics?.tasks_scheduled', '(run.metrics as any)?.tasks_scheduled')
c = c.replace('run.metrics?.critical_resolved', '(run.metrics as any)?.critical_resolved')
c = c.replace('run.metrics?.utilization_pct?.toFixed(1)', '((run.metrics as any)?.utilization_pct as number)?.toFixed(1)')
c = c.replace('run.unscheduled_tasks?.length > 0', '(run.unscheduled_tasks?.length || 0) > 0')
write_file('GeneratedPlan.tsx', c)

# MonthlyCalendar.tsx
c = read_file('MonthlyCalendar.tsx')
c = c.replace('run?.metrics?.planned_blocks', '(run?.metrics as any)?.planned_blocks as React.ReactNode')
c = c.replace('run?.metrics?.tasks_scheduled', '(run?.metrics as any)?.tasks_scheduled as React.ReactNode')
write_file('MonthlyCalendar.tsx', c)

# WhatIfSimulator.tsx
c = read_file('WhatIfSimulator.tsx')
c = c.replace('JSON.stringify({ modifications: [] })', 'JSON.stringify([])')
write_file('WhatIfSimulator.tsx', c)

print('Final fixes applied')
