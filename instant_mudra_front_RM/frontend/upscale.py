from PIL import Image

img = Image.open(r"C:\Users\shubh\.gemini\antigravity\brain\25c3d066-3985-4294-8ca9-2a855d1c54e4\.user_uploaded\media_1794554487888_966b103f.jpg")
upscaled = img.resize((img.width * 4, img.height * 4), Image.Resampling.LANCZOS)
upscaled.save(r"d:\friendly_salary\friendly_salary_front_RM\frontend\upscaled.png")
print("Upscaled image saved:", upscaled.size)

