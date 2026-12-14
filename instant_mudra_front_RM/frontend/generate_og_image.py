import os
import math
from PIL import Image, ImageDraw, ImageFont, ImageFilter

base_dir = r"d:\friendly_salary\friendly_salary_front_RM"

# Dimensions
WIDTH = 1200
HEIGHT = 630

# Colors
BG_DARK = (4, 47, 46)        # #042f2e
BG_MID = (6, 78, 67)         # #064e43
TEAL_ACCENT = (13, 148, 136) # #0d9488
EMERALD_BRIGHT = (52, 211, 153) # #34d399
GOLD_ACCENT = (245, 158, 11) # #f59e0b
WHITE = (255, 255, 255)
WHITE_MUTED = (226, 232, 240)
CARD_BG = (15, 23, 42)

# Create base canvas with smooth horizontal/radial gradient
img = Image.new("RGBA", (WIDTH, HEIGHT), BG_DARK)
draw = ImageDraw.Draw(img)

# Render background gradient
for y in range(HEIGHT):
    factor = y / HEIGHT
    r = int(BG_DARK[0] * (1 - factor) + BG_MID[0] * factor)
    g = int(BG_DARK[1] * (1 - factor) + BG_MID[1] * factor)
    b = int(BG_DARK[2] * (1 - factor) + BG_MID[2] * factor)
    draw.line([(0, y), (WIDTH, y)], fill=(r, g, b, 255))

# Add glowing radial orbs for depth
orb = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
orb_draw = ImageDraw.Draw(orb)
orb_draw.ellipse([800, -100, 1300, 400], fill=(13, 148, 136, 60))
orb_draw.ellipse([-100, 350, 500, 800], fill=(6, 95, 70, 70))
orb = orb.filter(ImageFilter.GaussianBlur(80))
img = Image.alpha_composite(img, orb)
draw = ImageDraw.Draw(img)

# Subtle decorative grid dots
for gx in range(60, 680, 40):
    for gy in range(60, 560, 40):
        draw.ellipse([gx, gy, gx + 2, gy + 2], fill=(255, 255, 255, 30))

# Load fonts
font_title = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 52)
font_sub = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 26)
font_body = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 20)
font_tag = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 15)
font_footer = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 16)

# 1. Top Logo Pill
logo_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\friendly-salary-logo.png")
if os.path.exists(logo_path):
    logo_img = Image.open(logo_path).convert("RGBA")
    # Resize logo proportionally
    logo_h = 44
    logo_w = int(logo_img.width * (logo_h / logo_img.height))
    logo_resized = logo_img.resize((logo_w, logo_h), Image.Resampling.LANCZOS)
    
    # White container for logo
    pill_w = logo_w + 32
    pill_h = logo_h + 16
    pill_box = [60, 60, 60 + pill_w, 60 + pill_h]
    draw.rounded_rectangle(pill_box, radius=14, fill=(255, 255, 255, 245))
    img.paste(logo_resized, (76, 68), logo_resized)
    draw = ImageDraw.Draw(img)

# Top Status Pill
status_text = "● RBI-REGISTERED NBFC PARTNERS"
status_box = [pill_box[2] + 20, 68, pill_box[2] + 340, 112]
draw.rounded_rectangle(status_box, radius=12, fill=(6, 95, 70, 180), outline=(52, 211, 153, 100), width=1)
draw.text((status_box[0] + 16, status_box[1] + 10), status_text, font=font_tag, fill=EMERALD_BRIGHT)

# 2. Main Headline
headline_y = 170
draw.text((60, headline_y), "Instant Personal Loans", font=font_title, fill=WHITE)
draw.text((60, headline_y + 60), "Made Friendly & Fast", font=font_title, fill=EMERALD_BRIGHT)

# 3. Value Proposition / Subheadline
draw.text((60, headline_y + 130), "Borrow ₹10,000 to ₹2,00,000 in just 10 minutes", font=font_sub, fill=GOLD_ACCENT)
draw.text((60, headline_y + 172), "100% paperless digital lending designed for salaried professionals.", font=font_body, fill=WHITE_MUTED)

# 4. Feature Badges (3 badges)
badges = [
    ("⚡ 10-Min Fast Disbursal"),
    ("📄 Paperless Aadhaar e-KYC"),
    ("🛡️ Bank-Grade 256-Bit Security")
]

badge_x = 60
badge_y = headline_y + 225
for b_text in badges:
    bbox = font_tag.getbbox(b_text)
    bw = (bbox[2] - bbox[0]) + 28
    bh = 38
    draw.rounded_rectangle([badge_x, badge_y, badge_x + bw, badge_y + bh], radius=10, fill=(255, 255, 255, 25), outline=(255, 255, 255, 50), width=1)
    draw.text((badge_x + 14, badge_y + 9), b_text, font=font_tag, fill=WHITE)
    badge_x += bw + 14

# 5. Bottom Brand & Help info
footer_y = 560
draw.line([(60, footer_y - 15), (1140, footer_y - 15)], fill=(255, 255, 255, 40), width=1)
draw.text((60, footer_y), "🌐 friendlysalary.com", font=font_footer, fill=WHITE_MUTED)
draw.text((320, footer_y), "📞 Helpline: +91 76691 00120", font=font_footer, fill=WHITE_MUTED)
draw.text((660, footer_y), "✉️ support@friendlysalary.com", font=font_footer, fill=WHITE_MUTED)
draw.text((1010, footer_y), "🇮🇳 Pan-India", font=font_footer, fill=EMERALD_BRIGHT)

# 6. Right side visual card
card_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\salary-advance-card.png")
if not os.path.exists(card_path):
    card_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\salary-advance-card.webp")

if os.path.exists(card_path):
    card_img = Image.open(card_path).convert("RGBA")
    # Target size: width around 460
    cw = 460
    ch = int(card_img.height * (cw / card_img.width))
    card_resized = card_img.resize((cw, ch), Image.Resampling.LANCZOS)
    
    # Shadow behind card
    shadow = Image.new("RGBA", (cw + 40, ch + 40), (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow)
    shadow_draw.rounded_rectangle([20, 20, cw + 20, ch + 20], radius=24, fill=(0, 0, 0, 160))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    
    card_x = 700
    card_y = 115
    img.paste(shadow, (card_x - 20, card_y - 20), shadow)
    img.paste(card_resized, (card_x, card_y), card_resized)

# Save to destination paths
out_png = os.path.join(base_dir, r"frontend\build\dist\client\og-image.png")
out_jpg = os.path.join(base_dir, r"frontend\build\dist\client\og-image.jpg")
out_asset_png = os.path.join(base_dir, r"frontend\build\dist\client\assets\og-image.png")
out_asset_jpg = os.path.join(base_dir, r"frontend\build\dist\client\assets\og-image.jpg")

# Also copy to frontend root
out_root_png = os.path.join(base_dir, r"frontend\og-image.png")

img_rgb = img.convert("RGB")

img.save(out_png, format="PNG", optimize=True)
img_rgb.save(out_jpg, format="JPEG", quality=95, optimize=True)

img.save(out_asset_png, format="PNG", optimize=True)
img_rgb.save(out_asset_jpg, format="JPEG", quality=95, optimize=True)

img.save(out_root_png, format="PNG", optimize=True)

print(f"Generated 1200x630 OG Images at:")
print(f" - {out_png} ({os.path.getsize(out_png)} bytes)")
print(f" - {out_jpg} ({os.path.getsize(out_jpg)} bytes)")

