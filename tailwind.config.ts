import type { Config } from "tailwindcss";

// Seasons design tokens. Colours are CSS variables that follow the month and mode (see src/index.css).
export default {
	darkMode: ["class"],
	content: ["./index.html", "./src/**/*.{ts,tsx}"],
	theme: {
		extend: {
			fontFamily: {
				sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
				display: ['Fraunces', 'Georgia', 'serif'],
			},
		},
	},
} satisfies Config;
