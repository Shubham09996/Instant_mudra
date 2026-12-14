import subprocess
import time
import sys

print("=== STEP 1: Dropping all tables & views in salary_backend ===")

query_cmd = [
    r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe",
    "-h", "friendlysalary.site",
    "-P", "3306",
    "-u", "salary_salary",
    "-p.qUPfZV_2M0J9Yx}",
    "--default-character-set=utf8mb4",
    "salary_backend",
    "-e", "SHOW FULL TABLES;"
]

proc = subprocess.run(query_cmd, capture_output=True, text=True)
if proc.returncode != 0:
    print("Failed to query tables:", proc.stderr)
    sys.exit(1)

lines = proc.stdout.strip().split("\n")
rows = [l.strip().split("\t") for l in lines[1:] if l.strip()]

drop_stmts = "SET FOREIGN_KEY_CHECKS = 0;\n"
for r in rows:
    name = r[0]
    ttype = r[1] if len(r) > 1 else 'BASE TABLE'
    if ttype == 'VIEW':
        drop_stmts += f"DROP VIEW IF EXISTS `{name}`;\n"
    else:
        drop_stmts += f"DROP TABLE IF EXISTS `{name}`;\n"
drop_stmts += "DROP VIEW IF EXISTS `bureau_reported_addresses`;\n"
drop_stmts += "DROP VIEW IF EXISTS `bureau_reported_phones`;\n"
drop_stmts += "SET FOREIGN_KEY_CHECKS = 1;\n"

drop_exec = [
    r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe",
    "-h", "friendlysalary.site",
    "-P", "3306",
    "-u", "salary_salary",
    "-p.qUPfZV_2M0J9Yx}",
    "--default-character-set=utf8mb4",
    "salary_backend"
]

p_drop = subprocess.run(drop_exec, input=drop_stmts, capture_output=True, text=True)
print("✓ Cleanup completed.")

print("\n=== STEP 2: Streaming 27.8MB salary_backend.sql with --force flag ===")
start = time.time()

import_cmd = [
    r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe",
    "-h", "friendlysalary.site",
    "-P", "3306",
    "-u", "salary_salary",
    "-p.qUPfZV_2M0J9Yx}",
    "--default-character-set=utf8mb4",
    "--max_allowed_packet=128M",
    "--force",
    "salary_backend"
]

sql_path = r"D:\friendly_salary\friendly_salary_admin\backend\salary_backend.sql"

with open(sql_path, "rb") as f:
    p_import = subprocess.run(import_cmd, stdin=f, capture_output=True, text=True)

elapsed = time.time() - start
print(f"Import command finished in {elapsed:.2f} seconds.")
print("Return code:", p_import.returncode)
if p_import.stderr:
    print("STDERR (sample):", p_import.stderr[:500])

print("\n=== STEP 3: Verifying Database Tables & Record Counts ===")
verify_cmd = [
    r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe",
    "-h", "friendlysalary.site",
    "-P", "3306",
    "-u", "salary_salary",
    "-p.qUPfZV_2M0J9Yx}",
    "--default-character-set=utf8mb4",
    "salary_backend",
    "-e", "SELECT COUNT(*) as total_panel_users FROM panel_users; SELECT COUNT(*) as total_leads FROM leads; SELECT COUNT(*) as total_users FROM users; SELECT id, name, role FROM panel_users WHERE name LIKE '%Palak%' OR id = 178;"
]
p_ver = subprocess.run(verify_cmd, capture_output=True, text=True)
print(p_ver.stdout)
