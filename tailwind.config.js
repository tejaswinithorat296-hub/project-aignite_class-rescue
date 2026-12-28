/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#172554',
          50: '#eef2ff',
          100: '#e0e7ff',
          700: '#1e3a8a',
          800: '#1e2f6b',
          900: '#172554',
          950: '#0f172a',
        },
        royal: {
          DEFAULT: '#2563EB',
          50: '#eff6ff',
          100: '#dbeafe',
          600: '#2563EB',
          700: '#1d4ed8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
