/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx}", "./public/index.html"],
  theme: {
    extend: {
      fontFamily: {
        serif: ["Fraunces", "Georgia", "serif"],
        sans: ["Plus Jakarta Sans", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      colors: {
        forest: {
          DEFAULT: "#0B2118",
          elevated: "#123024",
          canopy: "#194231",
          border: "#214A38",
          ink: "#102B20",
        },
        cream: {
          DEFAULT: "#FAF8F3",
          soft: "#F2EFE7",
          hover: "#EAE4D7",
        },
        mint: {
          DEFAULT: "#6EE7B7",
          soft: "#86EFAC",
        },
        brand: {
          DEFAULT: "#194231",
          dark: "#0B2118",
          light: "#6EE7B7",
        },
      },
    },
  },
  plugins: [],
};
