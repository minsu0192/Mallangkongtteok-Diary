import { defineConfig } from "@apps-in-toss/web-framework/config";
import { sentry } from "@granite-js/plugin-sentry";

export default defineConfig({
  appName: "mallangkongtteokdiary",
  brand: {
    displayName: "말랑콩떡 다이어리",
    primaryColor: "#F6B8C6",
    icon: ""
  },
  web: {
    host: "localhost",
    port: 5173,
    commands: {
      dev: "vite --host 0.0.0.0",
      build: "vite build"
    }
  },
  permissions: [],
  outdir: "dist",
  plugins: [
    sentry({ useClient: false })
  ]
});
