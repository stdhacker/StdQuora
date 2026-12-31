import React from "react";
import { AlertTriangle, X } from "lucide-react";
import type { ModelInfo } from "@std-quora/shared";
import { APP_CONFIG } from "@std-quora/shared";

interface CompatibilityModalProps {
  open: boolean;
  targetModel: ModelInfo | null;
  warnings: string[];
  actionLabel: string;
  onCancel: () => void;
  onSwitchAnywayNote?: () => void;
}

/**
 * Surfaces attachment or context-window mismatches whenever switching models
 * mid-conversation or regenerating with another model. Never silently drops content.
 */
export function CompatibilityModal({
  open,
  targetModel,
  warnings,
  actionLabel,
  onCancel,
}: CompatibilityModalProps): React.ReactElement | null {
  if (!open || !targetModel) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compat-warning-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-white dark:bg-[#101622] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h3 id="compat-warning-title" className="text-sm font-semibold">
              Model compatibility warning
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Close warning"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
          Cannot switch to{" "}
          <strong className="text-zinc-900 dark:text-zinc-100">{targetModel.displayName}</strong>{" "}
          for {actionLabel} without dropping or truncating existing content:
        </p>

        <ul className="mt-3 space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
          {warnings.map((warning, idx) => (
            <li key={idx} className="leading-relaxed">
              • {warning}
            </li>
          ))}
        </ul>

        <p className="mt-3 text-[11px] text-zinc-500 dark:text-zinc-400">
          {APP_CONFIG.name} never silently drops attached images, files, or conversation history.
          Start a new chat or pick a compatible model instead.
        </p>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-white dark:text-zinc-900 hover:opacity-90"
          >
            Keep current model
          </button>
        </div>
      </div>
    </div>
  );
}
