export default {
  content: ['./index.html', './src/**/*.js'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter Variable', 'system-ui', 'sans-serif'] },
      colors: {
        brand: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          200: '#A7F3D0',
          400: '#34D399',
          500: '#10B981',
          600: '#059669',
          700: '#047857',
          800: '#065F46',
          900: '#064E3B'
        },
        accent: {
          400: '#FBBF24',
          500: '#F59E0B',
          600: '#EA580C'
        },
        ink: {
          900: '#132A24',
          700: '#334E47',
          500: '#647D76',
          400: '#90A49E'
        }
      },
      boxShadow: {
        card: '0 8px 26px -4px rgba(19, 42, 36, 0.06), 0 2px 6px -1px rgba(19, 42, 36, 0.03)',
        'card-hover': '0 14px 32px -6px rgba(5, 150, 105, 0.14), 0 4px 10px -2px rgba(19, 42, 36, 0.05)',
        'emerald-glow': '0 16px 32px -8px rgba(5, 150, 105, 0.38)',
        'amber-glow': '0 16px 30px -8px rgba(245, 158, 11, 0.36)',
        dock: '0 8px 22px -4px rgba(19, 42, 36, 0.09)'
      }
    }
  }
};
