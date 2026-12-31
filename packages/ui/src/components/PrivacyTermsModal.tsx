import React from "react";
import { APP_CONFIG } from "@std-quora/shared";
import { ShieldCheck, X } from "lucide-react";

export function PrivacyTermsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): React.ReactElement | null {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
    >
      <div className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-5 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-emerald-500">
            <ShieldCheck className="h-5 w-5" />
            <h3
              id="privacy-modal-title"
              className="text-sm font-semibold text-zinc-950 dark:text-zinc-50"
            >
              {APP_CONFIG.name} — Privacy Notice & Terms
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Close privacy notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
          <section className="space-y-1">
            <h4 className="font-semibold text-zinc-900 dark:text-zinc-100">
              1. Personal API Keys (BYOK) vs. Shared Gateway
            </h4>
            <p>
              In <strong>{APP_CONFIG.releaseChannel}</strong>, {APP_CONFIG.name} runs in BYOK-only
              mode. Requests are sent directly using <strong>Your personal API key</strong> to the
              selected provider (e.g., Google Gemini). If a project-owned{" "}
              <strong>Shared connection</strong> is enabled in a future deployment, traffic passes
              through the Cloudflare Workers gateway subject to strict rate and daily spending caps.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-zinc-900 dark:text-zinc-100">
              2. Prompts, Files & Analytics
            </h4>
            <p>
              Prompts, images, and document excerpts are transmitted only to the AI provider you
              select and approve. Local conversation history and usage counts are stored on your
              device. {APP_CONFIG.name} does not log prompt contents or raw API keys in analytics.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-zinc-900 dark:text-zinc-100">
              3. Acceptable Use & Provider Terms
            </h4>
            <p>
              You remain responsible for complying with each upstream provider&apos;s Terms of
              Service and usage limits. Automated account creation, credential farming, or bypassing
              safety policies is prohibited.
            </p>
          </section>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-1.5 text-xs font-medium text-white dark:text-zinc-900"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
