/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        header: '#1a1a1a',
        accent: '#1d6fff',
        success: '#1f9d3a',
        danger: '#c0392b',
        mapbg: '#e8f4ec',
        rowalt: '#f5f6f7',
        border: '#e6e6e6',
      },
      fontFamily: {
        sans: ['"DejaVu Sans"', 'Helvetica', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
