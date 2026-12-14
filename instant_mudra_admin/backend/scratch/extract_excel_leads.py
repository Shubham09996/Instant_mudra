import openpyxl
import json
import os

all_leads = []

# 1. Read November_9_10_11_Lead_Data.xlsx
excel1 = r"C:\Users\shubh\Downloads\November_9_10_11_Lead_Data.xlsx"
if os.path.exists(excel1):
    wb = openpyxl.load_workbook(excel1, read_only=True)
    sheet = wb['All_3_Days']
    rows = list(sheet.iter_rows(values_only=True))
    headers = [str(h).strip() if h else '' for h in rows[0]]
    for r in rows[1:]:
        lead_dict = dict(zip(headers, r))
        all_leads.append(lead_dict)
    print(f"Loaded {len(rows)-1} leads from November_9_10_11_Lead_Data.xlsx")

# 2. Read 250_disbursed_and_250_processing_loans.xlsx
excel2 = r"C:\Users\shubh\Downloads\250_disbursed_and_250_processing_loans.xlsx"
if os.path.exists(excel2):
    wb2 = openpyxl.load_workbook(excel2, read_only=True)
    for sname in wb2.sheetnames:
        sheet2 = wb2[sname]
        rows2 = list(sheet2.iter_rows(values_only=True))
        if len(rows2) > 1:
            headers2 = [str(h).strip() if h else '' for h in rows2[0]]
            for r in rows2[1:]:
                lead_dict = dict(zip(headers2, r))
                all_leads.append(lead_dict)
            print(f"Loaded {len(rows2)-1} leads from sheet {sname}")

out_path = r"D:\friendly_salary\friendly_salary_admin\backend\scratch\extracted_leads.json"
with open(out_path, 'w', encoding='utf-8') as f:
    json.dump(all_leads, f, default=str)

print(f"Total extracted leads: {len(all_leads)} written to {out_path}")
