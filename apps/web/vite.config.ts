import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { APP_CONFIG } from "@std-quora/shared";

export default defineConfig({
  base: process.env.VITE_BASE_PATH || APP_CONFIG.webBasePath,
  plugins: [react(), tailwindcss()],
});
