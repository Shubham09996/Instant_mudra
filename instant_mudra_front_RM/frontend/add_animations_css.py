css_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\styles-BXUek3EF.css"

with open(css_path, 'r', encoding='utf-8') as f:
    css = f.read()

rich_animations_css = '''

/* === NEXT-LEVEL ULTRA LUXURY ANIMATIONS & EFFECTS === */
@keyframes float-slow {
  0%, 100% {
    transform: translateY(0px) rotate(0deg);
  }
  50% {
    transform: translateY(-10px) rotate(0.5deg);
  }
}

@keyframes float-reverse {
  0%, 100% {
    transform: translateY(0px);
  }
  50% {
    transform: translateY(8px);
  }
}

@keyframes pulse-glow {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
    box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
  }
  50% {
    opacity: 0.85;
    transform: scale(1.05);
    box-shadow: 0 0 0 8px rgba(16, 185, 129, 0);
  }
}

@keyframes shimmer-slide {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(200%);
  }
}

.animate-float {
  animation: float-slow 4.5s ease-in-out infinite;
}

.animate-float-reverse {
  animation: float-reverse 4s ease-in-out infinite;
}

.pulse-radar {
  animation: pulse-glow 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

.gradient-text {
  background: linear-gradient(135deg, #0d9488 0%, #065f46 60%, #042f2e 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  display: inline-block;
}

.gradient-text-gold {
  background: linear-gradient(135deg, #d97706 0%, #b45309 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  display: inline-block;
}

.glass-card {
  background: rgba(255, 255, 255, 0.88) !important;
  backdrop-filter: blur(16px) !important;
  -webkit-backdrop-filter: blur(16px) !important;
  border: 1px solid rgba(226, 232, 240, 0.85) !important;
  box-shadow: 0 10px 30px -10px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(0, 0, 0, 0.02) !important;
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1) !important;
}

.glass-card:hover {
  transform: translateY(-6px) !important;
  border-color: rgba(13, 148, 136, 0.4) !important;
  box-shadow: 0 25px 50px -15px rgba(13, 148, 136, 0.16) !important;
}

.glass-card-dark {
  background: linear-gradient(135deg, rgba(4, 47, 46, 0.96) 0%, rgba(6, 78, 59, 0.94) 50%, rgba(2, 44, 34, 0.98) 100%) !important;
  backdrop-filter: blur(20px) !important;
  -webkit-backdrop-filter: blur(20px) !important;
  border: 1px solid rgba(45, 212, 191, 0.28) !important;
  box-shadow: 0 25px 60px -15px rgba(4, 47, 46, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.15) !important;
  color: #ffffff !important;
}

.glow-pill {
  position: relative;
  overflow: hidden;
  background: linear-gradient(90deg, #f0fdfa, #ecfdf5);
  border: 1px solid rgba(13, 148, 136, 0.25);
  transition: all 0.3s ease;
}

.glow-pill:hover {
  border-color: rgba(13, 148, 136, 0.5);
  box-shadow: 0 0 20px rgba(13, 148, 136, 0.2);
}

.glow-pill::after {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  width: 50%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.6), transparent);
  animation: shimmer-slide 3s infinite;
}

/* Button glow and bounce */
.btn-next-level {
  background: linear-gradient(135deg, #0d9488 0%, #0b554a 100%);
  color: #ffffff !important;
  font-weight: 700;
  border-radius: 9999px;
  box-shadow: 0 10px 25px -4px rgba(13, 148, 136, 0.4);
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  position: relative;
  overflow: hidden;
}

.btn-next-level:hover {
  transform: translateY(-3px) scale(1.02);
  box-shadow: 0 18px 35px -5px rgba(13, 148, 136, 0.55);
}

.btn-next-level:active {
  transform: translateY(-1px) scale(0.99);
}

.btn-outline-next-level {
  background: #ffffff;
  color: #0f172a !important;
  border: 1.5px solid #cbd5e1;
  font-weight: 600;
  border-radius: 9999px;
  box-shadow: 0 4px 15px -3px rgba(0, 0, 0, 0.04);
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}

.btn-outline-next-level:hover {
  border-color: #0d9488;
  color: #0d9488 !important;
  transform: translateY(-2px);
  box-shadow: 0 10px 25px -5px rgba(13, 148, 136, 0.15);
}

/* Luxury background grid pattern */
.bg-grid-pattern {
  background-image: radial-gradient(rgba(13, 148, 136, 0.08) 1px, transparent 1px);
  background-size: 24px 24px;
}
'''

if '/* === NEXT-LEVEL ULTRA LUXURY ANIMATIONS & EFFECTS === */' not in css:
    css += rich_animations_css
    with open(css_path, 'w', encoding='utf-8') as f:
        f.write(css)
    print("Enhanced rich animations added to styles-BXUek3EF.css!")
else:
    print("Animations already present!")

