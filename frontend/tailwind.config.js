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
          DEFAULT: '#0C090B',
          rail: '#120E11',
          surface: '#181316',
          elevated: '#211A1E',
          border: 'rgba(242, 235, 226, 0.10)',
        },
        copper: {
          DEFAULT: '#C9957A',
          soft: '#DFB197',
          deep: '#9A6950',
        },
        garnet: {
          DEFAULT: '#8B1E2B',
          bright: '#B13242',
        },
        slateInk: {
          void: '#0C090B',
          surface: '#181316',
          elevated: '#211A1E',
          primary: '#F2EBE2',
          secondary: '#C9CED6',
          muted: '#A69D93',
          accent: '#C9957A',
          brass: '#C9957A',
          garnet: '#8B1E2B',
          sapphire: '#2C517A',
          emerald: '#1A5E57',
          crimson: '#8B1E2B',
        },
      },
      fontFamily: {
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
        editorial: ['"Instrument Serif"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['Sora', '"Plus Jakarta Sans"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        card: '10px',
        button: '8px',
        input: '8px',
        premium: '10px',
      },
      transitionTimingFunction: {
        socialo: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      transitionDuration: {
        socialo: '150ms',
      },
    },
  },
  plugins: [],
};
