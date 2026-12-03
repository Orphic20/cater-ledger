import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const pageTitle = document.title;
window.addEventListener("beforeprint", () => {
  document.title = "\u00A0";
});
window.addEventListener("afterprint", () => {
  document.title = pageTitle;
});

createRoot(document.getElementById("root")!).render(<App />);
