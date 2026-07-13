import { defineConfig } from "@apps-in-toss/web-framework/config";
import { sentry } from "@granite-js/plugin-sentry";

export default defineConfig({
  appName: "mallangkong",
  brand: {
    displayName: "말랑말랑 콩떡이",
    primaryColor: "#C88952",
    icon: "https://static.toss.im/appsintoss/28845/435e6265-86e9-42af-ad1f-8a832d31082a.png"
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
