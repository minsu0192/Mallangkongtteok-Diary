import * as Sentry from "@sentry/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./ErrorBoundary";
// Gaegu (SIL OFL 1.1) bundled via Fontsource: unicode-range subsets, no CDN.
import "@fontsource/gaegu/400.css";
import "@fontsource/gaegu/700.css";
import "./styles.css";

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN ?? "",
  enabled: import.meta.env.PROD && !!import.meta.env.VITE_SENTRY_DSN,
  tracesSampleRate: 0.1,
  sendDefaultPii: false
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
