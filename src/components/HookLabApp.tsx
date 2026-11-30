"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Building2,
  Compass,
  FlaskConical,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  ConnectedAccountDto,
  HookEntryDto,
  ProveDashboardSummary,
  WatchlistDto,
  WorkspaceDto,
} from "./types";
import { SkipRateProveView } from "./SkipRateProveView";
import { HookLibraryView } from "./HookLibraryView";
import { UploadPermalinkLab } from "./UploadPermalinkLab";
import { WatchlistResearchView } from "./WatchlistResearchView";
import { AgencyComplianceView } from "./AgencyComplianceView";

type TabId = "prove" | "library" | "analyze" | "research" | "compliance";

export function HookLabApp() {
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>("");
  const [activeTab, setActiveTab] = useState<TabId>("prove");
  const [hooks, setHooks] = useState<HookEntryDto[]>([]);
  const [watchlists, setWatchlists] = useState<WatchlistDto[]>([]);
  const [summary, setSummary] = useState<ProveDashboardSummary | null>(null);
  const [ownReels, setOwnReels] = useState<HookEntryDto[]>([]);
  const [accounts, setAccounts] = useState<ConnectedAccountDto[]>([]);
  const [hashtagBudgetUsed, setHashtagBudgetUsed] = useState(0);
  const [hashtagLimit, setHashtagLimit] = useState(30);
  const [loading, setLoading] = useState(true);

  const [showNewWsModal, setShowNewWsModal] = useState(false);
  const [newWsName, setNewWsName] = useState("");
  const [newWsNiche, setNewWsNiche] = useState("");
  const [newWsLang, setNewWsLang] = useState<"hinglish" | "hi" | "en">("hinglish");
  const [newWsRegion, setNewWsRegion] = useState<"IN" | "GLOBAL">("IN");
  const [newWsAgency, setNewWsAgency] = useState("Katha Social Agency");

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId]
  );

  const loadWorkspaceData = useCallback(async (wsId: string) => {
    const [hooksRes, skipRes, wlRes] = await Promise.all([
      fetch(`/api/hooks?workspaceId=${encodeURIComponent(wsId)}`),
      fetch(`/api/analytics/skip-rate?workspaceId=${encodeURIComponent(wsId)}`),
      fetch(`/api/watchlists?workspaceId=${encodeURIComponent(wsId)}`),
    ]);

    if (hooksRes.ok) {
      const d = await hooksRes.json();
      setHooks(d.hooks || []);
    }
    if (skipRes.ok) {
      const d = await skipRes.json();
      setSummary(d.summary || null);
      setOwnReels(d.ownReels || []);
      setAccounts(d.accounts || []);
      setHashtagBudgetUsed(d.hashtagBudget?.used7d ?? 0);
      setHashtagLimit(d.hashtagBudget?.limitPerAccount7d ?? 30);
    }
    if (wlRes.ok) {
      const d = await wlRes.json();
      setWatchlists(d.watchlists || []);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    const wsRes = await fetch("/api/workspaces");
    if (!wsRes.ok) return;
    const wsData = await wsRes.json();
    const list = (wsData.workspaces || []) as WorkspaceDto[];
    setWorkspaces(list);
    const targetId =
      activeWorkspaceId && list.some((w) => w.id === activeWorkspaceId)
        ? activeWorkspaceId
        : list[0]?.id || "";
    if (targetId) {
      setActiveWorkspaceId(targetId);
      await loadWorkspaceData(targetId);
    }
    setLoading(false);
  }, [activeWorkspaceId, loadWorkspaceData]);

  useEffect(() => {
    let active = true;
    async function init() {
      const wsRes = await fetch("/api/workspaces");
      if (!active || !wsRes.ok) return;
      const wsData = await wsRes.json();
      const list = (wsData.workspaces || []) as WorkspaceDto[];
      if (!active) return;
      setWorkspaces(list);
      const firstId = list[0]?.id || "";
      if (firstId) {
        setActiveWorkspaceId(firstId);
        await loadWorkspaceData(firstId);
      }
      if (active) setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  async function handleSelectWorkspace(id: string) {
    setActiveWorkspaceId(id);
    await loadWorkspaceData(id);
  }

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!newWsName.trim() || !newWsNiche.trim()) return;
    const res = await fetch("/api/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newWsName.trim(),
        niche: newWsNiche.trim(),
        primaryLanguage: newWsLang,
        region: newWsRegion,
        agencyBrandName: newWsAgency.trim() || "HookLab Studio",
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setShowNewWsModal(false);
      setNewWsName("");
      setNewWsNiche("");
      setActiveWorkspaceId(d.workspace.id);
      await refreshAll();
      await loadWorkspaceData(d.workspace.id);
    }
  }

  const navItems: Array<{
    id: TabId;
    label: string;
    sublabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "prove",
      label: "Prove · Skip Rate",
      sublabel: "Own Reels & reels_skip_rate",
      icon: BarChart3,
    },
    {
      id: "library",
      label: "Hook Library",
      sublabel: `${hooks.length} hooks · approvals & export`,
      icon: BookOpen,
    },
    {
      id: "analyze",
      label: "Upload & Permalink",
      sublabel: "FFmpeg 1–5s + OCR + Hinglish",
      icon: FlaskConical,
    },
    {
      id: "research",
      label: "Competitor Watchlist",
      sublabel: `${watchlists.length} tracked · outliers`,
      icon: Compass,
    },
    {
      id: "compliance",
      label: "Agency & Compliance",
      sublabel: "Seats · DPDP · audit log",
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#18181B]">
      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Sidebar */}
        <aside className="w-full shrink-0 border-b border-[#E5E1DA] bg-white p-5 lg:min-h-screen lg:w-72 lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#D94E28] font-mono text-xs font-bold text-white">
                  HL
                </span>
                <span className="text-base font-bold tracking-tight">HookLab</span>
              </div>
              <p className="mt-1 text-[11px] text-[#71717A]">
                Compliant Reel Hook & Skip-Rate Lab
              </p>
            </div>
          </div>

          {/* Client Workspaces */}
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                Client Workspaces
              </span>
              <button
                type="button"
                onClick={() => setShowNewWsModal(true)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[#D94E28] hover:bg-[#D94E28]/10"
              >
                <Plus className="h-3 w-3" /> New Client
              </button>
            </div>

            <div className="mt-2 space-y-1.5">
              {workspaces.map((ws) => {
                const isActive = ws.id === activeWorkspace?.id;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => handleSelectWorkspace(ws.id)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                      isActive
                        ? "border-[#18181B] bg-[#18181B] text-white"
                        : "border-[#E5E1DA] bg-[#FAF8F5] text-[#18181B] hover:border-[#D4CFC7]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{ws.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                          isActive
                            ? "bg-white/15 text-white"
                            : "bg-white text-[#52525B]"
                        }`}
                      >
                        {ws.region} · {ws.primaryLanguage}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 truncate text-[11px] ${
                        isActive ? "text-zinc-300" : "text-[#71717A]"
                      }`}
                    >
                      {ws.niche}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Navigation */}
          <nav className="mt-6 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              Workflow
            </span>
            <div className="mt-2 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      active
                        ? "bg-[#D94E28]/10 text-[#B13917]"
                        : "text-[#3F3F46] hover:bg-[#FAF8F5]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-[#D94E28]" : "text-[#71717A]"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">{item.label}</p>
                      <p className="truncate text-[11px] text-[#71717A]">
                        {item.sublabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Positioning Badge */}
          <div className="mt-8 rounded-xl border border-[#E5E1DA] bg-[#FAF8F5] p-3.5 text-[11px] text-[#52525B]">
            <div className="flex items-center gap-1.5 font-semibold text-[#18181B]">
              <Building2 className="h-3.5 w-3.5 text-[#0E7C5B]" />
              {activeWorkspace?.agencyBrandName ?? "HookLab Studio"}
            </div>
            <p className="mt-1 leading-relaxed">
              Official Meta APIs + user uploads only. Raw video is deleted immediately after 1–5s hook extraction.
            </p>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-5 lg:p-8">
          {loading || !activeWorkspace ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-[#E5E1DA] bg-white text-sm text-[#71717A]">
              Loading HookLab workspace...
            </div>
          ) : (
            <>
              <header className="mb-6 flex flex-col gap-3 border-b border-[#E5E1DA] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
                      {activeWorkspace.name}
                    </h1>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-[#52525B] ring-1 ring-[#E5E1DA]">
                      {activeWorkspace.niche}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    &ldquo;Find the patterns, test them, prove they worked.&rdquo; ·{" "}
                    {activeWorkspace.seats.length} team seat(s) · Retention:{" "}
                    {activeWorkspace.retentionDays}d
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("analyze")}
                    className="rounded-xl bg-[#D94E28] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B83E1D]"
                  >
                    + Analyze Reel Hook
                  </button>
                </div>
              </header>

              {activeTab === "prove" && (
                <SkipRateProveView
                  workspace={activeWorkspace}
                  summary={summary}
                  ownReels={ownReels}
                  accounts={accounts}
                  onRefreshAll={refreshAll}
                />
              )}

              {activeTab === "library" && (
                <HookLibraryView
                  workspace={activeWorkspace}
                  hooks={hooks}
                  onRefreshAll={refreshAll}
                />
              )}

              {activeTab === "analyze" && (
                <UploadPermalinkLab
                  workspace={activeWorkspace}
                  onCreatedHook={async () => {
                    await refreshAll();
                  }}
                />
              )}

              {activeTab === "research" && (
                <WatchlistResearchView
                  workspace={activeWorkspace}
                  watchlists={watchlists}
                  hooks={hooks}
                  hashtagBudgetUsed={hashtagBudgetUsed}
                  hashtagLimit={hashtagLimit}
                  onRefreshAll={refreshAll}
                />
              )}

              {activeTab === "compliance" && (
                <AgencyComplianceView
                  key={activeWorkspace.id}
                  workspace={activeWorkspace}
                  onRefreshAll={refreshAll}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Create Client Workspace Modal */}
      {showNewWsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#F0ECE4] pb-3">
              <h3 className="text-base font-semibold text-[#18181B]">
                Create Client Workspace
              </h3>
              <button
                type="button"
                onClick={() => setShowNewWsModal(false)}
                className="rounded-lg p-1 text-[#71717A] hover:bg-[#FAF8F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateWorkspace} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-[#3F3F46]">
                  Client / Brand Name
                </label>
                <input
                  type="text"
                  required
                  value={newWsName}
                  onChange={(e) => setNewWsName(e.target.value)}
                  placeholder="e.g., Bombay Chai Co."
                  className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#3F3F46]">
                  Niche / Category
                </label>
                <input
                  type="text"
                  required
                  value={newWsNiche}
                  onChange={(e) => setNewWsNiche(e.target.value)}
                  placeholder="e.g., D2C Specialty Beverage"
                  className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Primary Language
                  </label>
                  <select
                    value={newWsLang}
                    onChange={(e) =>
                      setNewWsLang(e.target.value as "hinglish" | "hi" | "en")
                    }
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] bg-white px-3 py-2 text-sm"
                  >
                    <option value="hinglish">Hinglish</option>
                    <option value="hi">Hindi (Devanagari)</option>
                    <option value="en">English</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Market Region
                  </label>
                  <select
                    value={newWsRegion}
                    onChange={(e) => setNewWsRegion(e.target.value as "IN" | "GLOBAL")}
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] bg-white px-3 py-2 text-sm"
                  >
                    <option value="IN">India (₹ Tier)</option>
                    <option value="GLOBAL">Global ($ Tier)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-[#3F3F46]">
                  White-Label Agency Name
                </label>
                <input
                  type="text"
                  value={newWsAgency}
                  onChange={(e) => setNewWsAgency(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#18181B] py-2.5 text-xs font-semibold text-white hover:bg-[#27272A]"
              >
                Create Workspace
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
