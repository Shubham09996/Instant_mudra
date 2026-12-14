import subprocess
import time

names = [
    "AARAV SHARMA", "VIVAAN PATEL", "ADITYA VERMA", "VIHAAN REDDY", "ARJUN NAIR",
    "SAI KRISHNA", "REYNA JAIN", "ANANYA IYER", "DIYA MUKHERJEE", "ISHAN GUPTA",
    "KABIR MEHTA", "MYRA CHATTERJEE", "AARYA DESHMUKH", "ROHIT JOSHI", "TANVI CHAUHAN",
    "SNEHA BHATIA", "KUNAL MALHOTRA", "POOJA KULKARNI", "NEHA KAPOOR", "RAHUL AGRAWAL",
    "PRIYA SUNDARAM"
]

ts = int(time.time()) % 100000

sql_stmts = []

for i, name in enumerate(names, start=1):
    idx_str = f"{i:02d}"
    mobile = f"9810{ts % 1000:03d}{i:03d}"
    email = f"test.lead_{ts}_{idx_str}@friendlysalary.site"
    pan = f"TST{ts % 1000:03d}{i:03d}A"
    lead_num = f"LEAD-T{ts}-{idx_str}"
    app_num = f"APP-T{ts}-{idx_str}"
    req_amount = 20000 + (i * 1500)
    salary = 40000 + (i * 2000)

    # Insert user & lead
    sql_stmts.append(f"""
    INSERT INTO users (
        name, first_name, last_name, mobile_number, email, phone, pan_number, 
        monthly_income, employer_name, city, state, pincode, status, created_at, updated_at
    ) VALUES (
        '{name}', '{name.split()[0]}', '{name.split()[-1]}', '{mobile}', '{email}', '{mobile}', '{pan}',
        {salary}, 'Friendly Salary Testing Corp', 'Noida', 'Uttar Pradesh', '201301', 'ACTIVE', NOW(), NOW()
    );
    SET @uid = LAST_INSERT_ID();

    INSERT INTO leads (
        lead_number, application_no, lead_reference_no, user_id, name, mobile, email, pan_number,
        monthly_income, source, requested_amount, loan_purpose, status, current_stage, branch_id,
        work_address, work_city, work_state, work_pincode, created_at, updated_at
    ) VALUES (
        '{lead_num}', '{app_num}', 'REF-{lead_num}', @uid, '{name}', '{mobile}', '{email}', '{pan}',
        {salary}, 'Website', {req_amount}, 'Personal Loan', 'NEW_LEAD', 'TELECALLER', 1,
        'Sector 62', 'Noida', 'Uttar Pradesh', '201301', NOW(), NOW()
    );
    """)

full_sql = "START TRANSACTION;\n" + "\n".join(sql_stmts) + "\nCOMMIT;\n"

full_sql += f"""
SELECT id, lead_number, user_id, name, mobile, status, created_at 
FROM leads 
WHERE lead_number LIKE 'LEAD-T{ts}-%' 
ORDER BY id DESC;
"""

cmd = [
    r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe",
    "-h", "friendlysalary.site",
    "-P", "3306",
    "-u", "salary_salary",
    "-p.qUPfZV_2M0J9Yx}",
    "--default-character-set=utf8mb4",
    "salary_backend"
]

p = subprocess.run(cmd, input=full_sql, capture_output=True, text=True)
print("STDOUT:\n", p.stdout)
print("STDERR:\n", p.stderr)
