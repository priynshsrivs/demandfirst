import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App";
import { appRuns } from "./lib/motion";
import "./index.css";
import "./motion.css";

const root = document.getElementById("root")!,
  html = document.documentElement;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

if (html.classList.contains("framed")) {
  const a = Object.assign(document.createElement("a"), {
    href: location.href,
    target: "_top",
    className: "framed-note link",
    textContent: "Open DemandFirst in its own tab",
  });
  root.replaceChildren(a);
} else if (root.hasChildNodes() && !html.classList.contains("away")) {
  hydrateRoot(root, app); // the landing page is already in the HTML
} else {
  root.replaceChildren();
  appRuns();
  createRoot(root).render(app);
}
html.classList.remove("away");

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* the site works without it, only not offline */
    });
  });
}
