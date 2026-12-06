import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "sonner";
import { registerSW } from "virtual:pwa-register";

import "./index.css";

registerSW({ immediate: true });

async function start() {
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
