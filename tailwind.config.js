/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#100D1C',
        panel: '#19152A',
        card: '#211C35',
        accent: '#A855F7',
        'accent-deep': '#7C3AED',
        lavender: '#C4B5FD',
        mint: '#00E5C3',
        'text-main': '#F5F3FF',
        'text-muted': '#A7A0B9',
        line: '#342C52',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(168,85,247,.25), 0 12px 50px -12px rgba(124,58,237,.55)',
        'glow-sm': '0 0 24px -6px rgba(168,85,247,.45)',
        card: '0 18px 40px -24px rgba(0,0,0,.8)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '.35' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-600px 0' },
          '100%': { backgroundPosition: '600px 0' },
        },
      },
      animation: {
        'fade-up': 'fade-up .45s ease-out both',
        'fade-in': 'fade-in .25s ease-out both',
        blink: 'blink 2s ease-in-out infinite',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
