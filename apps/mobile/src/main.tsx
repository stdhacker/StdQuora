import React from "react";
import ReactDOM from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { SecureStorage } from "@capgo/capacitor-secure-storage";
import {
  BrowserIndexedDbVault,
  BrowserWorkspaceStore,
  CapacitorCredentialVault,
} from "@std-quora/storage";
import { AppShell } from "@std-quora/ui";
import { APP_CONFIG } from "@std-quora/shared";
import "./index.css";

document.title = APP_CONFIG.name;

const vault = Capacitor.isNativePlatform()
  ? new CapacitorCredentialVault(SecureStorage)
  : new BrowserIndexedDbVault();
const workspaceStore = new BrowserWorkspaceStore();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <AppShell
      platform="mobile"
      platformNote="Capacitor Android shell · Android Keystore AES-256-GCM vault"
      vault={vault}
      workspaceStore={workspaceStore}
    />
  </React.StrictMode>,
);
