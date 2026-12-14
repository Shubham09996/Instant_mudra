import subprocess

sql = '''
INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks, details, ip_address, created_at)
VALUES (0, 1, 'ADMIN', 'Super Admin', 'BULK_LEADS_DELETED', 'BULK_PURGE', 'DELETED', 'Admin Super Admin bulk-deleted 20 customer leads from database and purged all associated records.', '{"action":"BULK_LEADS_DELETED","customer_name":"Batch Purge (20 Leads)","customer_mobile":"20 Leads"}', '127.0.0.1', NOW());

SELECT id, lead_id, user_name, action, new_status, remarks, created_at 
FROM panel_logs 
ORDER BY id DESC LIMIT 2;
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
print('STDOUT:\n', p.stdout)
if p.stderr and "Warning" not in p.stderr:
    print('STDERR:\n', p.stderr)
