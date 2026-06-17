import { defineConfig } from "@apps-in-toss/web-framework/config";

export default defineConfig({
  appName: "mallangkongtteok-diary",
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
  outdir: "dist"
});
