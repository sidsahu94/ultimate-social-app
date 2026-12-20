/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        obsidian: {
          DEFAULT: '#0B0D11',
          surface: '#12151C',
          elevated: '#181C26',
          border: 'rgba(255, 255, 255, 0.08)',
        },
        slateInk: {
          void: '#0B0D11',
          surface: '#12151C',
          elevated: '#181C26',
          primary: '#ECEDF0',
          secondary: '#A1A7B3',
          muted: '#6E7482',
          accent: '#2563EB',
          brass: '#B8914B',
          emerald: '#15803D',
          crimson: '#B91C1C',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['Sora', '"Plus Jakarta Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        card: '12px',
        button: '8px',
        input: '8px',
        premium: '12px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(0, 0, 0, 0.35)',
        silverGlass: '0 1px 2px rgba(0, 0, 0, 0.35)',
      },
      transitionTimingFunction: {
        socialo: 'cubic-bezier(0.2, 0.75, 0.25, 1)',
      },
      transitionDuration: {
        socialo: '180ms',
      },
    },
  },
  plugins: [],
};
