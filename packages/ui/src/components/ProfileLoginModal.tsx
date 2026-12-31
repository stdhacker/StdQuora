import React, { useRef, useState } from "react";
import { Upload, UserCheck } from "lucide-react";
import { BrandIcon } from "./BrandIcon.tsx";
import type { WorkspaceStore } from "../state/useWorkspaceStore.ts";

export function ProfileLoginModal({ store }: { store: WorkspaceStore }): React.ReactElement | null {
  const [nameInput, setNameInput] = useState("");
  const [importText, setImportText] = useState("");
  const [importPassword, setImportPassword] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!store.needsNameOnboarding) return null;

  const handleSaveName = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    await store.saveLocalProfileName(nameInput.trim());
  };

  const handleImportProfile = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await store.importFullWorkspaceBackup(importText, importPassword || undefined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to restore profile.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="local-login-title"
    >
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-6 space-y-5 shadow-2xl">
        <div className="flex flex-col items-center text-center space-y-2">
          <BrandIcon className="h-11 w-11" />
          <h2 id="local-login-title" className="text-base font-semibold tracking-tight">
            Sign in locally
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Stored on this device.</p>
        </div>

        {!showImport ? (
          <form onSubmit={(e) => void handleSaveName(e)} className="space-y-3 text-xs">
            <label className="block space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">Name</span>
              <input
                type="text"
                required
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Enter your name"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
            </label>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 text-xs font-medium text-slate-950 transition-colors"
            >
              <UserCheck className="h-4 w-4" />
              Continue
            </button>

            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              Import backup
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleImportProfile(e)} className="space-y-3 text-xs">
            <input
              ref={fileRef}
              type="file"
              accept=".json,.stdq-profile.json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setImportText(await file.text());
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-3 hover:border-cyan-500/50 transition-colors"
            >
              <Upload className="h-4 w-4 text-cyan-500" />
              Select backup file (.json)
            </button>
            <textarea
              rows={3}
              required
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste backup JSON..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] p-2.5 font-mono text-[11px]"
            />
            <input
              type="password"
              value={importPassword}
              onChange={(e) => setImportPassword(e.target.value)}
              placeholder="Password (if encrypted keys included)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
            />
            {errorMsg ? <p className="text-rose-500">{errorMsg}</p> : null}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 py-2"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2 font-medium text-slate-950"
              >
                Restore
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
