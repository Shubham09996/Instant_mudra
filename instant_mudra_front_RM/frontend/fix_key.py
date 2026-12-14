server_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\rates-terms-2QQbbHVm.js"
client_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\rates-terms-D6iY31aw.js"

with open(server_path, 'r', encoding='utf-8') as f:
    s = f.read()

# Replace jsxs("article", { key: idx, ... }) with jsxs("article", { ... }, idx)
s = s.replace('jsxs("article", {\n                    key: idx,', 'jsxs("article", {')
s = s.replace('})                ))', '}, idx)                ))')
s = s.replace('jsxs("article", {\n                    key: idx,', 'jsxs("article", {')
s = s.replace('})                ))', '}, idx)                ))')

with open(server_path, 'w', encoding='utf-8') as f:
    f.write(s)

with open(client_path, 'r', encoding='utf-8') as f:
    c = f.read()

c = c.replace('jsxs("article", {\n                    key: idx,', 'jsxs("article", {')
c = c.replace('})                ))', '}, idx)                ))')
c = c.replace('jsxs("article", {\n                    key: idx,', 'jsxs("article", {')
c = c.replace('})                ))', '}, idx)                ))')

with open(client_path, 'w', encoding='utf-8') as f:
    f.write(c)

print("Key prop signature updated!")

