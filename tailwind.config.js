/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: "#0B0B10",
        paper: "#F5F0E6",
        vermilion: "#E61E32",
        gold: "#FFB800",
      },
      fontFamily: {
        shoulders: ['"Big Shoulders Display"', 'sans-serif'],
        outfit: ['"Outfit"', 'sans-serif'],
        clash: ['"Clash Display"', 'sans-serif'],
        cabinet: ['"Cabinet Grotesk"', 'sans-serif'],
        anime: ['"Big Shoulders Display"', '"Clash Display"', 'sans-serif'],
        marker: ['"Permanent Marker"', 'cursive'],
        rock: ['"Rock Salt"', 'cursive'],
        sans: ['"Outfit"', '"Plus Jakarta Sans"', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
