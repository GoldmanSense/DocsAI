/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["'DM Sans'", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
      colors: {
        ink: { DEFAULT: "#0f0f0f", muted: "#6b6b6b", faint: "#a8a8a8" },
        paper: { DEFAULT: "#fafaf8", 2: "#f3f3f0", 3: "#eaeae6" },
        accent: { DEFAULT: "#2563eb", hover: "#1d4ed8", light: "#eff6ff" },
      },
    },
  },
  plugins: [],
}
