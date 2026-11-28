import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, lt } from "drizzle-orm";
import crypto from "node:crypto";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import { complianceLogs, hookEntries, workspaces } from "@/db/schema";

export async function GET(req: NextRequest) {
  await ensureDatabaseReady();
  const workspaceId = req.nextUrl.searchParams.get("workspaceId");
  const db = getDb();

  const logs = workspaceId
    ? await db
        .select()
        .from(complianceLogs)
        .where(eq(complianceLogs.workspaceId, workspaceId))
        .orderBy(desc(complianceLogs.createdAt))
        .limit(50)
    : await db
        .select()
        .from(complianceLogs)
        .orderBy(desc(complianceLogs.createdAt))
        .limit(50);

  return NextResponse.json({
    logs,
    policies: {
      rawVideoStored: false,
      authorizedSourcesOnly: true,
      supportedDiscovery: [
        "Direct user clip upload (MP4/MOV/WebM, temporary scratch purge)",
        "Pasted official Instagram Reel permalink + manual transcript / metadata",
        "Own-account Instagram Login + Insights API (including reels_skip_rate)",
        "Official Business Discovery by exact Business/Creator username",
      ],
      blockedPatterns: [
        "Personal accounts (Basic Display API shut down Dec 4, 2024)",
        "Logged-in or logged-off automated scraping",
        "Unauthorized third-party scraper vendors",
        "Video file caching or re-serving",
      ],
      lawsAndTerms: [
        "Meta Platform Terms & Automated Data Collection Terms (Oct 7, 2024)",
        "India Digital Personal Data Protection (DPDP) Act",
        "EU GDPR data minimization & right to erasure",
      ],
    },
  });
}

export async function POST(req: NextRequest) {
  await ensureDatabaseReady();
  const body = await req.json();
  const schema = z.object({
    workspaceId: z.string().min(1),
    action: z.enum(["run_retention_purge"]),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid compliance action" }, { status: 400 });
  }

  const db = getDb();
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, parsed.data.workspaceId));
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const cutoff = new Date(Date.now() - ws.retentionDays * 86_400_000);
  const deleted = await db
    .delete(hookEntries)
    .where(
      and(
        eq(hookEntries.workspaceId, ws.id),
        lt(hookEntries.createdAt, cutoff)
      )
    )
    .returning();

  await db.insert(complianceLogs).values({
    id: `comp-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: ws.id,
    eventType: "retention_cleanup",
    detail: `Executed ${ws.retentionDays}-day retention sweep: purged ${deleted.length} expired derived hook records.`,
    metadataJson: { retentionDays: ws.retentionDays, purgedCount: deleted.length },
  });

  return NextResponse.json({
    purgedCount: deleted.length,
    retentionDays: ws.retentionDays,
  });
}
