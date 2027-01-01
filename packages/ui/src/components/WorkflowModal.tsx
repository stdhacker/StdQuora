import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  FileDiff,
  FlaskConical,
  FolderPlus,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import type { WorkspaceStore } from "../state/useWorkspaceStore.ts";

type WorkflowTab = "workflow" | "research" | "diff";

interface WorkflowStepItem {
  id: string;
  title: string;
  prompt: string;
  modelId: string;
  status: "idle" | "running" | "done" | "error";
  output: string;
  error?: string;
}

interface DiffLine {
  type: "context" | "add" | "remove";
  text: string;
  leftNum: number | null;
  rightNum: number | null;
}

function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const a = beforeText.split(/\r?\n/);
  const b = afterText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // Guard huge inputs against O(m*n) blowup cleanly
  if (m * n > 250_000) {
    const out: DiffLine[] = [];
    a.forEach((line, idx) =>
      out.push({ type: "remove", text: line, leftNum: idx + 1, rightNum: null }),
    );
    b.forEach((line, idx) =>
      out.push({ type: "add", text: line, leftNum: null, rightNum: idx + 1 }),
    );
    return out;
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i]![j] = (dp[i + 1]?.[j + 1] ?? 0) + 1;
      } else {
        dp[i]![j] = Math.max(dp[i + 1]?.[j] ?? 0, dp[i]?.[j + 1] ?? 0);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: "context", text: a[i]!, leftNum: i + 1, rightNum: j + 1 });
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      result.push({ type: "remove", text: a[i]!, leftNum: i + 1, rightNum: null });
      i += 1;
    } else {
      result.push({ type: "add", text: b[j]!, leftNum: null, rightNum: j + 1 });
      j += 1;
    }
  }
  while (i < m) {
    result.push({ type: "remove", text: a[i]!, leftNum: i + 1, rightNum: null });
    i += 1;
  }
  while (j < n) {
    result.push({ type: "add", text: b[j]!, leftNum: null, rightNum: j + 1 });
    j += 1;
  }
  return result;
}

