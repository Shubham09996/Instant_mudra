import re

with open(r'd:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\routes-D0dT-HMj.js', 'r', encoding='utf-8') as f:
    code = f.read()

idx = code.find('function Home()')
home_code = code[idx:]

# Find all jsx("section" or jsxs("section"
for m in re.finditer(r'jsxs?\("section",\s*\{([^\}]+)', home_code):
    print(m.group(1).strip())

