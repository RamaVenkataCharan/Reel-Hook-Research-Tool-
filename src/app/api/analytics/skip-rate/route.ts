import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import {
  connectedAccounts,
  hashtagBudgetUsage,
  hookEntries,
} from "@/db/schema";
import { computeSkipRateAnalytics } from "@/lib/analytics";

export async function GET(req: NextRequest) {
  await ensureDatabaseReady();
  const workspaceId = req.nextUrl.searchParams.get("workspaceId");
  if (!workspaceId) {
    return NextResponse.json({ error: "workspaceId is required" }, { status: 400 });
  }

  const db = getDb();
  const [ownReels, accounts, hashtagRows] = await Promise.all([
    db
      .select()
      .from(hookEntries)
      .where(
        and(
          eq(hookEntries.workspaceId, workspaceId),
          eq(hookEntries.sourceType, "own_account")
        )
      )
      .orderBy(desc(hookEntries.publishedAt)),
    db
      .select({
        id: connectedAccounts.id,
        igUserId: connectedAccounts.igUserId,
        username: connectedAccounts.username,
        accountType: connectedAccounts.accountType,
        authMode: connectedAccounts.authMode,
        scopesJson: connectedAccounts.scopesJson,
        followersCount: connectedAccounts.followersCount,
        baselineViewsMedian: connectedAccounts.baselineViewsMedian,
        baselineSkipRate: connectedAccounts.baselineSkipRate,
        lastSyncedAt: connectedAccounts.lastSyncedAt,
        status: connectedAccounts.status,
      })
      .from(connectedAccounts)
      .where(
        and(
          eq(connectedAccounts.workspaceId, workspaceId),
          eq(connectedAccounts.status, "connected")
        )
      ),
    db
      .select()
      .from(hashtagBudgetUsage)
      .where(
        and(
          eq(hashtagBudgetUsage.workspaceId, workspaceId),
          gte(hashtagBudgetUsage.queriedAt, new Date(Date.now() - 7 * 86_400_000))
        )
      ),
  ]);

  const summary = computeSkipRateAnalytics(ownReels);
  const uniqueHashtags7d = Array.from(
    new Set(hashtagRows.map((h) => h.hashtag.toLowerCase()))
  );

  return NextResponse.json({
    summary,
    ownReels,
    accounts,
    hashtagBudget: {
      used7d: uniqueHashtags7d.length,
      limitPerAccount7d: 30,
      hashtags: uniqueHashtags7d,
    },
  });
}
