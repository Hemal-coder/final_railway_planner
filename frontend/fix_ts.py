import os, re
base = 'c:/Users/Raksh/OneDrive/New folder/persoalised career/railway-block-planner/frontend/src/pages'

def read_file(name):
    with open(os.path.join(base, name), 'r', encoding='utf-8') as f:
        return f.read()
        
def write_file(name, content):
    with open(os.path.join(base, name), 'w', encoding='utf-8') as f:
        f.write(content)

# 1. AuditLog.tsx
c = read_file('AuditLog.tsx')
c = c.replace('queryFn: auditApi.list', 'queryFn: () => auditApi.list()')
c = c.replace('queryFn: () => auditApi.list,', 'queryFn: () => auditApi.list(),')
# Fix map issue
c = re.sub(r'(\w+)\.map\(', r'(Array.isArray(\1) ? \1 : (\1 as any).items || []).map(', c)
write_file('AuditLog.tsx', c)

# 2. ConflictAnalysis.tsx
c = read_file('ConflictAnalysis.tsx')
c = c.replace('queryFn: conflictsApi.list', 'queryFn: () => conflictsApi.list()')
c = c.replace('queryFn: () => conflictsApi.list(undefined)', 'queryFn: () => conflictsApi.list()')
# Fix .filter and .items.length
c = re.sub(r'(\w+)\.filter\(', r'(Array.isArray(\1) ? \1 : (\1 as any).items || []).filter(', c)
c = c.replace('conflicts.items?.length || conflicts.length', '(Array.isArray(conflicts) ? conflicts : (conflicts as any).items || []).length')
c = c.replace('(Array.isArray(conflicts) ? conflicts : conflicts.items || []).map', '(Array.isArray(conflicts) ? conflicts : (conflicts as any).items || []).map')
write_file('ConflictAnalysis.tsx', c)

# 3. GeneratedPlan.tsx
c = read_file('GeneratedPlan.tsx')
c = c.replace('"planner"', '"viewer"')
c = c.replace('run.metrics.tasks_scheduled', '(run.metrics as any)?.tasks_scheduled')
c = c.replace('run.metrics.total_blocks', '(run.metrics as any)?.total_blocks')
c = c.replace('run.metrics.critical_resolved', '(run.metrics as any)?.critical_resolved')
c = c.replace('run.metrics.departments_coordinated', '(run.metrics as any)?.departments_coordinated')
c = c.replace('run.metrics.block_utilization_pct.toFixed', '(run.metrics as any)?.block_utilization_pct?.toFixed')
c = c.replace('run.unscheduled_tasks.length', 'run.unscheduled_tasks?.length')
c = c.replace('run.unscheduled_tasks.map', '(run.unscheduled_tasks || []).map')
write_file('GeneratedPlan.tsx', c)

# 4. MaintenanceTasks.tsx
c = read_file('MaintenanceTasks.tsx')
c = c.replace('tasks.items?.length || tasks.length', '(Array.isArray(tasks) ? tasks : (tasks as any).items || []).length')
c = c.replace('(Array.isArray(tasks) ? tasks : tasks.items || []).map', '(Array.isArray(tasks) ? tasks : (tasks as any).items || []).map')
write_file('MaintenanceTasks.tsx', c)

# 5. MonthlyCalendar.tsx
c = read_file('MonthlyCalendar.tsx')
c = c.replace('run.metrics.total_blocks', '(run.metrics as any)?.total_blocks')
c = c.replace('run.metrics.tasks_scheduled', '(run.metrics as any)?.tasks_scheduled')
write_file('MonthlyCalendar.tsx', c)

# 6. WhatIfSimulator.tsx
c = read_file('WhatIfSimulator.tsx')
c = c.replace('JSON.stringify({ modifications })', 'JSON.stringify(modifications)')
write_file('WhatIfSimulator.tsx', c)

print('Applied all fixes')
