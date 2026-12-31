import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserIndexedDbVault, BrowserWorkspaceStore } from "@std-quora/storage";
import { AppShell } from "@std-quora/ui";
import { APP_CONFIG } from "@std-quora/shared";
import "./index.css";

document.title = APP_CONFIG.name;

const vault = new BrowserIndexedDbVault();
const workspaceStore = new BrowserWorkspaceStore();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <AppShell
      platform="web"
      platformNote={`Hosted base path: ${APP_CONFIG.webBasePath} · IndexedDB BYOK vault`}
      vault={vault}
      workspaceStore={workspaceStore}
    />
  </React.StrictMode>,
);
