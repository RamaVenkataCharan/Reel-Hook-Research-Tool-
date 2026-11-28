"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { APPROVAL_STATUSES, HOOK_TYPES } from "@/lib/types";
import type { HookEntryDto, WorkspaceDto } from "./types";

interface Props {
  workspace: WorkspaceDto;
  hooks: HookEntryDto[];
  onRefreshAll: () => Promise<void>;
}

const SOURCE_LABELS: Record<string, string> = {
  own_account: "Own Account",
  watchlist: "Competitor Watchlist",
  upload: "Uploaded Clip",
  permalink: "Pasted Permalink",
};

const MEDIA_BADGES: Record<string, { label: string; cls: string }> = {
  user_uploaded: {
    label: "Uploaded & Purged",
    cls: "bg-[#0E7C5B]/10 text-[#0E7C5B]",
  },
  media_url_processed: {
    label: "API Media Processed",
    cls: "bg-[#0E7C5B]/10 text-[#0E7C5B]",
  },
  omitted_licensed_audio: {
    label: "Metadata Only (Licensed Audio)",
    cls: "bg-amber-500/12 text-amber-800",
  },
  omitted_downloads_off: {
    label: "Metadata Only (Downloads Off)",
    cls: "bg-amber-500/12 text-amber-800",
  },
  metadata_only: {
    label: "Metadata Only",
    cls: "bg-zinc-200/70 text-zinc-700",
  },
};

