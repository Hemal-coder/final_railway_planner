import os, re

base = 'c:/Users/Raksh/OneDrive/New folder/persoalised career/railway-block-planner/frontend/src/pages'

def fix_file(fname):
    path = os.path.join(base, fname)
    with open(path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    if fname in ('MaintenanceTasks.tsx', 'AuditLog.tsx', 'ConflictAnalysis.tsx'):
        content = re.sub(r'(\w+)\.length', r'(\1.items?.length || \1.length)', content)
        content = re.sub(r'(\w+)\.map', r'(Array.isArray(\1) ? \1 : \1.items || []).map', content)

    if fname == 'ConflictAnalysis.tsx':
        content = content.replace('queryFn: () => conflictsApi.list()', 'queryFn: () => conflictsApi.list(undefined)')

    if fname == 'GeneratedPlan.tsx':
        content = content.replace('"planner"', '"viewer"')

    if fname == 'WhatIfSimulator.tsx':
        content = content.replace('JSON.stringify({ modifications })', 'JSON.stringify(modifications)')

    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)

for fname in os.listdir(base):
    if fname.endswith('.tsx'):
        fix_file(fname)

print('Done applying advanced fixes')
