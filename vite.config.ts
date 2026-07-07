import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    allowedHosts: ["d1701066-97a4-4d38-8687-af20283fe521-00-1diqobeowjew.sisko.replit.dev"],
    watch: {
      ignored: ["**/.local/share/pnpm/**", "**/node_modules/.pnpm/**"]
    }
  }
});
