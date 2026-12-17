import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./features/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: ["class"],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "#F6F8FB",
        foreground: "#172033",
        primary: {
          DEFAULT: "#17243A", // Primary Navy
          foreground: "#ffffff",
          50: "#F6F8FB",
          100: "#F1F5F9",
          200: "#E2E8F0",
          300: "#CBD5E1",
          400: "#94A3B8",
          500: "#64748B",
          600: "#475569",
          700: "#334155",
          800: "#1E293B",
          900: "#17243A",
          950: "#0F172A",
        },
        secondary: {
          DEFAULT: "#2563EB", // Primary Blue
          foreground: "#ffffff",
          hover: "#1D4ED8",
          light: "#3B82F6", // Secondary Blue
        },
        accent: {
          DEFAULT: "#17243A",
          foreground: "#ffffff",
          light: "#EFF6FF",
        },
        success: {
          DEFAULT: "#16A34A",
          foreground: "#ffffff",
          light: "#DCFCE7",
        },
        warning: {
          DEFAULT: "#D97706",
          foreground: "#ffffff",
          light: "#FEF3C7",
        },
        danger: {
          DEFAULT: "#DC2626",
          foreground: "#ffffff",
          light: "#FEE2E2",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        subtle: "0 1px 3px 0 rgb(0 0 0 / 0.05), 0 1px 2px -1px rgb(0 0 0 / 0.05)",
        card: "0 4px 6px -1px rgb(0 0 0 / 0.05), 0 2px 4px -2px rgb(0 0 0 / 0.05)",
        elevated: "0 10px 15px -3px rgb(0 0 0 / 0.08), 0 4px 6px -4px rgb(0 0 0 / 0.05)",
      },
    },
  },
  plugins: [],
};

export default config;

