/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Paleta de Neko (el gato de la suerte calico): la misma de los widgets (src/widget/ui.tsx)
        neko: {
          ink: '#1F2430', // el trazo de Neko: texto principal
          slate: '#3B4456', // su mancha negra
          muted: '#6F6556', // texto secundario cálido
          orange: '#F38C39', // su mancha naranja
          coin: '#FBB504', // la moneda del collar
          'coin-soft': '#FFE38A',
          cream: '#FFF4DE', // tarjeta: degradé crema → lima
          lime: '#F1F9E4',
          line: '#F0DDB8', // borde de las tarjetas cálidas
        },
      },
    },
  },
  plugins: [],
};
