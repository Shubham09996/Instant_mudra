/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: '#f8fafc',
        card: '#ffffff',
        'card-border': '#e2e8f0',
        sidebar: {
          DEFAULT: '#042f2e',
          dark: '#021a19',
          card: '#073e3c',
          border: 'rgba(255, 255, 255, 0.08)',
          active: '#0d9488',
        },
        brand: {
          teal: '#0d9488',
          emerald: '#059669',
          peacock: '#0f766e',
          navy: '#042f2e',
          dark: '#021a19',
        },
        primary: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#2dd4bf',
          500: '#14b8a6',
          600: '#0d9488',
          700: '#0f766e',
          800: '#115e59',
          900: '#134e4a',
          950: '#042f2e',
          DEFAULT: '#0d9488',
          hover: '#0f766e',
          light: '#f0fdfa',
          border: '#99f6e4',
        },
        success: '#059669',
        warning: '#d97706',
        danger: '#dc2626',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Outfit"', 'Inter', 'sans-serif'],
        heading: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      spacing: {
        '4.5': '1.125rem',
      },
      boxShadow: {
        '2xs': '0 1px 2px 0 rgba(0, 0, 0, 0.03)',
        'xs': '0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px -1px rgba(0, 0, 0, 0.04)',
        'subtle': '0 1px 3px 0 rgba(15, 23, 42, 0.06), 0 1px 2px -1px rgba(15, 23, 42, 0.04)',
        'card': '0 1px 3px 0 rgba(4, 47, 46, 0.05), 0 1px 2px -1px rgba(4, 47, 46, 0.04)',
        'glow-teal': '0 0 20px -2px rgba(13, 148, 136, 0.35)',
        'glow-emerald': '0 0 20px -2px rgba(5, 150, 105, 0.35)',
      },
    },
  },
  plugins: [],
}
