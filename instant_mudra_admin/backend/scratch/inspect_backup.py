import re

with open(r'D:\friendly_salary\friendly_salary_admin\backend\salary_backend.sql', 'r', encoding='utf-8', errors='ignore') as f:
    tables = []
    inserts = {}
    for line in f:
        if line.startswith('CREATE TABLE'):
            parts = line.split('`')
            if len(parts) >= 2:
                tables.append(parts[1])
        elif line.startswith('INSERT INTO'):
            parts = line.split('`')
            if len(parts) >= 2:
                tbl = parts[1]
                inserts[tbl] = inserts.get(tbl, 0) + 1

print('Tables count:', len(tables))
print('Tables with inserts count:', len(inserts))
for t, c in sorted(inserts.items()):
    print(f'  {t}: {c} insert lines')
