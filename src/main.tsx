import * as Sentry from "@sentry/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./ErrorBoundary";
// 나눔스퀘어라운드 (SIL OFL 1.1) bundled locally, no CDN.
// 둥근 획 끝으로 말랑하지만 고딕 골격이라 가독성이 좋다.
import "@kfonts/nanum-square-round";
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
