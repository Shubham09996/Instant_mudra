import subprocess

sql = '''
SELECT COUNT(*) as test_leads FROM leads WHERE lead_number LIKE 'LEAD-9900%';
SELECT COUNT(*) as total_leads FROM leads;
SELECT id, lead_number, name, status, created_at FROM leads ORDER BY id DESC LIMIT 5;
'''

cmd = [
    r'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe',
    '-h', 'friendlysalary.site',
    '-P', '3306',
    '-u', 'salary_salary',
    '-p.qUPfZV_2M0J9Yx}',
    '--default-character-set=utf8mb4',
    'salary_backend'
]

p = subprocess.run(cmd, input=sql, capture_output=True, text=True)
print(p.stdout)
