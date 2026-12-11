/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        tealbrand: {
          950: '#083337',
          900: '#0B3F44',
          800: '#0F5257',
          700: '#146970',
          500: '#14B8A6',
          100: '#CCFBF1',
          50: '#F0FDFA',
        },
        amberbrand: {
          600: '#D97706',
          500: '#F59E0B',
          200: '#FDE68A',
          100: '#FEF3C7',
          50: '#FFFBEB',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
