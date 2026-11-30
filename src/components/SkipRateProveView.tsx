"use client";

import React, { useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Link2,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";
import { HOOK_TYPES } from "@/lib/types";
import type {
  ConnectedAccountDto,
  HookEntryDto,
  ProveDashboardSummary,
  WorkspaceDto,
} from "./types";

interface Props {
  workspace: WorkspaceDto;
  summary: ProveDashboardSummary | null;
  ownReels: HookEntryDto[];
  accounts: ConnectedAccountDto[];
  onRefreshAll: () => Promise<void>;
}

export function SkipRateProveView({
  workspace,
  summary,
  ownReels,
  accounts,
  onRefreshAll,
}: Props) {
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newAccountType, setNewAccountType] = useState<"CREATOR" | "BUSINESS">("BUSINESS");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [updatingHookId, setUpdatingHookId] = useState<string | null>(null);

  const primaryAccount = accounts[0] ?? null;

  async function handleSyncInsights() {
    if (!primaryAccount) return;
    setSyncing(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/meta/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: primaryAccount.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      setStatusMsg(
        `Synced ${data.syncedCount} new Reel(s) via ${
          data.mode === "live" ? "Live Meta Insights API" : "Official API Sandbox"
        }. Baseline skip rate: ${data.baselineSkipRate ?? "N/A"}%.`
      );
      await onRefreshAll();
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function handleConnectAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!newUsername.trim()) return;
    setConnecting(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/meta/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: workspace.id,
          username: newUsername.trim(),
          accountType: newAccountType,
          authMode: "instagram_login",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Connection failed");
      if (data.oauthUrl) {
        window.location.href = data.oauthUrl;
        return;
      }
      setNewUsername("");
      setStatusMsg(
        `Connected @${data.account.username} (${data.account.accountType}) with own-account Insights scopes.`
      );
      await onRefreshAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Connection failed");
    } finally {
      setConnecting(false);
    }
  }

  async function handleRetagHookType(hookId: string, hookType: string) {
    setUpdatingHookId(hookId);
    try {
      const res = await fetch(`/api/hooks/${hookId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hookType }),
      });
      if (res.ok) {
        await onRefreshAll();
      }
    } finally {
      setUpdatingHookId(null);
    }
  }

  const baselineSkip = summary?.accountBaselineSkipRate;
  const baselineHold = summary?.accountHoldRate3s;

  return (
    <div className="space-y-6">
      {/* Header & Own Account Connection Bar */}
      <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.04)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E7C5B]/10 px-2.5 py-0.5 text-xs font-semibold text-[#0E7C5B]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Official Meta Insights · Own-Account Moat
              </span>
              <span className="text-xs text-[#71717A]">
                Metric: <code className="font-mono text-[#18181B]">reels_skip_rate</code> (Dec 2025 API)
              </span>
            </div>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-[#18181B]">
              Prove Which Hooks Keep {workspace.name}&rsquo;s Audience Watching
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">
              Skip rate measures viewers who swipe away during the first 3 seconds divided by initial views. Tag each published Reel&rsquo;s hook pattern to prove what holds retention.
            </p>
          </div>

          {primaryAccount ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E5E1DA] bg-[#FAF8F5] px-4 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#0E7C5B]" />
                  <span className="text-sm font-semibold text-[#18181B]">
                    @{primaryAccount.username}
                  </span>
                  <span className="rounded bg-[#E5E1DA]/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#3F3F46]">
                    {primaryAccount.accountType}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs text-[#71717A]">
                  {primaryAccount.followersCount.toLocaleString()} followers ·{" "}
                  {primaryAccount.scopesJson.join(", ")}
                </p>
              </div>
              <button
                onClick={handleSyncInsights}
                disabled={syncing}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D94E28] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#B83E1D] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing Insights..." : "Sync Reels & Skip Rate"}
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleConnectAccount}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E1DA] bg-[#FAF8F5] p-3"
            >
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="@client_ig_handle"
                className="rounded-lg border border-[#D4CFC7] bg-white px-3 py-1.5 text-sm outline-none focus:border-[#D94E28]"
              />
              <select
                value={newAccountType}
                onChange={(e) =>
                  setNewAccountType(e.target.value as "CREATOR" | "BUSINESS")
                }
                className="rounded-lg border border-[#D4CFC7] bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="BUSINESS">Business</option>
                <option value="CREATOR">Creator</option>
              </select>
              <button
                type="submit"
                disabled={connecting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#27272A]"
              >
                <Link2 className="h-3.5 w-3.5" />
                {connecting ? "Connecting..." : "Connect IG Account"}
              </button>
            </form>
          )}
        </div>

        {statusMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#0E7C5B]/25 bg-[#0E7C5B]/5 px-3 py-2 text-xs text-[#0E7C5B]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
            Account Baseline Skip Rate
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-[#18181B]">
              {baselineSkip !== null && baselineSkip !== undefined
                ? `${baselineSkip}%`
                : "—"}
            </span>
            {baselineHold !== null && baselineHold !== undefined && (
              <span className="rounded-full bg-[#0E7C5B]/10 px-2 py-0.5 font-mono text-xs font-medium text-[#0E7C5B]">
                {baselineHold}% 3s hold
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs text-[#71717A]">
            Lower skip rate = stronger 3-second retention
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
            Winning Hook Pattern
          </p>
          <div className="mt-2">
            <p className="text-base font-semibold text-[#18181B]">
              {summary?.bestHookType?.hookType ?? "No measured Reels yet"}
            </p>
            {summary?.bestHookType && summary.bestHookType.avgSkipRate !== null && (
              <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-[#0E7C5B]">
                <ArrowDownRight className="h-3.5 w-3.5" />
                <span>
                  {summary.bestHookType.avgSkipRate}% skip rate (
                  {summary.bestHookType.holdRate3s}% 3s hold)
                </span>
              </div>
            )}
          </div>
          <p className="mt-1.5 text-xs text-[#71717A]">
            {summary?.bestHookType?.deltaVsBaselinePts !== null &&
            summary?.bestHookType?.deltaVsBaselinePts !== undefined
              ? `${summary.bestHookType.deltaVsBaselinePts > 0 ? "+" : ""}${
                  summary.bestHookType.deltaVsBaselinePts
                } pts better 3s hold vs account baseline`
              : "Tag at least 2 hook styles to compare"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
            Highest Drop-Off Pattern
          </p>
          <div className="mt-2">
            <p className="text-base font-semibold text-[#18181B]">
              {summary?.worstHookType?.hookType ?? "—"}
            </p>
            {summary?.worstHookType && summary.worstHookType.avgSkipRate !== null && (
              <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-[#D94E28]">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>{summary.worstHookType.avgSkipRate}% skip rate</span>
              </div>
            )}
          </div>
          <p className="mt-1.5 text-xs text-[#71717A]">
            Flag for rewrite before next shoot cycle
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
            Measured Own Reels
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-[#18181B]">
              {summary?.measuredReels ?? 0}
            </span>
            <span className="text-xs text-[#71717A]">
              / {summary?.totalOwnReels ?? 0} synced
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#71717A]">
            {summary?.lowReachExcluded ?? 0} low-reach Reel(s) have{" "}
            <code className="font-mono">null</code> skip rate per Meta API
          </p>
        </div>
      </div>

      {/* Main Chart + Language Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#18181B]">
                3-Second Hold Rate & Skip Rate by Hook Pattern
              </h3>
              <p className="text-xs text-[#71717A]">
                Sorted from lowest skip rate (best 3s retention) to highest
              </p>
            </div>
            {baselineSkip !== null && baselineSkip !== undefined && (
              <span className="rounded-md bg-[#FAF8F5] px-2.5 py-1 font-mono text-xs text-[#52525B]">
                Baseline Skip: {baselineSkip}%
              </span>
            )}
          </div>

          <div className="mt-5 space-y-3.5">
            {(summary?.byHookType ?? []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D4CFC7] p-8 text-center text-sm text-[#71717A]">
                Connect an own Instagram account and sync Reels to see hook-type skip-rate proof.
              </div>
            ) : (
              summary!.byHookType.map((stat) => {
                const skip = stat.avgSkipRate;
                const hold = stat.holdRate3s ?? 0;
                const isWinner = (stat.deltaVsBaselinePts ?? 0) > 0;
                return (
                  <div
                    key={stat.hookType}
                    className="rounded-xl border border-[#F0ECE4] bg-[#FAF8F5]/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#18181B]">
                          {stat.hookType}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] text-[#52525B] ring-1 ring-[#E5E1DA]">
                          {stat.measuredReels} measured
                          {stat.lowReachExcluded > 0
                            ? ` + ${stat.lowReachExcluded} low-reach`
                            : ""}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 font-mono text-xs">
                        <span className="text-[#52525B]">
                          Median views: {stat.medianViews.toLocaleString()}
                        </span>
                        {skip !== null ? (
                          <span
                            className={`rounded-md px-2 py-0.5 font-semibold ${
                              isWinner
                                ? "bg-[#0E7C5B]/10 text-[#0E7C5B]"
                                : "bg-[#D94E28]/10 text-[#D94E28]"
                            }`}
                          >
                            {skip}% skip · {hold}% hold
                          </span>
                        ) : (
                          <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-amber-800">
                            Skip rate null (low reach)
                          </span>
                        )}
                      </div>
                    </div>

                    {skip !== null && (
                      <div className="relative mt-2.5 h-3 w-full overflow-hidden rounded-full bg-[#E5E1DA]">
                        <div
                          className={`h-full rounded-l-full transition-all ${
                            isWinner ? "bg-[#0E7C5B]" : "bg-[#D94E28]"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(4, hold))}%` }}
                          title={`3s Hold Rate: ${hold}%`}
                        />
                        {baselineHold !== null && baselineHold !== undefined && (
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-[#18181B]"
                            style={{ left: `${baselineHold}%` }}
                            title={`Account Baseline 3s Hold: ${baselineHold}%`}
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Language & Timeline Insights */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
            <div className="flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-[#0E7C5B]" />
              <h3 className="text-sm font-semibold text-[#18181B]">
                Skip Rate by Language
              </h3>
            </div>
            <p className="mt-1 text-xs text-[#71717A]">
              Compare Hinglish, Hindi & English opening retention
            </p>
            <div className="mt-4 space-y-2.5">
              {(summary?.byLanguage ?? []).map((lang) => (
                <div
                  key={lang.language}
                  className="flex items-center justify-between rounded-xl border border-[#F0ECE4] bg-[#FAF8F5] px-3.5 py-2.5"
                >
                  <div>
                    <span className="text-sm font-semibold uppercase text-[#18181B]">
                      {lang.language}
                    </span>
                    <p className="text-xs text-[#71717A]">
                      {lang.measuredReels} measured / {lang.totalReels} total
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <p className="text-sm font-semibold text-[#18181B]">
                      {lang.avgSkipRate !== null ? `${lang.avgSkipRate}%` : "null"}
                    </p>
                    <p className="text-[11px] text-[#0E7C5B]">
                      {lang.holdRate3s !== null ? `${lang.holdRate3s}% 3s hold` : "Low reach"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#D94E28]" />
              <h3 className="text-sm font-semibold text-[#18181B]">
                Skip-Rate Timeline
              </h3>
            </div>
            <div className="mt-4">
              {summary && summary.timeline.some((t) => t.reelsSkipRate !== null) ? (
                <div className="space-y-2">
                  <svg
                    viewBox="0 0 300 100"
                    className="h-28 w-full overflow-visible"
                    role="img"
                    aria-label="Skip rate trend across recent Reels"
                  >
                    <line
                      x1="0"
                      y1="50"
                      x2="300"
                      y2="50"
                      stroke="#E5E1DA"
                      strokeDasharray="4 4"
                    />
                    {(() => {
                      const pts = summary.timeline.filter(
                        (t) => t.reelsSkipRate !== null
                      );
                      if (pts.length === 0) return null;
                      const step = pts.length > 1 ? 280 / (pts.length - 1) : 140;
                      const coords = pts.map((p, idx) => ({
                        x: pts.length > 1 ? 10 + idx * step : 150,
                        y: 90 - Math.min(80, ((p.reelsSkipRate ?? 0) / 70) * 80),
                        skip: p.reelsSkipRate,
                        hookType: p.hookType,
                      }));
                      const poly = coords.map((c) => `${c.x},${c.y}`).join(" ");
                      return (
                        <>
                          {coords.length > 1 && (
                            <polyline
                              fill="none"
                              stroke="#D94E28"
                              strokeWidth="2.5"
                              points={poly}
                            />
                          )}
                          {coords.map((c, i) => (
                            <circle
                              key={i}
                              cx={c.x}
                              cy={c.y}
                              r="4"
                              fill={(c.skip ?? 0) <= (baselineSkip ?? 35) ? "#0E7C5B" : "#D94E28"}
                              stroke="#FFFFFF"
                              strokeWidth="1.5"
                            >
                              <title>{`${c.hookType}: ${c.skip}% skip rate`}</title>
                            </circle>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                  <p className="text-[11px] text-[#71717A]">
                    Green dots beat your baseline skip rate; orange dots exceed baseline.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#71717A]">No measured skip-rate timeline points yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Own Reels Interactive Tagging Table */}
      <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#18181B]">
              Own-Account Reels · Hook Tagging & Skip-Rate Ledger
            </h3>
            <p className="text-xs text-[#71717A]">
              Change any Reel&rsquo;s Hook Type tag below to immediately recalculate your Skip-Rate Leaderboard.
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E1DA] text-xs uppercase tracking-wider text-[#71717A]">
                <th className="py-2.5 pr-4 font-medium">Opening Hook (0–3s)</th>
                <th className="py-2.5 pr-4 font-medium">Hook Type Tag</th>
                <th className="py-2.5 pr-4 font-medium">Lang</th>
                <th className="py-2.5 pr-4 font-medium text-right">Views</th>
                <th className="py-2.5 pr-4 font-medium text-right">Saves</th>
                <th className="py-2.5 pr-4 font-medium text-right">Avg Watch</th>
                <th className="py-2.5 pr-4 font-medium text-right">Skip Rate</th>
                <th className="py-2.5 font-medium text-right">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE4]">
              {ownReels.map((reel) => {
                const isLowReach = reel.reelsSkipRate === null;
                const beatsBaseline =
                  reel.reelsSkipRate !== null &&
                  baselineSkip !== null &&
                  baselineSkip !== undefined &&
                  reel.reelsSkipRate <= baselineSkip;
                return (
                  <tr key={reel.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="max-w-xs py-3 pr-4">
                      <p className="line-clamp-2 font-medium text-[#18181B]">
                        {reel.hookText}
                      </p>
                      {reel.ocrText && (
                        <p className="mt-0.5 font-mono text-[11px] text-[#71717A]">
                          OCR: {reel.ocrText}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <select
                        value={reel.hookType}
                        disabled={updatingHookId === reel.id}
                        onChange={(e) => handleRetagHookType(reel.id, e.target.value)}
                        className="rounded-lg border border-[#D4CFC7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181B] focus:border-[#D94E28] focus:outline-none"
                      >
                        {HOOK_TYPES.map((ht) => (
                          <option key={ht} value={ht}>
                            {ht}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs uppercase text-[#52525B]">
                      {reel.language}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums">
                      {reel.views !== null ? reel.views.toLocaleString() : "—"}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums">
                      {reel.saves !== null ? reel.saves.toLocaleString() : "—"}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums">
                      {reel.avgWatchTimeMs !== null
                        ? `${(reel.avgWatchTimeMs / 1000).toFixed(1)}s`
                        : "—"}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums">
                      {isLowReach ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-800"
                          title="Meta Insights omits reels_skip_rate on low-reach Reels"
                        >
                          <AlertCircle className="h-3 w-3" />
                          null (low reach)
                        </span>
                      ) : (
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold ${
                            beatsBaseline
                              ? "bg-[#0E7C5B]/10 text-[#0E7C5B]"
                              : "bg-[#D94E28]/10 text-[#D94E28]"
                          }`}
                        >
                          {reel.reelsSkipRate}%
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {reel.permalink ? (
                        <a
                          href={reel.permalink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] hover:text-[#D94E28]"
                        >
                          Reel <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-xs text-[#71717A]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
