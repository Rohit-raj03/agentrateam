import { createRoot } from "react-dom/client";
import "./styles/index.css";
import App from "./app/App.jsx";
import { AppProviders } from "./app/providers/AppProviders.jsx";

createRoot(document.getElementById("root")).render(
  <AppProviders>
    <App />
  </AppProviders>,
);
