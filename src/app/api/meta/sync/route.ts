import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import crypto from "node:crypto";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import { connectedAccounts, hookEntries, workspaces } from "@/db/schema";
import { fetchOwnReelsWithInsights } from "@/lib/meta-api";
import { analyzeHookContent } from "@/lib/ai-analyzer";
import { computeMedian } from "@/lib/analytics";

const SyncSchema = z.object({
  accountId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  await ensureDatabaseReady();
  const body = await req.json();
  const parsed = SyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "accountId is required" }, { status: 400 });
  }

  const db = getDb();
  const [account] = await db
    .select()
    .from(connectedAccounts)
    .where(eq(connectedAccounts.id, parsed.data.accountId));

  if (!account || account.status !== "connected") {
    return NextResponse.json(
      { error: "Connected Instagram account not found" },
      { status: 404 }
    );
  }

  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, account.workspaceId));

  const syncRes = await fetchOwnReelsWithInsights({
    igUserId: account.igUserId,
    accessToken: account.accessTokenEncrypted,
    username: account.username,
    workspaceNiche: ws?.niche || "Creator Content",
    primaryLanguage: ws?.primaryLanguage || "hinglish",
  });

  const existing = await db
    .select()
    .from(hookEntries)
    .where(
      and(
        eq(hookEntries.workspaceId, account.workspaceId),
        eq(hookEntries.connectedAccountId, account.id)
      )
    );
  const existingByMediaId = new Set(existing.map((e) => e.igMediaId).filter(Boolean));

  const inserted = [];
  for (const reel of syncRes.reels) {
    if (existingByMediaId.has(reel.igMediaId)) continue;
    const analyzed = await analyzeHookContent({
      caption: reel.caption,
      workspaceNiche: ws?.niche || "Creator Content",
      preferredLanguage: ws?.primaryLanguage || "hinglish",
    });
    const [row] = await db
      .insert(hookEntries)
      .values({
        id: `hook-own-${crypto.randomUUID().slice(0, 8)}`,
        workspaceId: account.workspaceId,
        sourceType: "own_account",
        connectedAccountId: account.id,
        igMediaId: reel.igMediaId,
        creatorHandle: `@${account.username}`,
        creatorAccountType: account.accountType,
        permalink: reel.permalink,
        publishedAt: reel.publishedAt,
        durationSec: null,
        mediaAccessStatus: reel.mediaAccessStatus,
        oembedSupported: true,
        caption: reel.caption,
        hookText: analyzed.hookText,
        transcript: analyzed.transcript,
        ocrText: analyzed.ocrText,
        firstFrameDescription: analyzed.firstFrameDescription,
        hookType: analyzed.hookType,
        language: analyzed.language,
        script: analyzed.script,
        deliveryPacing: analyzed.deliveryPacing,
        visualTrigger: analyzed.visualTrigger,
        hookScore: analyzed.hookScore,
        analysisEngine: analyzed.analysisEngine,
        analysisJson: analyzed.analysisJson,
        estimatedCostUsd: analyzed.estimatedCostUsd,
        tags: [...analyzed.tags, "insights-sync"],
        views: reel.views,
        reach: reel.reach,
        likes: reel.likes,
        comments: reel.comments,
        saves: reel.saves,
        shares: reel.shares,
        avgWatchTimeMs: reel.avgWatchTimeMs,
        reelsSkipRate: reel.reelsSkipRate,
        skipRateNullReason: reel.skipRateNullReason,
        approvalStatus: "approved",
        reviewerNote: "",
        rawVideoPurged: true,
      })
      .returning();
    inserted.push(row);
  }

  const allOwn = await db
    .select()
    .from(hookEntries)
    .where(
      and(
        eq(hookEntries.workspaceId, account.workspaceId),
        eq(hookEntries.connectedAccountId, account.id)
      )
    );

  const viewsMedian = computeMedian(
    allOwn.map((r) => r.views).filter((v): v is number => v !== null)
  );
  const measuredSkipRates = allOwn
    .map((r) => r.reelsSkipRate)
    .filter((v): v is number => v !== null);
  const avgSkip =
    measuredSkipRates.length > 0
      ? Number(
          (
            measuredSkipRates.reduce((a, b) => a + b, 0) / measuredSkipRates.length
          ).toFixed(1)
        )
      : null;

  await db
    .update(connectedAccounts)
    .set({
      baselineViewsMedian: viewsMedian || account.baselineViewsMedian,
      baselineSkipRate: avgSkip,
      lastSyncedAt: new Date(),
    })
    .where(eq(connectedAccounts.id, account.id));

  return NextResponse.json({
    mode: syncRes.mode,
    syncedCount: inserted.length,
    totalAccountReels: allOwn.length,
    baselineSkipRate: avgSkip,
  });
}
