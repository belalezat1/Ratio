/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        ratio: '#EF4444', 
        valid: '#10B981',
      }
    },
  },
  plugins: [],
}