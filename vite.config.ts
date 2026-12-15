import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

import aitDevtools from "@apps-in-toss/devtools/unplugin";

export default defineConfig({
  plugins: [aitDevtools.vite(), react()],
  build: {
    target: "chrome92",
    cssTarget: "chrome92",
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "vendor-three", test: /node_modules\/three\// },
            { name: "vendor-react", test: /node_modules\/(react|react-dom)\// },
            { name: "vendor-sentry", test: /node_modules\/@sentry\// }
          ]
        }
      }
    }
  },
  server: {
    port: 5173,
    allowedHosts: ["d1701066-97a4-4d38-8687-af20283fe521-00-1diqobeowjew.sisko.replit.dev"],
    watch: {
      ignored: ["**/.local/share/pnpm/**", "**/node_modules/.pnpm/**"]
    }
  }
});
