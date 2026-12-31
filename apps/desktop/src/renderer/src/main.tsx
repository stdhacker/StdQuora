import React from "react";
import ReactDOM from "react-dom/client";
import {
  BrowserIndexedDbVault,
  BrowserWorkspaceStore,
  ElectronCredentialVault,
  ElectronWorkspaceStore,
  type ElectronDesktopStoreBridge,
} from "@std-quora/storage";
import { AppShell } from "@std-quora/ui";
import { APP_CONFIG } from "@std-quora/shared";
import "./index.css";

document.title = APP_CONFIG.name;

declare global {
  interface Window {
    stdQuoraDesktop?: ElectronDesktopStoreBridge;
  }
}

const desktopBridge = window.stdQuoraDesktop;
const vault = desktopBridge
  ? new ElectronCredentialVault(desktopBridge)
  : new BrowserIndexedDbVault();
const workspaceStore = desktopBridge
  ? new ElectronWorkspaceStore(desktopBridge)
  : new BrowserWorkspaceStore();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <AppShell
      platform="desktop"
      platformNote="%USERPROFILE%\STDQUORA · Windows DPAPI safeStorage"
      vault={vault}
      workspaceStore={workspaceStore}
    />
  </React.StrictMode>,
);
