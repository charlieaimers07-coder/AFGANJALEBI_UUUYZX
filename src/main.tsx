import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { applyTheme, getSavedTheme } from "./themes/themes";
import { startThemeSync } from "./themes/themeSync";
import { AuthProvider } from "./context/AuthContext";

applyTheme(getSavedTheme());
startThemeSync();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>
);
