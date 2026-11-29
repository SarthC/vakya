export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        crimson: { DEFAULT: '#DC2626', hover: '#B91C1C' },
        cobalt: { DEFAULT: '#0052FF', hover: '#0041CC' },
        pitch: '#0A0A0A',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
