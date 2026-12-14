import subprocess

sql = '''
SELECT id, lead_id, panel_name, user_name, action, new_status, remarks, created_at 
FROM panel_logs 
WHERE action = 'BULK_LEADS_DELETED' OR id IN (3986, 3976);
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
