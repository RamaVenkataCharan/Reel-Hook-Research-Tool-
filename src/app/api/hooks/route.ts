import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import { hookEntries } from "@/db/schema";

export async function GET(req: NextRequest) {
  await ensureDatabaseReady();
  const db = getDb();
  const sp = req.nextUrl.searchParams;
  const workspaceId = sp.get("workspaceId");
  const sourceType = sp.get("sourceType");
  const hookType = sp.get("hookType");
  const language = sp.get("language");
  const mediaAccessStatus = sp.get("mediaAccessStatus");
  const approvalStatus = sp.get("approvalStatus");
  const minOutlier = Number(sp.get("minOutlier") || "0");
  const q = (sp.get("q") || "").trim().toLowerCase();
  const sort = sp.get("sort") || "recent";

  const rows = workspaceId
    ? await db
        .select()
        .from(hookEntries)
        .where(eq(hookEntries.workspaceId, workspaceId))
        .orderBy(desc(hookEntries.publishedAt), desc(hookEntries.createdAt))
    : await db
        .select()
        .from(hookEntries)
        .orderBy(desc(hookEntries.publishedAt), desc(hookEntries.createdAt));

  const filtered = rows.filter((r) => {
    if (sourceType && sourceType !== "all" && r.sourceType !== sourceType) return false;
    if (hookType && hookType !== "all" && r.hookType !== hookType) return false;
    if (language && language !== "all" && r.language !== language) return false;
    if (
      mediaAccessStatus &&
      mediaAccessStatus !== "all" &&
      r.mediaAccessStatus !== mediaAccessStatus
    ) {
      return false;
    }
    if (
      approvalStatus &&
      approvalStatus !== "all" &&
      r.approvalStatus !== approvalStatus
    ) {
      return false;
    }
    if (minOutlier > 0 && (r.outlierScore ?? 0) < minOutlier) return false;
    if (q) {
      const hay = [
        r.creatorHandle,
        r.hookText,
        r.transcript,
        r.ocrText,
        r.caption,
        r.firstFrameDescription,
        r.hookType,
        ...(r.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sort === "skip_rate_asc") {
      if (a.reelsSkipRate === null && b.reelsSkipRate === null) return 0;
      if (a.reelsSkipRate === null) return 1;
      if (b.reelsSkipRate === null) return -1;
      return a.reelsSkipRate - b.reelsSkipRate;
    }
    if (sort === "outlier_desc") {
      return (b.outlierScore ?? -1) - (a.outlierScore ?? -1);
    }
    if (sort === "views_desc") {
      return (b.views ?? -1) - (a.views ?? -1);
    }
    if (sort === "score_desc") {
      return b.hookScore - a.hookScore;
    }
    const da = new Date(a.publishedAt ?? a.createdAt).getTime();
    const dbTime = new Date(b.publishedAt ?? b.createdAt).getTime();
    return dbTime - da;
  });

  return NextResponse.json({ hooks: filtered, total: filtered.length });
}
