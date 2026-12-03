/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#F0FDFA',
          100: '#CCFBF1',
          200: '#99F6E4',
          300: '#5EEAD4',
          400: '#2DD4BF',
          500: '#14B8A6',
          600: '#0D9488',
          700: '#0F766E',
          800: '#115E59',
          900: '#134E4A',
        },
        surface: {
          canvas: '#F3FAF8',
          card: '#FFFFFF',
          subtle: '#F2FAF8',
          border: '#DCECE8',
          borderStrong: '#C4DED8',
        },
      },
      boxShadow: {
        card: '0 2px 10px -2px rgba(15, 23, 42, 0.05)',
        elevated: '0 10px 28px -6px rgba(13, 148, 136, 0.14), 0 4px 12px -4px rgba(15, 23, 42, 0.05)',
        pill: '0 2px 8px rgba(13, 148, 136, 0.22)',
      },
    },
  },
  plugins: [],
};
