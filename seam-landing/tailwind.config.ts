import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--canvas) / <alpha-value>)",
        rail: {
          DEFAULT: "rgb(var(--rail) / <alpha-value>)",
          hover: "rgb(var(--rail-hover) / <alpha-value>)",
          active: "rgb(var(--rail-active) / <alpha-value>)",
        },
        ink: {
          DEFAULT: "rgb(var(--ink) / <alpha-value>)",
          strong: "rgb(var(--ink-strong) / <alpha-value>)",
          body: "rgb(var(--ink-body) / <alpha-value>)",
          muted: "rgb(var(--ink-muted) / <alpha-value>)",
          subtle: "rgb(var(--ink-subtle) / <alpha-value>)",
        },
        line: {
          DEFAULT: "rgb(var(--line) / <alpha-value>)",
          strong: "rgb(var(--line-strong) / <alpha-value>)",
        },
        chip: {
          DEFAULT: "rgb(var(--chip) / <alpha-value>)",
          hover: "rgb(var(--chip-hover) / <alpha-value>)",
          active: "rgb(var(--chip-active) / <alpha-value>)",
        },
        composer: {
          DEFAULT: "rgb(var(--composer) / <alpha-value>)",
          line: "rgb(var(--composer-line) / <alpha-value>)",
          focus: "rgb(var(--composer-focus) / <alpha-value>)",
        },
        send: {
          idle: "rgb(var(--send-idle) / <alpha-value>)",
          active: "rgb(var(--send-active) / <alpha-value>)",
        },
        focus: "rgb(var(--focus) / <alpha-value>)",
        alert: "rgb(var(--alert) / <alpha-value>)",
        success: "rgb(var(--success) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-geist)", "var(--font-devanagari)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        "2xs": ["11px", { lineHeight: "16px" }],
        caption: ["12px", { lineHeight: "16px" }],
        ui: ["13px", { lineHeight: "20px", letterSpacing: "-0.003em" }],
        body: ["14px", { lineHeight: "22px", letterSpacing: "-0.006em" }],
        heading: ["15px", { lineHeight: "22px", letterSpacing: "-0.012em" }],
        "title-sm": ["26px", { lineHeight: "32px", letterSpacing: "-0.025em" }],
        title: ["32px", { lineHeight: "38px", letterSpacing: "-0.03em" }],
      },
      boxShadow: {
        tile: "0 1px 2px rgb(var(--shadow) / 0.06), 0 0 0 1px rgb(var(--shadow) / 0.02)",
        chip: "0 1px 1px rgb(var(--shadow) / 0.03)",
        menu: "0 8px 24px rgb(var(--shadow) / var(--shadow-menu-alpha)), 0 1px 3px rgb(var(--shadow) / 0.06)",
      },
      maxWidth: {
        composer: "788px",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          from: { backgroundPosition: "100% 0" },
          to: { backgroundPosition: "-150% 0" },
        },
        "word-in": {
          from: { opacity: "0", transform: "translateY(6px)", filter: "blur(3px)" },
          to: { opacity: "1", transform: "translateY(0)", filter: "blur(0)" },
        },
        "mark-think": {
          "0%, 100%": { transform: "rotate(0deg) scale(1)" },
          "30%": { transform: "rotate(-10deg) scale(0.92)" },
          "60%": { transform: "rotate(6deg) scale(1.04)" },
        },
      },
      animation: {
        "fade-up": "fade-up 160ms ease-out",
        "word-in": "word-in 320ms ease-out",
        "mark-think": "mark-think 1.4s ease-in-out infinite",
        "think-text": "word-in 320ms ease-out, shimmer 1.8s linear infinite",
      },
    },
  },
  plugins: [
    plugin(({ addVariant }) => {
      addVariant("sidebar-open", [
        "@media (max-width: 767px) { .sidebar & }",
        "@media (min-width: 768px) { .sidebar[data-state=open] & }",
        "@media (min-width: 1024px) { .sidebar[data-state=auto] & }",
      ]);
      addVariant("sidebar-closed", [
        "@media (min-width: 768px) { .sidebar[data-state=closed] & }",
        "@media (min-width: 768px) and (max-width: 1023px) { .sidebar[data-state=auto] & }",
      ]);
    }),
  ],
};

export default config;
