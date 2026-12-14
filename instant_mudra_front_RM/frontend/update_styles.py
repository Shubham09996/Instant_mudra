import re

css_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\styles-BXUek3EF.css"

with open(css_path, 'r', encoding='utf-8') as f:
    css = f.read()

# Replace the root tokens block
old_root_pattern = r'--background:\s*oklch\([^)]+\);\s*--foreground:\s*oklch\([^)]+\);\s*--card:\s*oklch\([^)]+\);\s*--card-foreground:\s*oklch\([^)]+\);\s*--popover:\s*oklch\([^)]+\);\s*--popover-foreground:\s*oklch\([^)]+\);\s*--primary:\s*oklch\([^)]+\);\s*--primary-foreground:\s*oklch\([^)]+\);\s*--secondary:\s*oklch\([^)]+\);\s*--secondary-foreground:\s*oklch\([^)]+\);\s*--muted:\s*oklch\([^)]+\);\s*--muted-foreground:\s*oklch\([^)]+\);\s*--accent:\s*oklch\([^)]+\);\s*--accent-foreground:\s*oklch\([^)]+\);\s*--destructive:\s*oklch\([^)]+\);\s*--destructive-foreground:\s*oklch\([^)]+\);\s*--border:\s*oklch\([^)]+\);\s*--input:\s*oklch\([^)]+\);\s*--ring:\s*oklch\([^)]+\);\s*--ink:\s*oklch\([^)]+\);\s*--marigold:\s*oklch\([^)]+\);\s*--marigold-foreground:\s*oklch\([^)]+\);\s*--henna:\s*oklch\([^)]+\);\s*--peacock:\s*oklch\([^)]+\);\s*--peacock-foreground:\s*oklch\([^)]+\);\s*--sand:\s*oklch\([^)]+\);'

new_root_tokens = '''--background: #ffffff;
  --foreground: #0f172a;
  --card: #ffffff;
  --card-foreground: #0f172a;
  --popover: #ffffff;
  --popover-foreground: #0f172a;
  --primary: #0d9488;
  --primary-foreground: #ffffff;
  --secondary: #f0fdfa;
  --secondary-foreground: #042f2e;
  --muted: #f8fafc;
  --muted-foreground: #64748b;
  --accent: #ccfbf1;
  --accent-foreground: #0f766e;
  --destructive: #ef4444;
  --destructive-foreground: #ffffff;
  --border: #e2e8f0;
  --input: #e2e8f0;
  --ring: #0d9488;
  --ink: #0f172a;
  --marigold: #d97706;
  --marigold-foreground: #ffffff;
  --henna: #0d9488;
  --peacock: #0f766e;
  --peacock-foreground: #ffffff;
  --sand: #f8fafc;'''

css_new = re.sub(old_root_pattern, new_root_tokens, css)

# Append custom high-end fintech overrides to end of CSS
custom_overrides = '''

/* === NEXT-LEVEL FINTECH UI ENHANCEMENTS === */
body {
  background-color: #ffffff !important;
  color: #0f172a !important;
  font-feature-settings: "cv02", "cv03", "cv04", "cv11";
  -webkit-font-smoothing: antialiased;
}

.hero-mint {
  background: radial-gradient(circle at 85% 15%, rgba(13, 148, 136, 0.08) 0%, transparent 55%), radial-gradient(circle at 10% 85%, rgba(16, 185, 129, 0.05) 0%, transparent 50%), linear-gradient(180deg, #ffffff 0%, #f8fafc 100%) !important;
}

.stats-band {
  background: #ffffff !important;
  border-top: 1px solid #e2e8f0 !important;
  border-bottom: 1px solid #e2e8f0 !important;
  box-shadow: 0 4px 20px -5px rgba(15, 23, 42, 0.03) !important;
}

.stats-item p:first-child {
  color: #0d9488 !important;
  font-weight: 800 !important;
}

.card-lift {
  border-radius: 1.25rem !important;
  background: #ffffff !important;
  border: 1px solid #e2e8f0 !important;
  box-shadow: 0 4px 20px -2px rgba(15, 23, 42, 0.04) !important;
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1) !important;
}

.card-lift:hover {
  transform: translateY(-5px) !important;
  border-color: rgba(13, 148, 136, 0.4) !important;
  box-shadow: 0 20px 40px -12px rgba(13, 148, 136, 0.15) !important;
}

.btn-saffron {
  background: linear-gradient(135deg, #0d9488 0%, #0b554a 100%) !important;
  color: #ffffff !important;
  border-radius: 9999px !important;
  box-shadow: 0 8px 25px -4px rgba(13, 148, 136, 0.35) !important;
  font-weight: 700 !important;
  padding: 0.85rem 1.75rem !important;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1) !important;
  border: 1px solid rgba(255, 255, 255, 0.15) !important;
}

.btn-saffron:hover {
  background: linear-gradient(135deg, #0f766e 0%, #042f2e 100%) !important;
  transform: translateY(-2px) !important;
  box-shadow: 0 14px 30px -5px rgba(13, 148, 136, 0.45) !important;
}

.bg-secondary {
  background-color: #f8fafc !important;
}

.bg-sand {
  background-color: #ffffff !important;
}

.faq-surface {
  background-color: #f8fafc !important;
}

.section-kicker {
  letter-spacing: 0.12em !important;
  font-weight: 800 !important;
  font-size: 0.75rem !important;
  color: #0d9488 !important;
  text-transform: uppercase !important;
}

/* Luxury card glassmorphism */
.luxury-glass-card {
  background: linear-gradient(135deg, rgba(4, 47, 46, 0.95) 0%, rgba(6, 78, 59, 0.95) 50%, rgba(2, 44, 34, 0.98) 100%);
  backdrop-filter: blur(20px);
  border: 1px solid rgba(45, 212, 191, 0.25);
  box-shadow: 0 25px 60px -15px rgba(4, 47, 46, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.15);
  border-radius: 1.5rem;
}
'''

if '/* === NEXT-LEVEL FINTECH UI ENHANCEMENTS === */' not in css_new:
    css_new += custom_overrides

with open(css_path, 'w', encoding='utf-8') as f:
    f.write(css_new)

print("styles-BXUek3EF.css updated successfully with Next-Level Fintech tokens!")

