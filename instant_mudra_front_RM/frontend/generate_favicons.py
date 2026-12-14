from PIL import Image

src = r"C:\Users\shubh\.gemini\antigravity\brain\25c3d066-3985-4294-8ca9-2a855d1c54e4\.user_uploaded\media_1794550500590_03ddfa3c.png"
out_dir = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client"

im = Image.open(src).convert("RGBA")

# Save PNG
im.save(f"{out_dir}\\favicon.png", format="PNG")

# Save ICO
im.resize((64, 64), Image.Resampling.LANCZOS).save(f"{out_dir}\\favicon.ico", format="ICO")
im.resize((32, 32), Image.Resampling.LANCZOS).save(f"{out_dir}\\favicon-32x32.png", format="PNG")

# Save SVG
with open(f"{out_dir}\\favicon.svg", "w", encoding="utf-8") as f:
    f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image href="/favicon.png" width="100" height="100"/></svg>')

print("Favicons generated successfully!")

