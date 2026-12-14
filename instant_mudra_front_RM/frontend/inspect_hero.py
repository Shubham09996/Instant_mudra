server_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\routes-D0dT-HMj.js"
client_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\routes-CN_vWDNZ.js"

with open(server_path, 'r', encoding='utf-8') as f:
    s_code = f.read()

idx_hero = s_code.find('className: "hero-mint')
print("SERVER HERO:")
print(s_code[idx_hero:idx_hero+1500])

with open(client_path, 'r', encoding='utf-8') as f:
    c_code = f.read()

idx_c_hero = c_code.find('className:`hero-mint')
print("\nCLIENT HERO:")
print(c_code[idx_c_hero:idx_c_hero+1500])

