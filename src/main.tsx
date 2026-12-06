import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "sonner";
import { registerSW } from "virtual:pwa-register";

import "./index.css";

registerSW({ immediate: true });

async function start() {
  try {
    const response = await fetch("/api/health", {cache:"no-store"});
    if (!response.ok) throw new Error("Health check failed");
    const health = await response.json();
    localStorage.setItem("h2h-device-mode", String(health.deviceOnly === true));
  } catch { /* Retain the last workspace while offline. */ }
  const {default: App} = await import("./App");
  createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
      <Toaster richColors position="top-center" />
    </BrowserRouter>
  </StrictMode>
);
}
void start();
