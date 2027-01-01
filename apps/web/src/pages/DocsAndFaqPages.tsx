import React, { useMemo, useState } from "react";
import { DOC_ARTICLES } from "../data/docs.ts";
import { FAQ_ITEMS } from "../data/faq.ts";
import { CheckIcon, ChevronDownIcon, CopyIcon, SearchIcon } from "../components/Icons.tsx";
import type { WebRoute } from "../components/Navbar.tsx";

export function DocsPage(): React.ReactElement {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>(DOC_ARTICLES[0]!.id);
  const [copiedCode, setCopiedCode] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_ARTICLES;
    return DOC_ARTICLES.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        doc.sections.some(
          (s) =>
            s.heading.toLowerCase().includes(q) ||
            s.paragraphs.some((p) => p.toLowerCase().includes(q)),
        ),
    );
  }, [query]);

  const activeDoc = filtered.find((d) => d.id === selectedId) ?? filtered[0] ?? null;

  const grouped = useMemo(() => {
    const map = new Map<string, typeof DOC_ARTICLES>();
    for (const item of filtered) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const handleCopyCode = (code: string): void => {
    void navigator.clipboard?.writeText(code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10 md:py-14">
      <div className="mb-8 space-y-2">
        <div className="text-xs font-medium uppercase tracking-wider text-cyan-500">
          Documentation
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
          STD QUORA User Documentation
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Practical guides verified against the v3.1.0 desktop application.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        {/* Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <label className="relative block">
            <SearchIcon className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guides..."
              aria-label="Search documentation"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] pl-9 pr-3 py-2 text-xs placeholder:text-slate-400"
            />
          </label>

          {grouped.length === 0 ? (
            <p className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500">
              No documentation guides match &quot;{query}&quot;.
            </p>
          ) : (
            <div className="space-y-4">
              {grouped.map(([category, docs]) => (
                <div key={category} className="space-y-1">
                  <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {category}
                  </div>
                  {docs.map((doc) => {
                    const active = activeDoc?.id === doc.id;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setSelectedId(doc.id)}
                        className={`w-full text-left rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? "bg-emerald-500/12 text-emerald-500 border border-emerald-500/25"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                        }`}
                      >
                        {doc.title}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Article Reader */}
        <article className="lg:col-span-8">
          {activeDoc ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] p-6 sm:p-8 space-y-6">
              <div className="space-y-1.5 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="text-[11px] font-medium text-cyan-500">{activeDoc.category}</div>
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                  {activeDoc.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  {activeDoc.summary}
                </p>
              </div>

              <div className="space-y-6">
                {activeDoc.sections.map((sec) => (
                  <div key={sec.heading} className="space-y-2.5">
                    <h3 className="text-sm sm:text-base font-semibold">{sec.heading}</h3>
                    {sec.paragraphs.map((p, idx) => (
                      <p
                        key={idx}
                        className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300"
                      >
                        {p}
                      </p>
                    ))}
                    {sec.bullets ? (
                      <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                        {sec.bullets.map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                      </ul>
                    ) : null}
                    {sec.code ? (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-200 overflow-hidden">
                        <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800 text-[11px] text-slate-400">
                          <span className="font-mono">path / layout</span>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(sec.code!)}
                            className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                          >
                            {copiedCode ? (
                              <>
                                <CheckIcon className="h-3 w-3 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <CopyIcon className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="p-3.5 text-xs font-mono overflow-x-auto">{sec.code}</pre>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
              Select a documentation guide or clear your search filter.
            </div>
          )}
        </article>
      </div>
    </section>
  );
}

export function FaqPage(): React.ReactElement {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(FAQ_ITEMS.map((f) => f.category)))],
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <section className="mx-auto max-w-4xl px-4 sm:px-6 py-12 md:py-16 space-y-8">
      <div className="space-y-2">
        <div className="text-xs font-medium uppercase tracking-wider text-cyan-500">FAQ</div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
          Frequently Asked Questions
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Direct answers about pricing, BYOK keys, privacy, offline capabilities, and updates.
        </p>
      </div>

      <div className="space-y-3">
        <label className="relative block">
          <SearchIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search questions or keywords (e.g., DPAPI, offline, credits)..."
            aria-label="Search FAQ"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f] pl-10 pr-3 py-2 text-xs placeholder:text-slate-400"
          />
        </label>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                category === cat
                  ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-500"
                  : "border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
          No questions matched &quot;{query}&quot;.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d131f]"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left text-xs sm:text-sm font-semibold"
                >
                  <span>{item.question}</span>
                  <ChevronDownIcon
                    className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <div className="px-5 pb-4 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.answer}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function NotFoundPage({
  onNavigate,
}: {
  onNavigate: (r: WebRoute) => void;
}): React.ReactElement {
  return (
    <section className="mx-auto max-w-lg px-4 py-24 text-center space-y-4">
      <div className="font-mono text-xs font-semibold text-cyan-500">404</div>
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        The route you opened doesn&apos;t exist on the STD QUORA website.
      </p>
      <button
        type="button"
        onClick={() => onNavigate("home")}
        className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2.5 text-xs font-semibold text-slate-950"
      >
        Back to Home
      </button>
    </section>
  );
}
