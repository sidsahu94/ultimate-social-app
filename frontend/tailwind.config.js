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
          DEFAULT: '#0D0A0C',
          surface: '#151114',
          elevated: '#1E181B',
          border: 'rgba(201, 206, 214, 0.12)',
        },
        slateInk: {
          void: '#0D0A0C',
          surface: '#151114',
          elevated: '#1E181B',
          primary: '#EFE7DC',
          secondary: '#C9CED6',
          muted: '#948B83',
          accent: '#C9957A',
          brass: '#C9957A',
          garnet: '#8B1E2B',
          sapphire: '#1E3F66',
          emerald: '#134E4A',
          crimson: '#8B1E2B',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['Sora', '"Plus Jakarta Sans"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        card: '4px',
        button: '3px',
        input: '3px',
        premium: '4px',
      },
      transitionTimingFunction: {
        socialo: 'cubic-bezier(0.2, 0.75, 0.25, 1)',
      },
      transitionDuration: {
        socialo: '150ms',
      },
    },
  },
  plugins: [],
};
