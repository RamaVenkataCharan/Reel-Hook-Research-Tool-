import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import crypto from "node:crypto";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import {
  competitorWatchlists,
  complianceLogs,
  connectedAccounts,
  hookEntries,
  workspaces,
} from "@/db/schema";
import { syncCompetitorBusinessDiscovery } from "@/lib/meta-api";
import { analyzeHookContent } from "@/lib/ai-analyzer";

export async function GET(req: NextRequest) {
  await ensureDatabaseReady();
  const workspaceId = req.nextUrl.searchParams.get("workspaceId");
  if (!workspaceId) {
    return NextResponse.json({ error: "workspaceId is required" }, { status: 400 });
  }

  const db = getDb();
  const watchlists = await db
    .select()
    .from(competitorWatchlists)
    .where(eq(competitorWatchlists.workspaceId, workspaceId))
    .orderBy(desc(competitorWatchlists.createdAt));

  return NextResponse.json({ watchlists });
}

const AddWatchlistSchema = z.object({
  workspaceId: z.string().min(1),
  username: z.string().min(2).max(60),
  nicheTag: z.string().min(1).max(60).default("Competitor"),
});

export async function POST(req: NextRequest) {
  await ensureDatabaseReady();
  const body = await req.json();
  const parsed = AddWatchlistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid watchlist handle", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const db = getDb();
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, parsed.data.workspaceId));
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const [ownAcc] = await db
    .select()
    .from(connectedAccounts)
    .where(
      and(
        eq(connectedAccounts.workspaceId, parsed.data.workspaceId),
        eq(connectedAccounts.status, "connected")
      )
    );

  const discovery = await syncCompetitorBusinessDiscovery({
    targetUsername: parsed.data.username,
    ownIgUserId: ownAcc?.igUserId,
    accessToken: ownAcc?.accessTokenEncrypted,
    nicheTag: parsed.data.nicheTag,
  });

  const wlId = `wl-${crypto.randomUUID().slice(0, 8)}`;
  const [watchlist] = await db
    .insert(competitorWatchlists)
    .values({
      id: wlId,
      workspaceId: parsed.data.workspaceId,
      username: discovery.username,
      igUserId: discovery.igUserId,
      accountType: discovery.accountType,
      nicheTag: parsed.data.nicheTag,
      followersCount: discovery.followersCount,
      medianViews: discovery.medianViews,
      medianLikes: discovery.medianLikes,
      mediaCountTracked: discovery.reels.length,
      lastSyncedAt: new Date(),
      syncStatus: discovery.status,
      syncNote: discovery.syncNote,
    })
    .returning();

  if (discovery.status === "personal_blocked") {
    await db.insert(complianceLogs).values({
      id: `comp-${crypto.randomUUID().slice(0, 8)}`,
      workspaceId: parsed.data.workspaceId,
      eventType: "watchlist_blocked_personal",
      detail: `Rejected @${discovery.username} from Business Discovery: personal accounts are outside official Meta API access.`,
      metadataJson: { username: discovery.username },
    });

    return NextResponse.json(
      { watchlist, syncedHooks: [], blockedReason: discovery.syncNote },
      { status: 200 }
    );
  }

  const syncedHooks = [];
  for (const reel of discovery.reels) {
    const analyzed = await analyzeHookContent({
      caption: reel.caption,
      workspaceNiche: ws.niche,
      preferredLanguage: ws.primaryLanguage,
    });

    const isOmitted = reel.mediaAccessStatus !== "media_url_processed";
    const [entry] = await db
      .insert(hookEntries)
      .values({
        id: `hook-wl-${crypto.randomUUID().slice(0, 8)}`,
        workspaceId: parsed.data.workspaceId,
        sourceType: "watchlist",
        watchlistId: wlId,
        igMediaId: reel.igMediaId,
        creatorHandle: `@${discovery.username}`,
        creatorAccountType: discovery.accountType,
        permalink: reel.permalink,
        publishedAt: reel.publishedAt,
        durationSec: isOmitted ? null : 28,
        mediaAccessStatus: reel.mediaAccessStatus,
        oembedSupported: true,
        caption: reel.caption,
        hookText: analyzed.hookText,
        transcript: isOmitted ? "" : analyzed.transcript,
        ocrText: isOmitted ? "" : analyzed.ocrText,
        firstFrameDescription:
          reel.mediaAccessStatus === "omitted_licensed_audio"
            ? "Metadata-only result: Meta omitted media_url because Reel uses licensed audio (July 2026 rule). Click 'Attach Clip' to analyze audio/frames."
            : reel.mediaAccessStatus === "omitted_downloads_off"
              ? "Metadata-only result: creator turned off Reel downloads. Permalink and metrics saved."
              : analyzed.firstFrameDescription,
        hookType: analyzed.hookType,
        language: analyzed.language,
        script: analyzed.script,
        deliveryPacing: analyzed.deliveryPacing,
        visualTrigger: analyzed.visualTrigger,
        hookScore: analyzed.hookScore,
        analysisEngine: isOmitted ? "manual_entry" : analyzed.analysisEngine,
        analysisJson: analyzed.analysisJson,
        estimatedCostUsd: analyzed.estimatedCostUsd,
        tags: [
          ...analyzed.tags,
          ...(reel.outlierScore && reel.outlierScore >= 2
            ? [`${reel.outlierScore}x-outlier`]
            : []),
        ],
        views: reel.views,
        reach: null,
        likes: reel.likes,
        comments: reel.comments,
        saves: null, // Explicitly unavailable via Meta Business Discovery
        shares: null, // Explicitly unavailable via Meta Business Discovery
        avgWatchTimeMs: null,
        reelsSkipRate: null,
        skipRateNullReason: "not_own_account",
        outlierScore: reel.outlierScore,
        outlierBasis: reel.outlierBasis,
        approvalStatus: "draft",
        reviewerNote: "",
        rawVideoPurged: true,
      })
      .returning();

    syncedHooks.push(entry);
  }

  return NextResponse.json({ watchlist, syncedHooks }, { status: 201 });
}
