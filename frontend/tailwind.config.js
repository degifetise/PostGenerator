/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f1f5fb',
          100: '#dde6f3',
          200: '#b9cbe6',
          300: '#8aa6d1',
          400: '#5b7fb8',
          500: '#3b5f9a',
          600: '#2c4a7c',
          700: '#233b63',
          800: '#1a2c4b',
          900: '#0f1f3a',
          950: '#0a1528',
        },
        gold: {
          50: '#fbf7ec',
          100: '#f5ecce',
          200: '#ebd89d',
          300: '#dfc06b',
          400: '#d3ab49',
          500: '#c9a24b',
          600: '#b0842f',
          700: '#8e6628',
          800: '#734f26',
          900: '#5f4122',
        },
      },
      fontFamily: {
        sans: ['Inter', '"Noto Sans Ethiopic"', 'Nyala', '"Abyssinica SIL"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15,31,58,0.06), 0 4px 16px rgba(15,31,58,0.05)',
      },
    },
  },
  plugins: [],
}
