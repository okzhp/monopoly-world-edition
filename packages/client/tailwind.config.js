/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    ...(process.env.NODE_ENV === 'production' ? ['!./src/sample/**', '!./src/design/**'] : []),
  ],
  theme: {
    extend: {
      colors: {
        'board-bg': '#0f172a',
        'tile-bg': '#1e293b',
        'tile-border': '#334155',
        'board-green': '#1e533c',
        'gold': '#f59e0b',
        'navy': '#0b1329',
      },
    },
  },
  plugins: [],
}
