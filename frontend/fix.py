import os, re
base = 'c:/Users/Raksh/OneDrive/New folder/persoalised career/railway-block-planner/frontend/src/pages'

for fname in os.listdir(base):
    if fname.endswith('.tsx'):
        path = os.path.join(base, fname)
        with open(path, 'r', encoding='utf-8') as f:
            content = f.read()
            
        if 'import React' not in content:
            content = "import React from 'react';\n" + content
            
        # Fix queryFn with no arguments
        content = re.sub(r'queryFn:\s*(\w+Api\.\w+),', r'queryFn: () => \1(),', content)
        content = content.replace('() => () =>', '() =>')
        
        with open(path, 'w', encoding='utf-8') as f:
            f.write(content)
