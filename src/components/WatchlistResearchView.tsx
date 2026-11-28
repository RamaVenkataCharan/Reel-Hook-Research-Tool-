"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Hash,
  Plus,
  TrendingUp,
  Users,
} from "lucide-react";
import type { HookEntryDto, WatchlistDto, WorkspaceDto } from "./types";

interface Props {
  workspace: WorkspaceDto;
  watchlists: WatchlistDto[];
  hooks: HookEntryDto[];
  hashtagBudgetUsed: number;
  hashtagLimit: number;
  onRefreshAll: () => Promise<void>;
}

export function WatchlistResearchView({
  workspace,
  watchlists,
  hooks,
  hashtagBudgetUsed,
  hashtagLimit,
  onRefreshAll,
}: Props) {
  const [username, setUsername] = useState("");
  const [nicheTag, setNicheTag] = useState("Competitor");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "blocked" | "error";
    text: string;
  } | null>(null);

  const watchlistHooks = hooks
    .filter((h) => h.sourceType === "watchlist")
    .sort((a, b) => (b.outlierScore ?? 0) - (a.outlierScore ?? 0));

  async function handleAddWatchlist(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: workspace.id,
          username: username.trim(),
          nicheTag: nicheTag.trim() || "Competitor",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Watchlist sync failed");

      if (data.blockedReason) {
        setFeedback({
          kind: "blocked",
          text: data.blockedReason,
        });
      } else {
        setFeedback({
          kind: "success",
          text: `Synced @${data.watchlist.username} (${data.syncedHooks.length} Reels, median ${data.watchlist.medianViews.toLocaleString()} views).`,
        });
      }
      setUsername("");
      await onRefreshAll();
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to sync competitor",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Discovery Guardrails & Expectations Banner */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5 lg:col-span-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#D94E28]">
            <Users className="h-4 w-4" />
            Official Business Discovery Watchlists
          </div>
          <h2 className="mt-1.5 text-lg font-semibold text-[#18181B]">
            Track Competitor Business/Creator Accounts & Outlier Scores
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
            Meta&rsquo;s official API supports looking up other <strong>Business and Creator accounts by exact username</strong> (no personal accounts, no arbitrary keyword search, no trending feed). Outlier score compares each Reel&rsquo;s views or likes against that creator&rsquo;s own median.
          </p>

          <form
            onSubmit={handleAddWatchlist}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row"
          >
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="@competitor_username (try @riya.personal.diary to test guardrail)"
              className="flex-1 rounded-xl border border-[#D4CFC7] bg-[#FAF8F5] px-3.5 py-2 text-sm outline-none focus:border-[#D94E28] focus:bg-white"
            />
            <input
              type="text"
              value={nicheTag}
              onChange={(e) => setNicheTag(e.target.value)}
              placeholder="Niche tag"
              className="w-full rounded-xl border border-[#D4CFC7] bg-[#FAF8F5] px-3 py-2 text-sm sm:w-44"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {submitting ? "Querying API..." : "Add & Sync"}
            </button>
          </form>

          {feedback && (
            <div
              className={`mt-3 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.kind === "success"
                  ? "border-[#0E7C5B]/25 bg-[#0E7C5B]/5 text-[#0E7C5B]"
                  : feedback.kind === "blocked"
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              {feedback.kind === "blocked" ? (
                <Ban className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>

        {/* Phase 4 Hashtag Budget Visibility Card */}
        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#18181B]">
              <Hash className="h-4 w-4 text-[#D94E28]" />
              Hashtag API Budget
            </div>
            <span className="rounded-full bg-[#FAF8F5] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52525B] ring-1 ring-[#E5E1DA]">
              Phase 4 Preview
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono text-3xl font-semibold text-[#18181B]">
              {hashtagBudgetUsed}
            </span>
            <span className="font-mono text-sm text-[#71717A]">
              / {hashtagLimit} unique hashtags / 7 days
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5E1DA]">
            <div
              className="h-full rounded-full bg-[#D94E28]"
              style={{
                width: `${Math.min(100, (hashtagBudgetUsed / hashtagLimit) * 100)}%`,
              }}
            />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#52525B]">
            Meta caps Hashtag Search at 30 unique tags per connected account per rolling 7 days (requires{" "}
            <em>Instagram Public Content Access</em> App Review; returns no{" "}
            <code className="font-mono">username</code> field).
          </p>
        </div>
      </div>

      {/* Tracked Competitor Accounts */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {watchlists.map((wl) => {
          const isBlocked = wl.syncStatus === "personal_blocked";
          return (
            <div
              key={wl.id}
              className={`rounded-2xl border p-4 ${
                isBlocked
                  ? "border-amber-300 bg-amber-50/40"
                  : "border-[#E5E1DA] bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-sm font-semibold text-[#18181B]">
                    @{wl.username}
                  </span>
                  <span className="ml-2 rounded bg-[#FAF8F5] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#52525B] ring-1 ring-[#E5E1DA]">
                    {wl.accountType}
                  </span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    isBlocked
                      ? "bg-amber-200/70 text-amber-950"
                      : "bg-[#0E7C5B]/10 text-[#0E7C5B]"
                  }`}
                >
                  {isBlocked ? "Blocked (Personal)" : wl.nicheTag}
                </span>
              </div>

              {!isBlocked && (
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#FAF8F5] p-2.5 font-mono text-xs">
                  <div>
                    <p className="text-[10px] text-[#71717A]">Followers</p>
                    <p className="font-semibold">
                      {(wl.followersCount / 1000).toFixed(0)}k
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#71717A]">Median Views</p>
                    <p className="font-semibold">
                      {(wl.medianViews / 1000).toFixed(1)}k
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#71717A]">Median Likes</p>
                    <p className="font-semibold">
                      {wl.medianLikes.toLocaleString()}
                    </p>
                  </div>
                </div>
              )}

              {wl.syncNote && (
                <p className="mt-2.5 text-xs leading-relaxed text-[#52525B]">
                  {wl.syncNote}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Outlier Leaderboard */}
      <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#D94E28]" />
              <h3 className="text-base font-semibold text-[#18181B]">
                Competitor Outlier Reels (Ranked vs Creator Median)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Note: Saves, shares, and <code className="font-mono">reels_skip_rate</code> are restricted to your own connected accounts; competitor Reels with licensed audio show metadata-only status per July 2026 Meta rules.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {watchlistHooks.map((item) => {
            const isOmitted = item.mediaAccessStatus.startsWith("omitted_");
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#F0ECE4] bg-[#FAF8F5]/70 p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#18181B]">
                      {item.creatorHandle}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-[#3F3F46] ring-1 ring-[#E5E1DA]">
                      {item.hookType}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#52525B] ring-1 ring-[#E5E1DA]">
                      {item.language}
                    </span>
                    {isOmitted && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                        <AlertTriangle className="h-3 w-3" />
                        media_url omitted (metadata-only)
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-[#18181B]">
                    &ldquo;{item.hookText}&rdquo;
                  </p>
                  {item.ocrText && (
                    <p className="font-mono text-[11px] text-[#52525B]">
                      OCR: {item.ocrText}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-4 font-mono text-xs">
                  <div className="text-right">
                    <p className="text-[#71717A]">Views</p>
                    <p className="font-semibold text-[#18181B]">
                      {item.views !== null ? item.views.toLocaleString() : "Hidden"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[#71717A]">Outlier</p>
                    <p className="rounded-lg bg-[#D94E28]/10 px-2.5 py-1 font-semibold text-[#D94E28]">
                      {item.outlierScore !== null ? `${item.outlierScore}x` : "—"}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
