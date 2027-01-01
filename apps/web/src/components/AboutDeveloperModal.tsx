import React from "react";
import { APP_CONFIG } from "@std-quora/shared";
import {
  CloseIcon,
  ExternalLinkIcon,
  GitHubIcon,
  InstagramIcon,
  LinkedInIcon,
  TelegramIcon,
  UserIcon,
} from "./Icons.tsx";

export function AboutDeveloperModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): React.ReactElement | null {
  if (!open) return null;
  const dev = APP_CONFIG.developer;

  const links = [
    { label: "GitHub", handle: dev.githubHandle, url: dev.github, icon: GitHubIcon },
    { label: "LinkedIn", handle: dev.linkedinHandle, url: dev.linkedin, icon: LinkedInIcon },
    { label: "Telegram", handle: dev.telegramHandle, url: dev.telegram, icon: TelegramIcon },
    { label: "Instagram", handle: dev.instagramHandle, url: dev.instagram, icon: InstagramIcon },
  ];

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-dev-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#111927] text-emerald-500">
              <UserIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 id="about-dev-title" className="text-base font-semibold tracking-tight">
                {dev.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{dev.role}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close developer dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Creator &amp; maintainer of {APP_CONFIG.name}. Connect via the official channels below:
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.label}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111927] px-3 py-2.5 text-xs hover:border-cyan-500/40 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">{item.label}</div>
                    <div className="text-[11px] text-slate-500 truncate">{item.handle}</div>
                  </div>
                </div>
                <ExternalLinkIcon className="h-3 w-3 text-slate-400 shrink-0" />
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
