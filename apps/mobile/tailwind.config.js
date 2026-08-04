const { colors, radius, fontFamily, fontSize } = require('./src/constants/tokens.js');
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: { extend: { colors, borderRadius: radius, fontFamily, fontSize } },
  plugins: [],
};
