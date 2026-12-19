export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        crimson: { DEFAULT: '#853953', hover: '#612D53' },
        cobalt: { DEFAULT: '#612D53', hover: '#853953' },
        pitch: '#2C2C2C',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