export function WorkflowModal({
  open,
  onClose,
  store,
  onInsertResult,
  initialTab = "workflow",
}: {
  open: boolean;
  onClose: () => void;
  store: WorkspaceStore;
  onInsertResult?: (text: string) => void;
  initialTab?: WorkflowTab;
}): React.ReactElement | null {
  const [tab, setTab] = useState<WorkflowTab>(initialTab);

  // Workflow Runner state
  const textModels = useMemo(() => store.models.filter((m) => !m.imageGeneration), [store.models]);
  const [steps, setSteps] = useState<WorkflowStepItem[]>(() => [
    {
      id: "step-1",
      title: "1. Analyze Requirements",
      prompt: "Break down the core requirements, constraints, and edge cases cleanly.",
      modelId: "",
      status: "idle",
      output: "",
    },
    {
      id: "step-2",
      title: "2. Critique & Risks",
      prompt: "Identify weaknesses, security risks, or missing assumptions in:\n\n{{prev}}",
      modelId: "",
      status: "idle",
      output: "",
    },
    {
      id: "step-3",
      title: "3. Action Plan",
      prompt: "Produce a step-by-step execution checklist addressing:\n\n{{prev}}",
      modelId: "",
      status: "idle",
      output: "",
    },
  ]);
  const [workflowInput, setWorkflowInput] = useState("");
  const [workflowRunning, setWorkflowRunning] = useState(false);
  const workflowAbortRef = useRef<AbortController | null>(null);

  // Research Mode state
  const [researchTopic, setResearchTopic] = useState("");
  const [researchModelId, setResearchModelId] = useState("");
  const [researchRunning, setResearchRunning] = useState(false);
  const [researchStages, setResearchStages] = useState<
    Array<{
      title: string;
      status: "idle" | "running" | "done" | "error";
      output: string;
      error?: string;
    }>
  >([]);
  const researchAbortRef = useRef<AbortController | null>(null);

  // Code Diff Preview state
  const [diffBefore, setDiffBefore] = useState(
    "export function greet(name: string) {\n  return `Hello, ${name}`;\n}",
  );
  const [diffAfter, setDiffAfter] = useState(
    "export function greet(name: string, polite = true) {\n  const clean = name.trim() || 'there';\n  return polite ? `Hello, ${clean}.` : `Hi ${clean}`;\n}",
  );
  const [copiedDiff, setCopiedDiff] = useState(false);

  const diffLines = useMemo(() => computeLineDiff(diffBefore, diffAfter), [diffAfter, diffBefore]);
  const diffStats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const l of diffLines) {
      if (l.type === "add") added += 1;
      if (l.type === "remove") removed += 1;
    }
    return { added, removed };
  }, [diffLines]);

  if (!open) return null;

  const runWorkflowFromIndex = async (startIndex: number): Promise<void> => {
    workflowAbortRef.current?.abort();
    const controller = new AbortController();
    workflowAbortRef.current = controller;
    setWorkflowRunning(true);

    let prevOutput =
      startIndex > 0
        ? (steps[startIndex - 1]?.output ?? workflowInput.trim())
        : workflowInput.trim();

    for (let idx = startIndex; idx < steps.length; idx += 1) {
      if (controller.signal.aborted) break;
      const step = steps[idx]!;
      const resolvedPrompt = step.prompt.includes("{{prev}}")
        ? step.prompt.replace(/\{\{\s*prev\s*\}\}/g, prevOutput)
        : prevOutput
          ? `${step.prompt}\n\nContext:\n${prevOutput}`
          : step.prompt;

      setSteps((prev) =>
        prev.map((s, i) => (i === idx ? { ...s, status: "running", error: undefined } : s)),
      );

      const res = await store.runSinglePromptText({
        promptText: resolvedPrompt,
        modelId: step.modelId || store.selectedModel.id,
        signal: controller.signal,
        onDelta: (acc) => {
          setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, output: acc } : s)));
        },
      });

      setSteps((prev) =>
        prev.map((s, i) =>
          i === idx
            ? {
                ...s,
                status: res.ok ? "done" : "error",
                output: res.text || s.output,
                error: res.error,
              }
            : s,
        ),
      );

      if (!res.ok || controller.signal.aborted) {
        break;
      }
      prevOutput = res.text;
    }

    setWorkflowRunning(false);
    workflowAbortRef.current = null;
  };

  const runResearch = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const topic = researchTopic.trim();
    if (!topic) return;
    researchAbortRef.current?.abort();
    const controller = new AbortController();
    researchAbortRef.current = controller;
    setResearchRunning(true);

    const modelId = researchModelId || store.selectedModel.id;
    const initial = [
      { title: "Stage 1 · Subtask Decomposition", status: "running" as const, output: "" },
      { title: "Stage 2 · Structured Analysis", status: "idle" as const, output: "" },
      { title: "Stage 3 · Synthesis & Open Questions", status: "idle" as const, output: "" },
    ];
    setResearchStages(initial);

    const stagesPrompts = [
      (prev: string) =>
        `Break this research topic into 3-4 concrete technical sub-questions and evaluation criteria:\n\nTopic: ${topic}${prev ? `\n${prev}` : ""}`,
      (prev: string) =>
        `Answer each sub-question rigorously using model knowledge. Explicitly flag any facts that cannot be verified without live web/docs access:\n\nTopic: ${topic}\n\nSub-questions:\n${prev}`,
      (prev: string) =>
        `Synthesize an executive technical brief for "${topic}" with: Key Findings, Tradeoffs, Confidence/Verification Gaps, and Recommended Next Steps.\n\nAnalysis:\n${prev}`,
    ];

    let carry = "";
    for (let idx = 0; idx < stagesPrompts.length; idx += 1) {
      if (controller.signal.aborted) break;
      setResearchStages((prev) =>
        prev.map((st, i) => (i === idx ? { ...st, status: "running", error: undefined } : st)),
      );
      const res = await store.runSinglePromptText({
        promptText: stagesPrompts[idx]!(carry),
        modelId,
        signal: controller.signal,
        onDelta: (acc) => {
          setResearchStages((prev) =>
            prev.map((st, i) => (i === idx ? { ...st, output: acc } : st)),
          );
        },
      });
      setResearchStages((prev) =>
        prev.map((st, i) =>
          i === idx
            ? {
                ...st,
                status: res.ok ? "done" : "error",
                output: res.text || st.output,
                error: res.error,
              }
            : st,
        ),
      );
      if (!res.ok || controller.signal.aborted) break;
      carry = res.text;
    }

    setResearchRunning(false);
    researchAbortRef.current = null;
  };

  const activeProject = store.activeConversation?.projectId
    ? store.memoryData.projects.find((p) => p.id === store.activeConversation?.projectId)
    : (store.memoryData.projects[0] ?? null);

  const saveSummaryToProject = (title: string, text: string): void => {
    if (!activeProject || !text.trim()) return;
    store.addManualMemory({
      scope: "project",
      projectId: activeProject.id,
      category: "decision",
      title,
      content: text.slice(0, 1500),
      confidence: "confirmed",
      importance: 7,
    });
    store.addProjectTimelineEvent(activeProject.id, {
      eventType: "decision-made",
      title,
      detail: text.slice(0, 280),
    });
  };

  const unifiedPatchText = diffLines
    .map((l) => `${l.type === "add" ? "+" : l.type === "remove" ? "-" : " "} ${l.text}`)
    .join("\n");

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[84vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        {/* Header + Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "workflow", label: "Workflow Runner", icon: Workflow },
                { id: "research", label: "Research Mode", icon: FlaskConical },
                { id: "diff", label: "Code Diff Preview", icon: FileDiff },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
                    active
                      ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/35"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workflows"
            className="rounded-lg p-1 text-slate-400 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {tab === "workflow" ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-slate-400">
                  Initial input / brief (passed to step 1 and {"{{prev}}"} chain)
                </label>
                <textarea
                  rows={2}
                  value={workflowInput}
                  onChange={(e) => setWorkflowInput(e.target.value)}
                  placeholder="Describe the task, specification, or code snippet to process through the pipeline..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2 resize-y"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {workflowRunning ? (
                    <button
                      type="button"
                      onClick={() => workflowAbortRef.current?.abort()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 px-3 py-1.5 text-rose-400 font-medium"
                    >
                      <Square className="h-3 w-3" />
                      Stop workflow
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void runWorkflowFromIndex(0)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 font-medium text-slate-950"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Run workflow
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setSteps((prev) => [
                        ...prev,
                        {
                          id: `step-${Date.now()}`,
                          title: `Step ${prev.length + 1}`,
                          prompt: "Refine or expand:\n\n{{prev}}",
                          modelId: "",
                          status: "idle",
                          output: "",
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-[11px]"
                  >
                    <Plus className="h-3 w-3" />
                    Add step
                  </button>
                </div>

                {activeProject && steps.some((s) => s.output.trim()) ? (
                  <button
                    type="button"
                    onClick={() => {
                      const finalOut =
                        [...steps].reverse().find((s) => s.output.trim())?.output ?? "";
                      saveSummaryToProject(
                        `Workflow Result: ${steps[0]?.title ?? "Run"}`,
                        finalOut,
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] text-cyan-400"
                  >
                    <FolderPlus className="h-3 w-3" />
                    Save final output to {activeProject.name}
                  </button>
                ) : null}
              </div>

              <div className="space-y-3">
                {steps.map((step, idx) => (
                  <div
                    key={step.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={step.title}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)),
                          )
                        }
                        className="font-medium bg-transparent border-b border-transparent focus:border-cyan-500 focus:outline-none text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Model for ${step.title}`}
                          value={step.modelId}
                          onChange={(e) =>
                            setSteps((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, modelId: e.target.value } : s,
                              ),
                            )
                          }
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2 py-1 text-[11px]"
                        >
                          <option value="">Active model ({store.selectedModel.displayName})</option>
                          {textModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.displayName}
                            </option>
                          ))}
                        </select>
                        <span
                          className={`text-[10px] font-medium ${
                            step.status === "done"
                              ? "text-emerald-400"
                              : step.status === "error"
                                ? "text-rose-400"
                                : step.status === "running"
                                  ? "text-cyan-400"
                                  : "text-slate-400"
                          }`}
                        >
                          {step.status}
                        </span>
                        {!workflowRunning ? (
                          <button
                            type="button"
                            onClick={() => void runWorkflowFromIndex(idx)}
                            title="Run from this step"
                            className="rounded-md border border-slate-200 dark:border-slate-800 p-1 text-slate-400 hover:text-cyan-400"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        ) : null}
                        {steps.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                            title="Remove step"
                            className="rounded-md p-1 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={step.prompt}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, prompt: e.target.value } : s)),
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] px-2.5 py-1.5 font-mono text-[11px] resize-y"
                    />

                    {step.error ? <p className="text-[11px] text-rose-400">{step.error}</p> : null}
                    {step.output ? (
                      <div className="rounded-lg border border-slate-200/70 dark:border-slate-800/70 bg-white dark:bg-[#101622] p-2.5 whitespace-pre-wrap text-[11px] max-h-48 overflow-y-auto">
                        {step.output}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {tab === "research" ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Offline / Model knowledge only — live web search and URL fetching are unavailable
                  in STD QUORA. Research synthesis highlights unverified assumptions explicitly.
                </span>
              </div>

              <form onSubmit={runResearch} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  value={researchTopic}
                  onChange={(e) => setResearchTopic(e.target.value)}
                  placeholder="Research topic or technical question..."
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                />
                <select
                  aria-label="Research model"
                  value={researchModelId}
                  onChange={(e) => setResearchModelId(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2"
                >
                  <option value="">Active model ({store.selectedModel.displayName})</option>
                  {textModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
                {researchRunning ? (
                  <button
                    type="button"
                    onClick={() => researchAbortRef.current?.abort()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 border border-rose-500/35 px-4 py-2 text-rose-400 font-medium"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 font-medium text-slate-950"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    Run Research
                  </button>
                )}
              </form>

              {researchStages.length > 0 ? (
                <div className="space-y-3">
                  {researchStages.map((st) => (
                    <div
                      key={st.title}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{st.title}</span>
                        <span className="text-[10px] text-slate-400">{st.status}</span>
                      </div>
                      {st.error ? <p className="text-rose-400 text-[11px]">{st.error}</p> : null}
                      {st.output ? (
                        <div className="whitespace-pre-wrap text-[11px] max-h-56 overflow-y-auto text-slate-700 dark:text-slate-300">
                          {st.output}
                        </div>
                      ) : null}
                    </div>
                  ))}

                  {researchStages[2]?.output ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      {activeProject ? (
                        <button
                          type="button"
                          onClick={() =>
                            saveSummaryToProject(
                              `Research: ${researchTopic}`,
                              researchStages[2]?.output ?? "",
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-cyan-400"
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                          Save brief to {activeProject.name}
                        </button>
                      ) : null}
                      {onInsertResult ? (
                        <button
                          type="button"
                          onClick={() => {
                            onInsertResult(researchStages[2]?.output ?? "");
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 font-medium text-slate-950"
                        >
                          Insert brief into composer
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "diff" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-400">
                  Preview only — never modifies files on disk. (+{diffStats.added} / -
                  {diffStats.removed} lines)
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(unifiedPatchText);
                    setCopiedDiff(true);
                    setTimeout(() => setCopiedDiff(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-[11px] hover:border-cyan-500/40"
                >
                  {copiedDiff ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied diff
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy patch
                    </>
                  )}
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">Original</label>
                  <textarea
                    rows={7}
                    value={diffBefore}
                    onChange={(e) => setDiffBefore(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2 font-mono text-[11px] resize-y"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">Proposed</label>
                  <textarea
                    rows={7}
                    value={diffAfter}
                    onChange={(e) => setDiffAfter(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] px-3 py-2 font-mono text-[11px] resize-y"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0b0f17] overflow-hidden font-mono text-[11px]">
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/40">
                  {diffLines.map((line, idx) => (
                    <div
                      key={idx}
                      className={`flex items-start px-3 py-1 whitespace-pre-wrap ${
                        line.type === "add"
                          ? "bg-emerald-500/10 text-emerald-300"
                          : line.type === "remove"
                            ? "bg-rose-500/10 text-rose-300"
                            : "text-slate-300"
                      }`}
                    >
                      <span className="w-8 shrink-0 text-slate-500 select-none">
                        {line.leftNum ?? ""}
                      </span>
                      <span className="w-8 shrink-0 text-slate-500 select-none">
                        {line.rightNum ?? ""}
                      </span>
                      <span className="w-4 shrink-0 select-none">
                        {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
                      </span>
                      <span className="flex-1 break-all">{line.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