export function HookLibraryView({ workspace, hooks, onRefreshAll }: Props) {
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [hookTypeFilter, setHookTypeFilter] = useState("all");
  const [languageFilter, setLanguageFilter] = useState("all");
  const [approvalFilter, setApprovalFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [attachingClip, setAttachingClip] = useState(false);
  const [oembedPreview, setOembedPreview] = useState<string | null>(null);
  const [drawerMsg, setDrawerMsg] = useState<string | null>(null);

  const selectedHook = useMemo(
    () => hooks.find((h) => h.id === selectedId) ?? null,
    [hooks, selectedId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = hooks.filter((h) => {
      if (sourceFilter !== "all" && h.sourceType !== sourceFilter) return false;
      if (hookTypeFilter !== "all" && h.hookType !== hookTypeFilter) return false;
      if (languageFilter !== "all" && h.language !== languageFilter) return false;
      if (approvalFilter !== "all" && h.approvalStatus !== approvalFilter) return false;
      if (q) {
        const hay = [
          h.creatorHandle,
          h.hookText,
          h.transcript,
          h.ocrText,
          h.caption,
          h.hookType,
          ...(h.tags || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "outlier") return (b.outlierScore ?? -1) - (a.outlierScore ?? -1);
      if (sortBy === "skip_asc") {
        if (a.reelsSkipRate === null && b.reelsSkipRate === null) return 0;
        if (a.reelsSkipRate === null) return 1;
        if (b.reelsSkipRate === null) return -1;
        return a.reelsSkipRate - b.reelsSkipRate;
      }
      if (sortBy === "score") return b.hookScore - a.hookScore;
      return (
        new Date(b.publishedAt ?? b.createdAt).getTime() -
        new Date(a.publishedAt ?? a.createdAt).getTime()
      );
    });

    return list;
  }, [hooks, search, sourceFilter, hookTypeFilter, languageFilter, approvalFilter, sortBy]);

  function getExportUrl(format: "csv" | "xlsx") {
    const sp = new URLSearchParams({
      workspaceId: workspace.id,
      format,
      sourceType: sourceFilter,
      hookType: hookTypeFilter,
      language: languageFilter,
      approvalStatus: approvalFilter,
    });
    return `/api/export?${sp.toString()}`;
  }

  async function patchSelected(patch: Record<string, unknown>) {
    if (!selectedHook) return;
    setSavingId(selectedHook.id);
    setDrawerMsg(null);
    try {
      const res = await fetch(`/api/hooks/${selectedHook.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        setDrawerMsg("Saved changes to workspace library.");
        await onRefreshAll();
      }
    } finally {
      setSavingId(null);
    }
  }

  async function handleAttachClip(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !selectedHook) return;
    setAttachingClip(true);
    setDrawerMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("workspaceId", workspace.id);
      form.append("existingHookId", selectedHook.id);
      form.append("caption", selectedHook.caption || "");
      const headers: Record<string, string> = {};
      const oKey = sessionStorage.getItem("hooklab_openai_key");
      const gKey = sessionStorage.getItem("hooklab_gemini_key");
      if (oKey) headers["x-openai-key"] = oKey;
      if (gKey) headers["x-gemini-key"] = gKey;

      const res = await fetch("/api/analyze/upload", {
        method: "POST",
        headers,
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setDrawerMsg(
        `Extracted ${data.extracted.framesExtracted} keyframes in temp sandbox & purged raw video immediately.`
      );
      await onRefreshAll();
    } catch (err) {
      setDrawerMsg(err instanceof Error ? err.message : "Clip analysis failed");
    } finally {
      setAttachingClip(false);
    }
  }

  async function handleCheckOembed(permalink: string) {
    setOembedPreview("Checking Meta oEmbed...");
    const res = await fetch(`/api/oembed?url=${encodeURIComponent(permalink)}`);
    const data = await res.json();
    setOembedPreview(data.policyNote || "Checked oEmbed endpoint.");
  }

  async function handleDeleteHook(id: string) {
    const res = await fetch(`/api/hooks/${id}`, { method: "DELETE" });
    if (res.ok) {
      setSelectedId(null);
      await onRefreshAll();
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar & White-Label Exports */}
      <div className="rounded-2xl border border-[#E5E1DA] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Hinglish, Hindi (जैसे सूजन), English hooks, OCR text, @creators..."
              className="w-full rounded-xl border border-[#D4CFC7] bg-[#FAF8F5] py-2 pr-4 pl-10 text-sm outline-none focus:border-[#D94E28] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getExportUrl("csv")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4CFC7] bg-white px-3 py-2 text-xs font-semibold text-[#18181B] hover:bg-[#FAF8F5]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
            <a
              href={getExportUrl("xlsx")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              White-Label Excel (.xlsx)
            </a>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F0ECE4] pt-3">
          <Filter className="h-3.5 w-3.5 text-[#71717A]" />
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg border border-[#E5E1DA] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="all">All Sources ({hooks.length})</option>
            <option value="own_account">Own Account (Skip Rate)</option>
            <option value="watchlist">Competitor Watchlist</option>
            <option value="upload">Uploaded Clips</option>
            <option value="permalink">Pasted Permalinks</option>
          </select>

          <select
            value={hookTypeFilter}
            onChange={(e) => setHookTypeFilter(e.target.value)}
            className="rounded-lg border border-[#E5E1DA] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="all">All Hook Patterns</option>
            {HOOK_TYPES.map((ht) => (
              <option key={ht} value={ht}>
                {ht}
              </option>
            ))}
          </select>

          <select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            className="rounded-lg border border-[#E5E1DA] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="all">All Languages</option>
            <option value="hinglish">Hinglish</option>
            <option value="hi">Hindi (Devanagari)</option>
            <option value="en">English</option>
          </select>

          <select
            value={approvalFilter}
            onChange={(e) => setApprovalFilter(e.target.value)}
            className="rounded-lg border border-[#E5E1DA] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="all">All Approval States</option>
            {APPROVAL_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st.replace("_", " ")}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="ml-auto rounded-lg border border-[#E5E1DA] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="recent">Sort: Most Recent</option>
            <option value="skip_asc">Sort: Lowest Skip Rate</option>
            <option value="outlier">Sort: Highest Outlier Score</option>
            <option value="score">Sort: Hook Score</option>
          </select>
        </div>
      </div>

      {/* Results Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((item) => {
          const mediaBadge = MEDIA_BADGES[item.mediaAccessStatus] ?? {
            label: item.mediaAccessStatus,
            cls: "bg-zinc-100 text-zinc-700",
          };
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSelectedId(item.id);
                setOembedPreview(null);
                setDrawerMsg(null);
              }}
              className="group flex flex-col justify-between rounded-2xl border border-[#E5E1DA] bg-white p-4 text-left transition hover:border-[#D94E28]/60 hover:shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-mono text-xs font-semibold text-[#18181B]">
                    {item.creatorHandle}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {item.outlierScore !== null && item.outlierScore >= 2 && (
                      <span className="rounded-full bg-[#D94E28]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#D94E28]">
                        {item.outlierScore}x outlier
                      </span>
                    )}
                    {item.reelsSkipRate !== null && (
                      <span className="rounded-full bg-[#0E7C5B]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0E7C5B]">
                        {item.reelsSkipRate}% skip
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-[#FAF8F5] px-2 py-0.5 text-[11px] font-medium text-[#3F3F46] ring-1 ring-[#E5E1DA]">
                    {item.hookType}
                  </span>
                  <span className="rounded-md bg-[#FAF8F5] px-2 py-0.5 font-mono text-[11px] uppercase text-[#52525B] ring-1 ring-[#E5E1DA]">
                    {item.language}
                  </span>
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${mediaBadge.cls}`}>
                    {mediaBadge.label}
                  </span>
                </div>

                <p className="mt-3 line-clamp-3 text-sm font-medium leading-snug text-[#18181B]">
                  &ldquo;{item.hookText}&rdquo;
                </p>

                {item.ocrText && (
                  <p className="mt-2 line-clamp-1 rounded-lg bg-[#FAF8F5] px-2.5 py-1 font-mono text-[11px] text-[#52525B]">
                    OCR: {item.ocrText}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#F0ECE4] pt-2.5 text-xs text-[#71717A]">
                <span>{SOURCE_LABELS[item.sourceType] ?? item.sourceType}</span>
                <div className="flex items-center gap-2 font-mono">
                  {item.views !== null && (
                    <span>{(item.views / 1000).toFixed(1)}k views</span>
                  )}
                  <span className="rounded bg-[#FAF8F5] px-1.5 py-0.5 capitalize text-[#18181B]">
                    {item.approvalStatus.replace("_", " ")}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#D4CFC7] bg-white p-10 text-center text-sm text-[#71717A]">
          No hook entries match the active filters. Try clearing filters or analyze a new Reel in the Upload & Permalink Lab.
        </div>
      )}

      {/* Hook Inspector Drawer */}
      {selectedHook && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E1DA] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-[#18181B]">
                    {selectedHook.creatorHandle}
                  </span>
                  <span className="rounded-full bg-[#FAF8F5] px-2.5 py-0.5 text-xs font-medium text-[#52525B] ring-1 ring-[#E5E1DA]">
                    {SOURCE_LABELS[selectedHook.sourceType]}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#0E7C5B]/10 px-2.5 py-0.5 text-xs font-medium text-[#0E7C5B]">
                    <Shield className="h-3 w-3" />
                    No Raw Video Stored
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-semibold text-[#18181B]">
                  {selectedHook.hookText}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#FAF8F5] hover:text-[#18181B]"
                aria-label="Close inspector"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {/* Compliance + Original Link / oEmbed */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E1DA] bg-[#FAF8F5] p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-[#18181B]">
                    Originals via Official Permalink (Copyright-Safe)
                  </p>
                  <p className="mt-0.5 text-[#52525B]">
                    HookLab stores derived text & telemetry only — never re-serving creator video.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selectedHook.permalink && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCheckOembed(selectedHook.permalink!)}
                        className="rounded-lg border border-[#D4CFC7] bg-white px-2.5 py-1.5 font-medium text-[#18181B] hover:bg-zinc-50"
                      >
                        Check oEmbed
                      </button>
                      <a
                        href={selectedHook.permalink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#18181B] px-3 py-1.5 font-semibold text-white hover:bg-[#27272A]"
                      >
                        Open on Instagram <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  )}
                </div>
              </div>

              {oembedPreview && (
                <div className="rounded-lg border border-[#E5E1DA] bg-zinc-50 px-3 py-2 text-xs text-[#52525B]">
                  {oembedPreview}
                </div>
              )}

              {/* Metadata-only Upgrade Prompt */}
              {selectedHook.mediaAccessStatus.startsWith("omitted_") && (
                <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-amber-950">
                    <p className="font-semibold">
                      Video omitted by Meta API (July 2026 licensed-audio / downloads-off rule)
                    </p>
                    <p className="mt-0.5">
                      Attach a local recording to extract 1–5s audio & OCR keyframes (raw clip purged immediately after analysis).
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-950">
                    <Upload className="h-3.5 w-3.5" />
                    {attachingClip ? "Extracting..." : "Attach Clip"}
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={handleAttachClip}
                      disabled={attachingClip}
                    />
                  </label>
                </div>
              )}

              {/* Derived Extraction Fields */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5E1DA] p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                    0–5s Spoken Transcript
                  </p>
                  <p className="mt-1.5 text-sm text-[#18181B]">
                    {selectedHook.transcript || "Not extracted yet (metadata-only)."}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5E1DA] p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                    On-Screen OCR Text
                  </p>
                  <p className="mt-1.5 font-mono text-xs text-[#18181B]">
                    {selectedHook.ocrText || "No OCR text recorded."}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5E1DA] p-3.5 sm:col-span-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                    First-Frame Visual Description & Trigger
                  </p>
                  <p className="mt-1.5 text-sm text-[#18181B]">
                    {selectedHook.firstFrameDescription}
                  </p>
                  <p className="mt-1 text-xs text-[#52525B]">
                    Trigger: {selectedHook.visualTrigger} · Pacing:{" "}
                    <span className="font-mono">{selectedHook.deliveryPacing}</span>
                  </p>
                </div>
              </div>

              {/* Metrics Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl bg-[#FAF8F5] p-3">
                  <p className="text-[11px] text-[#71717A]">Hook Score</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-[#18181B]">
                    {selectedHook.hookScore}/100
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] p-3">
                  <p className="text-[11px] text-[#71717A]">Views / Outlier</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-[#18181B]">
                    {selectedHook.views !== null
                      ? `${(selectedHook.views / 1000).toFixed(1)}k`
                      : "—"}
                    {selectedHook.outlierScore !== null
                      ? ` (${selectedHook.outlierScore}x)`
                      : ""}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] p-3">
                  <p className="text-[11px] text-[#71717A]">Skip Rate (Own Only)</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-[#0E7C5B]">
                    {selectedHook.reelsSkipRate !== null
                      ? `${selectedHook.reelsSkipRate}%`
                      : "N/A"}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] p-3">
                  <p className="text-[11px] text-[#71717A]">Est. AI Unit Cost</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-[#18181B]">
                    ${selectedHook.estimatedCostUsd.toFixed(4)}
                  </p>
                </div>
              </div>

              {/* Adaptation Templates */}
              {selectedHook.analysisJson?.adaptationTemplates?.length > 0 && (
                <div className="rounded-xl border border-[#E5E1DA] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#18181B]">
                    <Sparkles className="h-3.5 w-3.5 text-[#D94E28]" />
                    Adapt for {workspace.name}
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {selectedHook.analysisJson.adaptationTemplates.map((tpl, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[#F0ECE4] bg-[#FAF8F5] p-3 text-xs"
                      >
                        <span className="rounded bg-[#18181B] px-1.5 py-0.5 font-mono text-[10px] uppercase text-white">
                          {tpl.language}
                        </span>
                        <p className="mt-1.5 font-medium text-[#18181B]">{tpl.hookLine}</p>
                        <p className="mt-1 font-mono text-[11px] text-[#52525B]">
                          Text: {tpl.onScreenText} · Visual: {tpl.firstFrameCue}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Agency Approval Controls */}
              <div className="space-y-3 rounded-xl border border-[#E5E1DA] bg-[#FAF8F5] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#18181B]">
                  Agency Workflow & Tagging
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs text-[#52525B]">Hook Type</label>
                    <select
                      value={selectedHook.hookType}
                      disabled={savingId === selectedHook.id}
                      onChange={(e) => patchSelected({ hookType: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#D4CFC7] bg-white px-2.5 py-2 text-xs font-medium"
                    >
                      {HOOK_TYPES.map((ht) => (
                        <option key={ht} value={ht}>
                          {ht}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-[#52525B]">Client Approval Status</label>
                    <select
                      value={selectedHook.approvalStatus}
                      disabled={savingId === selectedHook.id}
                      onChange={(e) =>
                        patchSelected({
                          approvalStatus: e.target.value,
                          approvedBy:
                            e.target.value === "approved"
                              ? workspace.clientContactName || "Agency Reviewer"
                              : selectedHook.approvedBy,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[#D4CFC7] bg-white px-2.5 py-2 text-xs font-medium capitalize"
                    >
                      {APPROVAL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-[#52525B]">Reviewer / Strategist Note</label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="text"
                      defaultValue={selectedHook.reviewerNote}
                      key={selectedHook.id}
                      id="reviewer-note-input"
                      placeholder="Add shoot cue or client approval note..."
                      className="flex-1 rounded-lg border border-[#D4CFC7] bg-white px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const el = document.getElementById(
                          "reviewer-note-input"
                        ) as HTMLInputElement | null;
                        if (el) patchSelected({ reviewerNote: el.value });
                      }}
                      className="rounded-lg bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Save Note
                    </button>
                  </div>
                </div>

                {drawerMsg && (
                  <p className="flex items-center gap-1.5 text-xs text-[#0E7C5B]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {drawerMsg}
                  </p>
                )}
              </div>

              <div className="flex justify-end border-t border-[#E5E1DA] pt-3">
                <button
                  type="button"
                  onClick={() => handleDeleteHook(selectedHook.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Derived Hook Entry
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
