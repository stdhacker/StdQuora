import React, { useMemo, useState } from "react";
import {
  aggregateUsageByDate,
  aggregateUsageByModel,
  computeConnectionUsageMap,
  summarizeUsage,
  type ConnectionUsageObservation,
} from "@std-quora/quota";
import type { ConnectionStatus, ProviderConnection } from "@std-quora/shared";
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Gauge,
  Info,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { MOCK_PROVIDERS } from "../mock/mockData.ts";
import type { WorkspaceStore } from "../state/useWorkspaceStore.ts";
import { getHealthBadgeMeta } from "./ConnectionsView.tsx";

const USAGE_PAGE_SIZE = 24;

type UsageSortKey = "highest-usage" | "lowest-remaining" | "alpha" | "last-used";
type StatusFilterKey =
  "all" | "healthy" | "quota-exhausted" | "rate-limited" | "errors" | "disabled" | "unknown";
type TimeRangeKey = "today" | "7d" | "30d" | "90d" | "custom";
type AnalyticsMetric =
  "totalTokens" | "promptTokens" | "completionTokens" | "requests" | "failedRequests";

export function UsageView({ store }: { store: WorkspaceStore }): React.ReactElement {
  const [activeTab, setActiveTab] = useState<"analytics" | "lab">("analytics");
  const [benchPrompt, setBenchPrompt] = useState(
    "Explain the difference between symmetric and asymmetric encryption in 3 bullet points.",
  );
  const [benchModelIds, setBenchModelIds] = useState<string[]>(() =>
    store.models
      .filter((m) => !m.imageGeneration)
      .slice(0, 2)
      .map((m) => m.id),
  );
  const [inspectedBenchOutput, setInspectedBenchOutput] = useState<{
    title: string;
    prompt: string;
    text: string;
  } | null>(null);

  // Filters & sorting for connections
  const [searchQuery, setSearchQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>("all");
  const [sortBy, setSortBy] = useState<UsageSortKey>("highest-usage");
  const [visibleLimit, setVisibleLimit] = useState(USAGE_PAGE_SIZE);

  // Collapsible provider & account groups
  const [collapsedProviders, setCollapsedProviders] = useState<Set<string>>(new Set());
  const [collapsedAccounts, setCollapsedAccounts] = useState<Set<string>>(new Set());

  // Connection Detail drawer + local allowance cap editor
  const [detailConnId, setDetailConnId] = useState<string | null>(null);
  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [tokenCapInput, setTokenCapInput] = useState("");
  const [reqCapInput, setReqCapInput] = useState("");

  // Analytics state
  const [granularity, setGranularity] = useState<"daily" | "weekly" | "monthly">("daily");
  const [timeRange, setTimeRange] = useState<TimeRangeKey>("7d");
  const [customStartDate, setCustomStartDate] = useState(() =>
    new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10),
  );
  const [customEndDate, setCustomEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [analyticsMetric, setAnalyticsMetric] = useState<AnalyticsMetric>("totalTokens");
  const [analyticsProvider, setAnalyticsProvider] = useState("all");
  const [analyticsAccount, setAnalyticsAccount] = useState("all");
  const [analyticsConnectionId, setAnalyticsConnectionId] = useState("all");
  const [analyticsModelId, setAnalyticsModelId] = useState("all");

  const summary = useMemo(() => summarizeUsage(store.usageEvents), [store.usageEvents]);
  const usageByConn = useMemo(
    () => computeConnectionUsageMap(store.connections, store.usageEvents, store.localLimits),
    [store.connections, store.usageEvents, store.localLimits],
  );

  // Distinct dropdown options for accounts & projects
  const distinctAccounts = useMemo(() => {
    const set = new Set<string>();
    for (const c of store.connections) {
      if (c.accountIdentity?.trim()) set.add(c.accountIdentity.trim());
    }
    return [...set].sort();
  }, [store.connections]);

  const distinctProjects = useMemo(() => {
    const set = new Set<string>();
    for (const c of store.connections) {
      const p = [c.projectLabel, c.projectId].filter(Boolean).join(" · ");
      if (p) set.add(p);
    }
    return [...set].sort();
  }, [store.connections]);

  // Overview stats
  const overviewStats = useMemo(() => {
    let healthy = 0;
    let exhausted = 0;
    let rateLimited = 0;
    let withErrors = 0;
    for (const c of store.connections) {
      if (c.status === "healthy") healthy += 1;
      else if (c.status === "quota-exhausted") exhausted += 1;
      else if (c.status === "rate-limited") rateLimited += 1;
      if (
        c.status === "invalid-key" ||
        c.status === "auth-failed" ||
        c.status === "network-error" ||
        c.status === "temporarily-unavailable" ||
        c.status === "quota-exhausted" ||
        c.status === "rate-limited"
      ) {
        withErrors += 1;
      }
    }
    return {
      totalConnections: store.connections.length,
      healthy,
      exhausted,
      rateLimited,
      withErrors,
    };
  }, [store.connections]);

  const matchesStatusFilter = (status: ConnectionStatus): boolean => {
    if (statusFilter === "all") return true;
    if (statusFilter === "errors") {
      return (
        status === "invalid-key" ||
        status === "auth-failed" ||
        status === "network-error" ||
        status === "temporarily-unavailable" ||
        status === "quota-exhausted" ||
        status === "rate-limited"
      );
    }
    return status === statusFilter;
  };

  // Filtered and sorted connections
  const filteredConnections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = store.connections.filter((c) => {
      if (providerFilter !== "all" && c.providerId !== providerFilter) return false;
      if (accountFilter !== "all" && (c.accountIdentity ?? "").trim() !== accountFilter) {
        return false;
      }
      const projStr = [c.projectLabel, c.projectId].filter(Boolean).join(" · ");
      if (projectFilter !== "all" && projStr !== projectFilter) return false;
      if (!matchesStatusFilter(c.status)) return false;
      if (!q) return true;
      return (
        c.label.toLowerCase().includes(q) ||
        (c.accountIdentity ?? "").toLowerCase().includes(q) ||
        projStr.toLowerCase().includes(q) ||
        c.providerId.toLowerCase().includes(q) ||
        c.maskedSuffix.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const ua = usageByConn[a.id];
      const ub = usageByConn[b.id];
      if (sortBy === "alpha") {
        return (a.accountIdentity || a.label).localeCompare(b.accountIdentity || b.label);
      }
      if (sortBy === "last-used") {
        const ta = ua?.lastRequestAt ? Date.parse(ua.lastRequestAt) : 0;
        const tb = ub?.lastRequestAt ? Date.parse(ub.lastRequestAt) : 0;
        return tb - ta;
      }
      if (sortBy === "lowest-remaining") {
        const ra =
          ua?.remainingQuotaValue ?? ua?.locallyEstimatedRemainingTokens ?? Number.MAX_SAFE_INTEGER;
        const rb =
          ub?.remainingQuotaValue ?? ub?.locallyEstimatedRemainingTokens ?? Number.MAX_SAFE_INTEGER;
        return ra - rb;
      }
      // highest-usage
      const pa = ua?.usagePercentage ?? -1;
      const pb = ub?.usagePercentage ?? -1;
      if (pa !== pb) return pb - pa;
      return (ub?.observedTotalTokens ?? 0) - (ua?.observedTotalTokens ?? 0);
    });
  }, [
    store.connections,
    usageByConn,
    searchQuery,
    providerFilter,
    accountFilter,
    projectFilter,
    statusFilter,
    sortBy,
  ]);

  const visibleConnections = useMemo(
    () => filteredConnections.slice(0, visibleLimit),
    [filteredConnections, visibleLimit],
  );

  // Provider -> Account Identity -> Connections
  const groupedHierarchy = useMemo(() => {
    const provMap = new Map<string, Map<string, ProviderConnection[]>>();
    for (const c of visibleConnections) {
      const acctKey = c.accountIdentity?.trim() || "Unassigned / Standalone Key";
      const acctMap = provMap.get(c.providerId) ?? new Map<string, ProviderConnection[]>();
      const list = acctMap.get(acctKey) ?? [];
      list.push(c);
      acctMap.set(acctKey, list);
      provMap.set(c.providerId, acctMap);
    }
    return [...provMap.entries()].map(([pid, acctMap]) => ({
      providerId: pid,
      accounts: [...acctMap.entries()],
    }));
  }, [visibleConnections]);

  // Analytics filtered events
  const analyticsEvents = useMemo(() => {
    const now = Date.now();
    const daysMs =
      timeRange === "today"
        ? 86_400_000
        : timeRange === "7d"
          ? 7 * 86_400_000
          : timeRange === "30d"
            ? 30 * 86_400_000
            : timeRange === "90d"
              ? 90 * 86_400_000
              : null;

    const connById = new Map(store.connections.map((c) => [c.id, c]));

    return store.usageEvents.filter((evt) => {
      if (analyticsProvider !== "all" && evt.providerId !== analyticsProvider) return false;
      if (analyticsConnectionId !== "all" && evt.connectionId !== analyticsConnectionId)
        return false;
      if (analyticsModelId !== "all" && evt.modelId !== analyticsModelId) return false;
      if (analyticsAccount !== "all") {
        const c = connById.get(evt.connectionId);
        if ((c?.accountIdentity ?? "").trim() !== analyticsAccount) return false;
      }
      if (timeRange === "custom") {
        const day = evt.timestamp.slice(0, 10);
        if (customStartDate && day < customStartDate) return false;
        if (customEndDate && day > customEndDate) return false;
      } else if (timeRange === "today") {
        if (evt.timestamp.slice(0, 10) !== new Date().toISOString().slice(0, 10)) return false;
      } else if (daysMs !== null) {
        if (Date.parse(evt.timestamp) < now - daysMs) return false;
      }
      return true;
    });
  }, [
    store.usageEvents,
    store.connections,
    analyticsProvider,
    analyticsAccount,
    analyticsConnectionId,
    analyticsModelId,
    timeRange,
    customStartDate,
    customEndDate,
  ]);

  const analyticsBuckets = useMemo(() => {
    const daysCount =
      timeRange === "today"
        ? 1
        : timeRange === "7d"
          ? 7
          : timeRange === "30d"
            ? 30
            : timeRange === "90d"
              ? 90
              : Math.max(
                  1,
                  Math.min(
                    120,
                    Math.ceil(
                      (Date.parse(customEndDate || new Date().toISOString().slice(0, 10)) -
                        Date.parse(customStartDate || new Date().toISOString().slice(0, 10))) /
                        86_400_000,
                    ) + 1,
                  ),
                );
    const endIso =
      timeRange === "custom" && customEndDate
        ? `${customEndDate}T23:59:59.000Z`
        : new Date().toISOString();
    return aggregateUsageByDate(analyticsEvents, daysCount, endIso, granularity);
  }, [analyticsEvents, timeRange, customStartDate, customEndDate, granularity]);

  const maxBucketVal = useMemo(
    () => Math.max(1, ...analyticsBuckets.map((b) => b[analyticsMetric])),
    [analyticsBuckets, analyticsMetric],
  );

  const modelUsageBuckets = useMemo(
    () => aggregateUsageByModel(analyticsEvents),
    [analyticsEvents],
  );

  const detailConn = useMemo(
    () => store.connections.find((c) => c.id === detailConnId) ?? null,
    [store.connections, detailConnId],
  );
  const detailUsage: ConnectionUsageObservation | null = detailConn
    ? (usageByConn[detailConn.id] ?? null)
    : null;

  const toggleProviderCollapse = (pid: string): void => {
    setCollapsedProviders((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  };

  const toggleAccountCollapse = (key: string): void => {
    setCollapsedAccounts((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const openLimitEditor = (connId: string): void => {
    const existing = store.localLimits.find((l) => l.connectionId === connId);
    setEditingLimitId(connId);
    setTokenCapInput(existing?.dailyTokenLimit ? String(existing.dailyTokenLimit) : "");
    setReqCapInput(existing?.dailyRequestLimit ? String(existing.dailyRequestLimit) : "");
  };

  const saveLimitEditor = (connId: string): void => {
    const tokenCap = tokenCapInput.trim() ? Number(tokenCapInput) : undefined;
    const reqCap = reqCapInput.trim() ? Number(reqCapInput) : undefined;
    store.saveLocalAllowance(
      connId,
      tokenCap && Number.isFinite(tokenCap) && tokenCap > 0 ? tokenCap : null,
      reqCap && Number.isFinite(reqCap) && reqCap > 0 ? reqCap : null,
    );
    setEditingLimitId(null);
  };

  const metricLabels: Record<AnalyticsMetric, string> = {
    totalTokens: "Total tokens",
    promptTokens: "Input tokens",
    completionTokens: "Output tokens",
    requests: "Requests",
    failedRequests: "Failed requests",
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Usage Intelligence</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Per-account telemetry, quota tracking, historical analytics, and model benchmarks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab("analytics")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition-colors ${
                  activeTab === "analytics"
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Overview & Analytics
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("lab")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition-colors ${
                  activeTab === "lab"
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Gauge className="h-3.5 w-3.5" />
                Performance Lab
              </button>
            </div>
            {activeTab === "analytics" ? (
              <>
                <button
                  type="button"
                  disabled={store.healthRefreshing || store.connections.length === 0}
                  onClick={() => void store.refreshConnectionsHealth()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800/70 disabled:opacity-45 transition-colors"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${store.healthRefreshing ? "animate-spin" : ""}`}
                  />
                  {store.healthRefreshing ? "Refreshing..." : "Refresh status"}
                </button>
                {store.localLimits.length > 0 ? (
                  <button
                    type="button"
                    onClick={store.resetLocalEstimates}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Clear local caps
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>

        {activeTab === "lab" ? (
          <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-5 space-y-4 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Model Performance Lab</h3>
                  <p className="text-[11px] text-slate-500">
                    Measure time-to-first-token (TTFT), total duration, and provider-reported tokens
                    for your exact test prompt.
                  </p>
                </div>
                {store.benchmarkSessions.length > 0 ? (
                  <button
                    type="button"
                    onClick={store.clearBenchmarkHistory}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-[11px] text-slate-500 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear history
                  </button>
                ) : null}
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-[#0b0f17] px-3 py-2 text-[11px] text-slate-500">
                Note: Results reflect this specific prompt, your current network latency, and live
                provider load — not general model quality.
              </div>

              <label className="block space-y-1.5">
                <span className="font-medium">Test Prompt</span>
                <textarea
                  rows={3}
                  value={benchPrompt}
                  onChange={(e) => setBenchPrompt(e.target.value)}
                  placeholder="Enter a reproducible benchmark prompt..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] p-3 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/35"
                />
              </label>

              <div className="space-y-2">
                <span className="font-medium block">
                  Select up to 6 models ({benchModelIds.length} selected)
                </span>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                  {store.models
                    .filter((m) => !m.imageGeneration)
                    .map((m) => {
                      const checked = benchModelIds.includes(m.id);
                      const hasConn = store.connections.some(
                        (c) =>
                          c.providerId === m.providerId &&
                          c.enabled &&
                          c.status !== "invalid-key" &&
                          c.status !== "auth-failed",
                      );
                      return (
                        <label
                          key={m.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 cursor-pointer transition-colors ${
                            checked
                              ? "border-emerald-500/50 bg-emerald-500/8"
                              : "border-slate-200/80 dark:border-slate-800/80"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                if (checked) {
                                  setBenchModelIds((prev) => prev.filter((id) => id !== m.id));
                                } else if (benchModelIds.length < 6) {
                                  setBenchModelIds((prev) => [...prev, m.id]);
                                }
                              }}
                            />
                            <span className="truncate font-medium">{m.displayName}</span>
                          </div>
                          <span
                            className={`text-[10px] shrink-0 ${
                              hasConn ? "text-emerald-500" : "text-slate-400"
                            }`}
                          >
                            {hasConn ? "Ready" : "No key"}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={
                    store.benchmarkRunning || !benchPrompt.trim() || benchModelIds.length === 0
                  }
                  onClick={() => void store.runModelBenchmark(benchPrompt, benchModelIds)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 px-4 py-2 text-xs font-medium text-slate-950 transition-colors"
                >
                  <Play className="h-3.5 w-3.5" />
                  {store.benchmarkRunning ? "Running benchmark..." : "Run Benchmark"}
                </button>
              </div>
            </section>

            {/* Benchmark History Runs */}
            {store.benchmarkSessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                No benchmark runs yet. Choose models and click <strong>Run Benchmark</strong> to
                record live TTFT and response timings.
              </div>
            ) : (
              <div className="space-y-4">
                {store.benchmarkSessions.map((run) => (
                  <section
                    key={run.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-medium truncate max-w-2xl">{run.prompt}</div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {new Date(run.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-400">
                            <th className="py-1.5 pr-3 font-medium">Model</th>
                            <th className="py-1.5 pr-3 font-medium">Provider / Connection</th>
                            <th className="py-1.5 pr-3 font-medium text-right">TTFT</th>
                            <th className="py-1.5 pr-3 font-medium text-right">Total Time</th>
                            <th className="py-1.5 pr-3 font-medium text-right">Tokens</th>
                            <th className="py-1.5 pr-3 font-medium">Status</th>
                            <th className="py-1.5 font-medium text-right">Output</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 tabular-nums">
                          {run.results.map((r) => (
                            <tr key={`${run.id}-${r.modelId}`}>
                              <td className="py-2 pr-3 font-medium">{r.modelDisplayName}</td>
                              <td className="py-2 pr-3 text-slate-500">
                                {r.providerId}
                                {r.connectionLabel ? ` · ${r.connectionLabel}` : ""}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {r.ttftMs !== null ? `${r.ttftMs} ms` : "Unavailable"}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {r.totalMs > 0 ? `${r.totalMs} ms` : "—"}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {r.totalTokens !== null
                                  ? r.totalTokens.toLocaleString()
                                  : "Unavailable"}
                              </td>
                              <td className="py-2 pr-3">
                                {r.status === "success" ? (
                                  <span className="text-emerald-500 font-medium">Success</span>
                                ) : (
                                  <span
                                    title={r.errorMessage}
                                    className="text-rose-500 font-medium"
                                  >
                                    Failed
                                  </span>
                                )}
                              </td>
                              <td className="py-2 text-right">
                                {r.outputPreview || r.errorMessage ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectedBenchOutput({
                                        title: `${r.modelDisplayName} (${r.providerModelId})`,
                                        prompt: run.prompt,
                                        text: r.outputPreview || r.errorMessage || "",
                                      })
                                    }
                                    className="text-cyan-500 hover:underline"
                                  >
                                    Inspect
                                  </button>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* 8 Overview Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-3.5">
                <div className="text-[11px] text-slate-400">Total connections</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {overviewStats.totalConnections}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-3.5">
                <div className="text-[11px] text-slate-400">Healthy</div>
                <div className="mt-1 text-lg font-semibold text-emerald-500 tabular-nums">
                  {overviewStats.healthy}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-3.5">
                <div className="text-[11px] text-slate-400">Exhausted</div>
                <div className="mt-1 text-lg font-semibold text-rose-500 tabular-nums">
                  {overviewStats.exhausted}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-3.5">
                <div className="text-[11px] text-slate-400">Rate-limited</div>
                <div className="mt-1 text-lg font-semibold text-amber-500 tabular-nums">
                  {overviewStats.rateLimited}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-3.5">
                <div className="text-[11px] text-slate-400">With errors</div>
                <div className="mt-1 text-lg font-semibold text-orange-500 tabular-nums">
                  {overviewStats.withErrors}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-3.5">
                <div className="text-[11px] text-slate-400">Tracked requests</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {summary.observedRequests.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-3.5">
                <div className="text-[11px] text-slate-400">Total input tokens</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {summary.observedPromptTokens.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-3.5">
                <div className="text-[11px] text-slate-400">Total output tokens</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {summary.observedCompletionTokens.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Account-Wise Connections Usage & Quota */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Account & Connection Usage ({filteredConnections.length})
                </h3>
              </div>

              {/* Search, Filter & Sort Toolbar */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative flex-1 min-w-[200px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setVisibleLimit(USAGE_PAGE_SIZE);
                    }}
                    placeholder="Search account, project, or connection..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/35"
                  />
                </label>
                <select
                  value={providerFilter}
                  onChange={(e) => {
                    setProviderFilter(e.target.value);
                    setVisibleLimit(USAGE_PAGE_SIZE);
                  }}
                  aria-label="Provider filter"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5 text-xs"
                >
                  <option value="all">All providers</option>
                  {MOCK_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName}
                    </option>
                  ))}
                </select>
                {distinctAccounts.length > 0 ? (
                  <select
                    value={accountFilter}
                    onChange={(e) => {
                      setAccountFilter(e.target.value);
                      setVisibleLimit(USAGE_PAGE_SIZE);
                    }}
                    aria-label="Account filter"
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">All accounts</option>
                    {distinctAccounts.map((acc) => (
                      <option key={acc} value={acc}>
                        {acc}
                      </option>
                    ))}
                  </select>
                ) : null}
                {distinctProjects.length > 0 ? (
                  <select
                    value={projectFilter}
                    onChange={(e) => {
                      setProjectFilter(e.target.value);
                      setVisibleLimit(USAGE_PAGE_SIZE);
                    }}
                    aria-label="Project filter"
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">All projects</option>
                    {distinctProjects.map((proj) => (
                      <option key={proj} value={proj}>
                        {proj}
                      </option>
                    ))}
                  </select>
                ) : null}
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as StatusFilterKey);
                    setVisibleLimit(USAGE_PAGE_SIZE);
                  }}
                  aria-label="Status filter"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5 text-xs"
                >
                  <option value="all">All statuses</option>
                  <option value="healthy">Healthy</option>
                  <option value="quota-exhausted">Exhausted</option>
                  <option value="rate-limited">Rate-limited</option>
                  <option value="errors">With errors</option>
                  <option value="disabled">Disabled</option>
                  <option value="unknown">Unknown</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as UsageSortKey)}
                  aria-label="Sort connections"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5 text-xs"
                >
                  <option value="highest-usage">Highest usage</option>
                  <option value="lowest-remaining">Lowest remaining</option>
                  <option value="alpha">Alphabetical</option>
                  <option value="last-used">Last used</option>
                </select>
              </div>

              {store.connections.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/60 dark:bg-[#101622]/60 p-8 text-center text-xs text-slate-500">
                  No API connections configured yet. Add connections in API Keys to track usage.
                </div>
              ) : groupedHierarchy.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-6 text-center text-xs text-slate-500">
                  No connections match your filters.
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedHierarchy.map(({ providerId, accounts }) => {
                    const provMeta = MOCK_PROVIDERS.find((p) => p.id === providerId);
                    const provCollapsed = collapsedProviders.has(providerId);
                    const totalForProv = store.connections.filter(
                      (c) => c.providerId === providerId,
                    ).length;

                    return (
                      <div
                        key={providerId}
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => toggleProviderCollapse(providerId)}
                          className="w-full flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0d121d] text-left hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            {provCollapsed ? (
                              <ChevronRight className="h-4 w-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-slate-400" />
                            )}
                            <span className="text-xs font-semibold uppercase tracking-wide">
                              {provMeta?.displayName ?? providerId} — {totalForProv} connection
                              {totalForProv === 1 ? "" : "s"}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 capitalize">
                            Scope: {provMeta?.quotaScope ?? "account"}
                          </span>
                        </button>

                        {!provCollapsed ? (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                            {accounts.map(([accountName, conns]) => {
                              const acctCollapseKey = `${providerId}::${accountName}`;
                              const acctCollapsed = collapsedAccounts.has(acctCollapseKey);

                              return (
                                <div key={acctCollapseKey} className="bg-transparent">
                                  <button
                                    type="button"
                                    onClick={() => toggleAccountCollapse(acctCollapseKey)}
                                    className="w-full flex items-center justify-between px-4 py-2 text-left bg-slate-50/40 dark:bg-[#0e1420]/60 hover:bg-slate-100/60 dark:hover:bg-slate-800/30 text-xs"
                                  >
                                    <div className="flex items-center gap-2">
                                      {acctCollapsed ? (
                                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                                      ) : (
                                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                      )}
                                      <span className="font-medium text-cyan-600 dark:text-cyan-400">
                                        {accountName}
                                      </span>
                                      <span className="text-[10px] text-slate-400">
                                        ({conns.length} connection{conns.length === 1 ? "" : "s"})
                                      </span>
                                    </div>
                                  </button>

                                  {!acctCollapsed ? (
                                    <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                      {conns.map((conn) => {
                                        const obs = usageByConn[conn.id]!;
                                        const badge = getHealthBadgeMeta(conn.status);
                                        const pct = obs.usagePercentage;
                                        const remPct = pct !== null ? Math.max(0, 100 - pct) : null;

                                        return (
                                          <div key={conn.id} className="p-4 space-y-2.5 text-xs">
                                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                              <div className="min-w-0 space-y-0.5">
                                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                  <span
                                                    className={`h-2 w-2 rounded-full shrink-0 ${badge.dotClassName}`}
                                                    title={badge.label}
                                                  />
                                                  <button
                                                    type="button"
                                                    onClick={() => setDetailConnId(conn.id)}
                                                    className="font-medium hover:text-cyan-400 text-left truncate"
                                                  >
                                                    {conn.label}
                                                  </button>
                                                  <span className="text-[11px] text-slate-500">
                                                    {badge.label}
                                                  </span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                                                  {conn.projectLabel || conn.projectId ? (
                                                    <span>
                                                      {[conn.projectLabel, conn.projectId]
                                                        .filter(Boolean)
                                                        .join(" / ")}
                                                    </span>
                                                  ) : null}
                                                  <code className="text-[10px] font-mono text-slate-400">
                                                    {conn.maskedSuffix}
                                                  </code>
                                                </div>
                                              </div>

                                              <div className="flex items-center gap-1.5 shrink-0">
                                                <button
                                                  type="button"
                                                  onClick={() => openLimitEditor(conn.id)}
                                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2 py-1 text-[10px] text-slate-500 hover:text-slate-200"
                                                >
                                                  <SlidersHorizontal className="h-3 w-3" />
                                                  Local cap
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setDetailConnId(conn.id)}
                                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2 py-1 text-[10px] hover:border-cyan-500/40 hover:text-cyan-400"
                                                >
                                                  <Info className="h-3 w-3" />
                                                  Details
                                                </button>
                                              </div>
                                            </div>

                                            {/* Quota Bar & Percentage (only shown if provider-reported or user set a local cap) */}
                                            <div className="space-y-1.5">
                                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                                <div className="flex flex-wrap items-center gap-2">
                                                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-500">
                                                    {obs.quotaBasis === "provider-reported"
                                                      ? "Provider quota"
                                                      : obs.quotaBasis === "estimated"
                                                        ? "Estimated local cap"
                                                        : "Local telemetry"}
                                                  </span>
                                                  {pct !== null && remPct !== null ? (
                                                    <span className="font-medium tabular-nums">
                                                      Used: {pct}% · Remaining: {remPct}%
                                                    </span>
                                                  ) : (
                                                    <span className="text-slate-400">
                                                      Quota information unavailable
                                                    </span>
                                                  )}
                                                  {obs.usedQuotaValue !== null &&
                                                  obs.totalQuotaValue !== null ? (
                                                    <span className="text-slate-400 tabular-nums">
                                                      ({obs.usedQuotaValue.toLocaleString()} /{" "}
                                                      {obs.totalQuotaValue.toLocaleString()})
                                                    </span>
                                                  ) : null}
                                                </div>
                                                {obs.resetTime ? (
                                                  <span className="text-[10px] text-slate-400 tabular-nums">
                                                    Resets:{" "}
                                                    {new Date(obs.resetTime).toLocaleString()}
                                                  </span>
                                                ) : null}
                                              </div>

                                              {pct !== null ? (
                                                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                                  <div
                                                    className={`h-full transition-all ${
                                                      pct >= 90
                                                        ? "bg-rose-500"
                                                        : pct >= 70
                                                          ? "bg-amber-500"
                                                          : "bg-emerald-500"
                                                    }`}
                                                    style={{ width: `${Math.min(100, pct)}%` }}
                                                  />
                                                </div>
                                              ) : null}
                                            </div>

                                            {/* Locally tracked telemetry line */}
                                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                                              <span>
                                                Requests: {obs.observedRequests.toLocaleString()} (
                                                {obs.successfulRequests} ok / {obs.failedRequests}{" "}
                                                err)
                                              </span>
                                              <span>·</span>
                                              <span>
                                                Tokens: {obs.observedTotalTokens.toLocaleString()}{" "}
                                                (In {obs.observedPromptTokens.toLocaleString()} /
                                                Out {obs.observedCompletionTokens.toLocaleString()})
                                              </span>
                                              <span>·</span>
                                              <span>
                                                Today: {obs.tokensToday.toLocaleString()} tok
                                              </span>
                                              <span>·</span>
                                              <span>
                                                Last used:{" "}
                                                {obs.lastRequestAt
                                                  ? new Date(obs.lastRequestAt).toLocaleString()
                                                  : "Never"}
                                              </span>
                                              {obs.lastRefreshedAt ? (
                                                <>
                                                  <span>·</span>
                                                  <span>
                                                    Refreshed:{" "}
                                                    {new Date(obs.lastRefreshedAt).toLocaleString()}
                                                  </span>
                                                </>
                                              ) : null}
                                            </div>

                                            {editingLimitId === conn.id ? (
                                              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                                                <input
                                                  type="number"
                                                  min={0}
                                                  value={tokenCapInput}
                                                  onChange={(e) => setTokenCapInput(e.target.value)}
                                                  placeholder="Daily token cap"
                                                  className="w-36 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1 text-xs"
                                                />
                                                <input
                                                  type="number"
                                                  min={0}
                                                  value={reqCapInput}
                                                  onChange={(e) => setReqCapInput(e.target.value)}
                                                  placeholder="Daily req cap"
                                                  className="w-36 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1 text-xs"
                                                />
                                                <button
                                                  type="button"
                                                  onClick={() => saveLimitEditor(conn.id)}
                                                  className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-medium text-slate-950"
                                                >
                                                  Save estimate
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setEditingLimitId(null)}
                                                  className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-xs"
                                                >
                                                  Cancel
                                                </button>
                                              </div>
                                            ) : null}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}

                  {filteredConnections.length > visibleLimit ? (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + USAGE_PAGE_SIZE)}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-4 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Show more ({filteredConnections.length - visibleLimit} remaining)
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </section>

            {/* Interactive Usage Analytics Section */}
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#101622] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-cyan-400" />
                  <div>
                    <h3 className="text-sm font-semibold">Usage Analytics</h3>
                    <p className="text-[11px] text-slate-400">
                      Persisted local history across daily, weekly, and monthly windows.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {(["daily", "weekly", "monthly"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGranularity(g)}
                      className={`rounded-lg px-2.5 py-1 capitalize transition-colors ${
                        granularity === g
                          ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-medium"
                          : "border border-slate-200 dark:border-slate-800 text-slate-500"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* Analytics Filters */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={timeRange}
                  onChange={(e) => setTimeRange(e.target.value as TimeRangeKey)}
                  aria-label="Time window"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5"
                >
                  <option value="today">Today</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                  <option value="90d">Last 90 days</option>
                  <option value="custom">Custom range</option>
                </select>

                {timeRange === "custom" ? (
                  <>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5"
                    />
                    <span className="text-slate-400">to</span>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5"
                    />
                  </>
                ) : null}

                <select
                  value={analyticsMetric}
                  onChange={(e) => setAnalyticsMetric(e.target.value as AnalyticsMetric)}
                  aria-label="Analytics metric"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5"
                >
                  <option value="totalTokens">Total tokens</option>
                  <option value="promptTokens">Input tokens</option>
                  <option value="completionTokens">Output tokens</option>
                  <option value="requests">Requests</option>
                  <option value="failedRequests">Failed requests</option>
                </select>

                <select
                  value={analyticsProvider}
                  onChange={(e) => setAnalyticsProvider(e.target.value)}
                  aria-label="Analytics provider filter"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5"
                >
                  <option value="all">All providers</option>
                  {MOCK_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName}
                    </option>
                  ))}
                </select>

                {distinctAccounts.length > 0 ? (
                  <select
                    value={analyticsAccount}
                    onChange={(e) => setAnalyticsAccount(e.target.value)}
                    aria-label="Analytics account filter"
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5"
                  >
                    <option value="all">All accounts</option>
                    {distinctAccounts.map((acc) => (
                      <option key={acc} value={acc}>
                        {acc}
                      </option>
                    ))}
                  </select>
                ) : null}

                <select
                  value={analyticsConnectionId}
                  onChange={(e) => setAnalyticsConnectionId(e.target.value)}
                  aria-label="Analytics connection filter"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5 max-w-[200px]"
                >
                  <option value="all">All connections</option>
                  {store.connections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.accountIdentity ? `${c.accountIdentity} · ` : ""}
                      {c.label} ({c.maskedSuffix})
                    </option>
                  ))}
                </select>

                <select
                  value={analyticsModelId}
                  onChange={(e) => setAnalyticsModelId(e.target.value)}
                  aria-label="Analytics model filter"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-2.5 py-1.5 max-w-[200px]"
                >
                  <option value="all">All models</option>
                  {store.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Smooth SVG Gradient Area/Line Graph */}
              <div className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#0b0f17] p-4">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-3">
                  <span>{metricLabels[analyticsMetric]}</span>
                  <span className="tabular-nums">
                    Window total:{" "}
                    {analyticsBuckets
                      .reduce((acc, b) => acc + b[analyticsMetric], 0)
                      .toLocaleString()}
                  </span>
                </div>
                {(() => {
                  const count = Math.max(1, analyticsBuckets.length);
                  const w = 720;
                  const h = 160;
                  const padX = 24;
                  const padY = 18;
                  const innerW = w - padX * 2;
                  const innerH = h - padY * 2;
                  const pts = analyticsBuckets.map((b, i) => {
                    const x = count === 1 ? w / 2 : padX + (i / (count - 1)) * innerW;
                    const val = b[analyticsMetric];
                    const y = padY + innerH - (val / maxBucketVal) * innerH;
                    return { x, y, val, b };
                  });
                  const linePath = pts
                    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                    .join(" ");
                  const areaPath =
                    pts.length > 0
                      ? `${linePath} L ${pts[pts.length - 1]!.x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${pts[0]!.x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
                      : "";
                  const strokeCol = analyticsMetric === "failedRequests" ? "#f43f5e" : "#22d3ee";

                  return (
                    <div className="space-y-1.5">
                      <svg
                        viewBox={`0 0 ${w} ${h}`}
                        className="w-full h-44 overflow-visible"
                        role="img"
                        aria-label={`${metricLabels[analyticsMetric]} trend chart`}
                      >
                        <defs>
                          <linearGradient id="usage-area-grad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={strokeCol} stopOpacity="0.32" />
                            <stop offset="100%" stopColor={strokeCol} stopOpacity="0.01" />
                          </linearGradient>
                        </defs>
                        {[0.25, 0.5, 0.75, 1].map((frac) => {
                          const gy = padY + innerH * (1 - frac);
                          return (
                            <line
                              key={frac}
                              x1={padX}
                              y1={gy}
                              x2={w - padX}
                              y2={gy}
                              stroke="currentColor"
                              strokeOpacity="0.08"
                              strokeDasharray="4 4"
                            />
                          );
                        })}
                        {areaPath ? <path d={areaPath} fill="url(#usage-area-grad)" /> : null}
                        {linePath ? (
                          <path
                            d={linePath}
                            fill="none"
                            stroke={strokeCol}
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ) : null}
                        {pts.map((p) => (
                          <g key={p.b.date}>
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={p.val > 0 ? 4 : 2.5}
                              fill={p.val > 0 ? strokeCol : "#475569"}
                            >
                              <title>
                                {`${p.b.label}: ${p.val.toLocaleString()} ${metricLabels[analyticsMetric]} (${p.b.requests} req, ${p.b.failedRequests} failed)`}
                              </title>
                            </circle>
                          </g>
                        ))}
                      </svg>
                      <div className="flex justify-between px-4 text-[10px] text-slate-400 tabular-nums">
                        {analyticsBuckets.map((b, idx) =>
                          analyticsBuckets.length <= 14 ||
                          idx % Math.ceil(analyticsBuckets.length / 7) === 0 ? (
                            <span key={b.date}>{b.label}</span>
                          ) : null,
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Model Usage Table inside Analytics */}
              {modelUsageBuckets.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-400">
                        <th className="py-2 pr-3 font-medium">Model</th>
                        <th className="py-2 pr-3 font-medium">Provider</th>
                        <th className="py-2 pr-3 font-medium text-right">Requests</th>
                        <th className="py-2 pr-3 font-medium text-right">Failed</th>
                        <th className="py-2 pr-3 font-medium text-right">Input tok</th>
                        <th className="py-2 pr-3 font-medium text-right">Output tok</th>
                        <th className="py-2 font-medium text-right">Total tok</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 tabular-nums">
                      {modelUsageBuckets.map((row) => (
                        <tr key={`${row.providerId}::${row.modelId}`}>
                          <td className="py-2 pr-3 font-mono text-[11px]">{row.modelId}</td>
                          <td className="py-2 pr-3 text-slate-500">{row.providerId}</td>
                          <td className="py-2 pr-3 text-right">{row.requests.toLocaleString()}</td>
                          <td className="py-2 pr-3 text-right text-rose-500">
                            {row.failedRequests.toLocaleString()}
                          </td>
                          <td className="py-2 pr-3 text-right">
                            {row.promptTokens.toLocaleString()}
                          </td>
                          <td className="py-2 pr-3 text-right">
                            {row.completionTokens.toLocaleString()}
                          </td>
                          <td className="py-2 text-right font-medium">
                            {row.totalTokens.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-2">
                  No historical usage events recorded for the selected filters.
                </p>
              )}
            </section>
          </>
        )}
      </div>

      {/* Benchmark Output Inspector Modal */}
      {inspectedBenchOutput ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-5 space-y-3 shadow-2xl max-h-[85vh] flex flex-col text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold truncate">{inspectedBenchOutput.title}</h3>
              <button
                type="button"
                onClick={() => setInspectedBenchOutput(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-200"
                aria-label="Close benchmark output"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#0b0f17] p-2.5 text-[11px] text-slate-500">
              <strong>Prompt:</strong> {inspectedBenchOutput.prompt}
            </div>
            <pre className="flex-1 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 text-xs leading-relaxed">
              {inspectedBenchOutput.text}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectedBenchOutput(null)}
                className="rounded-xl bg-emerald-500 px-4 py-1.5 font-medium text-slate-950"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Individual Connection Detail Modal */}
      {detailConn && detailUsage ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] p-5 space-y-4 shadow-2xl max-h-[88vh] flex flex-col text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">{detailConn.label}</h3>
                <p className="text-[11px] text-slate-500">
                  {MOCK_PROVIDERS.find((p) => p.id === detailConn.providerId)?.displayName ??
                    detailConn.providerId}{" "}
                  · Masked key: <code>{detailConn.maskedSuffix}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailConnId(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-200"
                aria-label="Close detail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Account Identity</div>
                  <div className="font-medium mt-0.5 truncate">
                    {detailConn.accountIdentity || "Unassigned"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Project</div>
                  <div className="font-medium mt-0.5 truncate">
                    {[detailConn.projectLabel, detailConn.projectId].filter(Boolean).join(" · ") ||
                      "N/A"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Health</div>
                  <div className="font-medium mt-0.5 flex items-center gap-1">
                    <Activity className="h-3 w-3 text-cyan-400" />
                    {getHealthBadgeMeta(detailConn.status).label}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Requests (OK / Err)</div>
                  <div className="font-medium mt-0.5 tabular-nums">
                    {detailUsage.observedRequests} ({detailUsage.successfulRequests} /{" "}
                    {detailUsage.failedRequests})
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Input Tokens</div>
                  <div className="font-medium mt-0.5 tabular-nums">
                    {detailUsage.observedPromptTokens.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Output Tokens</div>
                  <div className="font-medium mt-0.5 tabular-nums">
                    {detailUsage.observedCompletionTokens.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Total Tokens</div>
                  <div className="font-medium mt-0.5 tabular-nums">
                    {detailUsage.observedTotalTokens.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="text-[10px] text-slate-400">Reset Info</div>
                  <div className="font-medium mt-0.5 tabular-nums">
                    {detailUsage.resetTime
                      ? new Date(detailUsage.resetTime).toLocaleString()
                      : "Unavailable"}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-1">
                <div className="font-medium">Quota Summary ({detailUsage.quotaBasis})</div>
                <p className="text-[11px] text-slate-500">{detailUsage.providerReportedQuota}</p>
                <div className="text-[11px] text-slate-400 pt-1">
                  Last success:{" "}
                  {detailUsage.lastSuccessAt
                    ? new Date(detailUsage.lastSuccessAt).toLocaleString()
                    : "None"}{" "}
                  · Last refreshed:{" "}
                  {detailUsage.lastRefreshedAt
                    ? new Date(detailUsage.lastRefreshedAt).toLocaleString()
                    : "Never"}
                </div>
              </div>

              {detailUsage.recentErrors.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="font-medium text-rose-500">Recent Errors</div>
                  <div className="space-y-1">
                    {detailUsage.recentErrors.map((err, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-rose-500/25 bg-rose-500/5 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="text-slate-400">
                          {new Date(err.timestamp).toLocaleString()} · {err.modelId}:
                        </span>{" "}
                        {err.message}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Recent usage log rows for this connection */}
              <div className="space-y-1.5">
                <div className="font-medium">Recent Activity</div>
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/70 dark:border-slate-800 rounded-xl">
                  {store.usageEvents
                    .filter((e) => e.connectionId === detailConn.id)
                    .slice(-20)
                    .reverse()
                    .map((e) => (
                      <div
                        key={e.id}
                        className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] tabular-nums"
                      >
                        <span className="truncate">
                          {e.modelId} ·{" "}
                          <span
                            className={
                              e.status === "success" ? "text-emerald-500" : "text-rose-500"
                            }
                          >
                            {e.status}
                          </span>
                        </span>
                        <span className="text-slate-400 shrink-0">
                          {(e.totalTokens ?? 0).toLocaleString()} tok ·{" "}
                          {new Date(e.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDetailConnId(null)}
                className="rounded-xl bg-emerald-500 px-4 py-1.5 font-medium text-slate-950"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
