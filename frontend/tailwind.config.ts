import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0f0f0f",
        sidebar: "#171717",
        "card-bg": "#1e1e1e",
        accent: "#6366f1",
        "accent-hover": "#4f46e5",
        muted: "#9ca3af",
        border: "#2e2e2e",
        "user-msg": "#2563eb",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
