/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--color-bg) / <alpha-value>)',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        'surface-2': 'rgb(var(--color-surface-2) / <alpha-value>)',
        ink: 'rgb(var(--color-ink) / <alpha-value>)',
        muted: 'rgb(var(--color-muted) / <alpha-value>)',
        line: 'rgb(var(--color-line) / <alpha-value>)',
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
        'accent-soft': 'rgb(var(--color-accent-soft) / <alpha-value>)',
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
      keyframes: {
        'page-enter': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'shimmer': {
          from: { transform: 'translateX(-100%)' },
          to: { transform: 'translateX(100%)' },
        },
        'soft-pulse': {
          '0%, 100%': { opacity: '.55', transform: 'scale(.9)' },
          '50%': { opacity: '1', transform: 'scale(1)' },
        },
        'icon-swap': {
          from: { opacity: '0', transform: 'rotate(-45deg) scale(.8)' },
          to: { opacity: '1', transform: 'rotate(0) scale(1)' },
        },
        'copy-pop': {
          '0%': { opacity: '0', transform: 'scale(.6)' },
          '70%': { opacity: '1', transform: 'scale(1.15)' },
          '100%': { transform: 'scale(1)' },
        },
        'auth-drift': {
          '0%, 100%': { transform: 'translate3d(0, 0, 0)' },
          '50%': { transform: 'translate3d(0, -12px, 0)' },
        },
      },
      animation: {
        'page-enter': 'page-enter 250ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'fade-in': 'fade-in 250ms ease-out both',
        shimmer: 'shimmer 1.8s ease-in-out infinite',
        'soft-pulse': 'soft-pulse 2.4s ease-in-out infinite',
        'icon-swap': 'icon-swap 200ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'copy-pop': 'copy-pop 260ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'auth-drift': 'auth-drift 12s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
