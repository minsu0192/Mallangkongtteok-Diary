import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

import aitDevtools from "@apps-in-toss/devtools/unplugin";

// Fontsource CSS lists woff2 + woff fallbacks; every Apps-in-Toss WebView
// (Chrome 92+ target) supports woff2, so drop the woff copies to keep the
// .ait bundle small instead of shipping both formats of every subset.
function woff2OnlyFontsource(): Plugin {
  return {
    name: "woff2-only-fontsource",
    enforce: "pre",
    transform(code, id) {
      if (!id.includes("@fontsource") || !id.split("?")[0].endsWith(".css")) return null;
      return code.replace(/,\s*url\([^)]+\.woff\)\s*format\(['"]woff['"]\)/g, "");
    }
  };
}

export default defineConfig({
  plugins: [woff2OnlyFontsource(), aitDevtools.vite(), react()],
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
