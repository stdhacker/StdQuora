import React, { useEffect, useMemo, useRef, useState } from "react";
import { PROVIDER_REGISTRY } from "@std-quora/providers";
import type { ModelInfo, ProviderConnection } from "@std-quora/shared";
import { Check, ChevronDown, Search } from "lucide-react";

function getCapabilityTags(model: ModelInfo): string[] {
  const tags: string[] = [];
  if (model.imageGeneration) tags.push("Image");
  else if (model.vision) tags.push("Vision");
  if (model.capabilities.includes("document")) tags.push("Docs");
  if (model.capabilities.includes("reasoning")) tags.push("Reason");
  return tags.slice(0, 3);
}

/**
 * Searchable, provider-grouped model selector showing verified capabilities and
 * distinguishing providers with active connections from unconfigured ones.
 */
export function ModelPickerPopover({
  selectedModel,
  models,
  connections,
  compactLabel,
  onSelectModel,
}: {
  selectedModel: ModelInfo;
  models: readonly ModelInfo[];
  connections: readonly ProviderConnection[];
  compactLabel?: string;
  onSelectModel: (modelId: string) => void;
}): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 0);
    const onOutside = (e: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const readyProviderIds = useMemo(() => {
    const ready = new Set<string>();
    for (const c of connections) {
      if (c.enabled && c.status !== "invalid-key" && c.status !== "auth-failed") {
        ready.add(c.providerId);
      }
    }
    return ready;
  }, [connections]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PROVIDER_REGISTRY.map((prov) => {
      const hasReady = readyProviderIds.has(prov.id);
      const provModels = models.filter((m) => {
        if (m.providerId !== prov.id) return false;
        if (!q) return true;
        return (
          m.displayName.toLowerCase().includes(q) ||
          m.id.toLowerCase().includes(q) ||
          prov.displayName.toLowerCase().includes(q)
        );
      });
      return { provider: prov, hasReady, models: provModels };
    })
      .filter((g) => g.models.length > 0)
      .sort((a, b) => Number(b.hasReady) - Number(a.hasReady));
  }, [models, query, readyProviderIds]);

  const isSelectedReady = readyProviderIds.has(selectedModel.providerId);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={`${selectedModel.displayName}${isSelectedReady ? "" : " (No active API connection)"}`}
        className="inline-flex items-center gap-1 sm:gap-1.5 max-w-[82px] sm:max-w-[210px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-1.5 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-cyan-500/40 transition-colors"
      >
        <span
          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
            isSelectedReady ? "bg-emerald-500" : "bg-amber-500"
          }`}
        />
        <span className="truncate">{compactLabel ?? selectedModel.displayName}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      </button>

      {open ? (
        <div
          role="listbox"
          className="absolute left-0 bottom-9 z-40 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141b29] shadow-2xl overflow-hidden text-xs"
        >
          <div className="p-2 border-b border-slate-200/70 dark:border-slate-800/70">
            <label className="relative block">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search models or providers..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/35"
              />
            </label>
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5 space-y-2">
            {grouped.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-slate-400">No models match.</p>
            ) : (
              grouped.map(({ provider, hasReady, models: provModels }) => (
                <div key={provider.id} className="space-y-0.5">
                  <div className="flex items-center justify-between px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    <span>{provider.displayName}</span>
                    <span className={hasReady ? "text-emerald-500" : "text-slate-500"}>
                      {hasReady ? "Ready" : "No key"}
                    </span>
                  </div>
                  {provModels.map((m) => {
                    const isSelected = m.id === selectedModel.id;
                    const caps = getCapabilityTags(m);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onSelectModel(m.id);
                          setOpen(false);
                          setQuery("");
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                          isSelected
                            ? "bg-cyan-500/12 text-cyan-600 dark:text-cyan-300"
                            : "hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200"
                        } ${!hasReady ? "opacity-65" : ""}`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Check
                            className={`h-3 w-3 shrink-0 ${
                              isSelected ? "opacity-100 text-cyan-500" : "opacity-0"
                            }`}
                          />
                          <span className="truncate font-medium">{m.displayName}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {caps.map((cap) => (
                            <span
                              key={cap}
                              className="rounded px-1 py-0.5 text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                            >
                              {cap}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
