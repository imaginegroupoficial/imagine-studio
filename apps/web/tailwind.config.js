/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Manrope Variable"', 'system-ui', 'sans-serif'],
        display: ['Sora', '"Manrope Variable"', 'sans-serif'],
      },
      colors: {
        bg: '#07080D',
        surface: { DEFAULT: '#0D0F17', 2: '#131623', 3: '#1A1E2E' },
        line: { DEFAULT: '#1E2233', strong: '#2A2F45' },
        ink: { DEFAULT: '#ECEEF5', muted: '#8B91A8', faint: '#5A6078' },
        cyan: { brand: '#00D4FF' },
        azul: { brand: '#3B9FFE' },
        violeta: { brand: '#7861FE' },
      },
      backgroundImage: {
        brand: 'linear-gradient(90deg, #00D4FF 0%, #3B9FFE 50%, #7861FE 100%)',
        'brand-diag': 'linear-gradient(135deg, #00D4FF 0%, #3B9FFE 45%, #7861FE 100%)',
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(120,97,254,.35), 0 8px 30px -8px rgba(59,159,254,.45)',
        card: '0 1px 0 rgba(255,255,255,.03) inset, 0 10px 30px -12px rgba(0,0,0,.6)',
      },
      borderRadius: { xl2: '1.1rem' },
      keyframes: {
        'fade-up': { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'none' } },
        shimmer: { from: { backgroundPosition: '-400px 0' }, to: { backgroundPosition: '400px 0' } },
      },
      animation: {
        'fade-up': 'fade-up .35s ease-out both',
        shimmer: 'shimmer 1.4s linear infinite',
      },
    },
  },
  plugins: [],
}
