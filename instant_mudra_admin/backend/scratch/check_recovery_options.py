import subprocess

def run_query(sql):
    cmd = [
        r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe",
        "-h", "friendlysalary.site",
        "-P", "3306",
        "-u", "salary_salary",
        "-p.qUPfZV_2M0J9Yx}",
        "salary_backend",
        "-e", sql
    ]
    p = subprocess.run(cmd, capture_output=True, text=True)
    return p.stdout, p.stderr

stdout, stderr = run_query("SHOW BINARY LOGS;")
print("BINARY LOGS:")
print(stdout)
if stderr and "Warning" not in stderr:
    print("ERR:", stderr)

stdout2, stderr2 = run_query("SHOW MASTER STATUS;")
print("MASTER STATUS:")
print(stdout2)
if stderr2 and "Warning" not in stderr2:
    print("ERR2:", stderr2)
