import subprocess

sql = '''
DELETE FROM panel_logs WHERE id IN (3986, 3976) OR action = 'BULK_LEADS_DELETED';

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
print("STDOUT:\n", p.stdout)
if p.stderr and "Warning" not in p.stderr:
    print("STDERR:\n", p.stderr)
