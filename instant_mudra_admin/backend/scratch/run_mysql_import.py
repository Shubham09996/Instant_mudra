import subprocess
import time

print("Starting direct native MySQL import of 27.8MB salary_backend.sql...")
start = time.time()

cmd = [
    r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe",
    "-h", "friendlysalary.site",
    "-P", "3306",
    "-u", "salary_salary",
    "-p.qUPfZV_2M0J9Yx}",
    "--default-character-set=utf8mb4",
    "--max_allowed_packet=64M",
    "salary_backend"
]

sql_path = r"D:\friendly_salary\friendly_salary_admin\backend\salary_backend.sql"

with open(sql_path, "rb") as f:
    proc = subprocess.run(cmd, stdin=f, capture_output=True, text=True)

elapsed = time.time() - start
print(f"Import process finished in {elapsed:.2f} seconds.")
print("Return code:", proc.returncode)
if proc.stdout:
    print("STDOUT:", proc.stdout[:1000])
if proc.stderr:
    print("STDERR:", proc.stderr[:1000])

if proc.returncode == 0:
    print("✓ Full 27.8MB SQL file imported successfully!")
else:
    print("✗ Import failed with code", proc.returncode)
