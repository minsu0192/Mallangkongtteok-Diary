import { defineConfig } from "@apps-in-toss/web-framework/config";
import { sentry } from "@granite-js/plugin-sentry";

export default defineConfig({
  appName: "mallangkong",
  brand: {
    displayName: "말랑말랑 콩떡이",
    primaryColor: "#C88952",
    icon: "https://static.toss.im/appsintoss/28845/c9c100a0-e8d3-42fe-aa4d-6c277a86a2e3.png"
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
