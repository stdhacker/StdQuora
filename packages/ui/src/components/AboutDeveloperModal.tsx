import React from "react";
import { APP_CONFIG } from "@std-quora/shared";
import { ExternalLink, ShieldCheck, X } from "lucide-react";
import { GitHubIcon, InstagramIcon, LinkedInIcon, TelegramIcon } from "./SocialIcons.tsx";

export function AboutDeveloperModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): React.ReactElement | null {
  if (!open) return null;
  const dev = APP_CONFIG.developer;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-dev-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <h3
            id="about-dev-title"
            className="text-xs font-semibold uppercase tracking-wider text-zinc-500"
          >
            About Developer
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Close developer info"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="h-14 w-14 rounded-full bg-zinc-900 dark:bg-zinc-800 border border-emerald-500/40 flex items-center justify-center">
              <ShieldCheck className="h-7 w-7 text-emerald-400" />
            </div>
            <div>
              <h4 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">{dev.name}</h4>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{dev.role}</p>
            </div>
          </div>

          <div className="border-t border-zinc-200/70 dark:border-zinc-800/70 pt-4 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              About Me
            </p>
            <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">{dev.bio}</p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Areas of Interest
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-xs text-zinc-700 dark:text-zinc-300">
              {dev.interests.map((item) => (
                <div key={item} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-zinc-200/70 dark:border-zinc-800/70 pt-4 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Connect & Contact
            </p>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <a
                href={dev.instagram}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 hover:border-emerald-500/40 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <InstagramIcon className="h-4 w-4 text-zinc-500" />
                  <div>
                    <p className="text-[10px] text-zinc-500">Instagram</p>
                    <p className="font-semibold">{dev.instagramHandle}</p>
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
              </a>

              <a
                href={dev.github}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 hover:border-emerald-500/40 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <GitHubIcon className="h-4 w-4 text-zinc-500" />
                  <div>
                    <p className="text-[10px] text-zinc-500">GitHub</p>
                    <p className="font-semibold">{dev.githubHandle}</p>
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
              </a>

              <a
                href={dev.linkedin}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 hover:border-emerald-500/40 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <LinkedInIcon className="h-4 w-4 text-zinc-500" />
                  <div>
                    <p className="text-[10px] text-zinc-500">LinkedIn</p>
                    <p className="font-semibold">{dev.linkedinHandle}</p>
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
              </a>

              <a
                href={dev.telegram}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 hover:border-emerald-500/40 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <TelegramIcon className="h-4 w-4 text-zinc-500" />
                  <div>
                    <p className="text-[10px] text-zinc-500">Telegram</p>
                    <p className="font-semibold">{dev.telegramHandle}</p>
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
              </a>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-zinc-200/80 dark:border-zinc-800/80 text-center text-[11px] text-zinc-500">
          Designed & Developed by{" "}
          <strong className="text-zinc-800 dark:text-zinc-200">{dev.name}</strong>
        </div>
      </div>
    </div>
  );
}
