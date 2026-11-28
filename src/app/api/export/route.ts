import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import crypto from "node:crypto";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import { complianceLogs, hookEntries, workspaces } from "@/db/schema";
import { computeSkipRateAnalytics } from "@/lib/analytics";
import { buildAgencyWorkbookBuffer, buildHooksCsv } from "@/lib/export";

export async function GET(req: NextRequest) {
  await ensureDatabaseReady();
  const sp = req.nextUrl.searchParams;
  const workspaceId = sp.get("workspaceId");
  const format = sp.get("format") === "xlsx" ? "xlsx" : "csv";
  const sourceType = sp.get("sourceType");
  const hookType = sp.get("hookType");
  const language = sp.get("language");
  const approvalStatus = sp.get("approvalStatus");

  if (!workspaceId) {
    return NextResponse.json({ error: "workspaceId is required" }, { status: 400 });
  }

  const db = getDb();
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const allHooks = await db
    .select()
    .from(hookEntries)
    .where(eq(hookEntries.workspaceId, workspaceId))
    .orderBy(desc(hookEntries.publishedAt));

  const filtered = allHooks.filter((h) => {
    if (sourceType && sourceType !== "all" && h.sourceType !== sourceType) return false;
    if (hookType && hookType !== "all" && h.hookType !== hookType) return false;
    if (language && language !== "all" && h.language !== language) return false;
    if (
      approvalStatus &&
      approvalStatus !== "all" &&
      h.approvalStatus !== approvalStatus
    ) {
      return false;
    }
    return true;
  });

  const ownHooks = allHooks.filter((h) => h.sourceType === "own_account");
  const skipSummary = computeSkipRateAnalytics(ownHooks);

  await db.insert(complianceLogs).values({
    id: `comp-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId,
    eventType: "export_generated",
    detail: `Generated white-label ${format.toUpperCase()} export (${filtered.length} hooks) branded as "${ws.agencyBrandName}".`,
    metadataJson: { format, rowCount: filtered.length },
  });

  if (format === "xlsx") {
    const buffer = await buildAgencyWorkbookBuffer({
      agencyBrandName: ws.agencyBrandName,
      workspaceName: ws.name,
      niche: ws.niche,
      baselineSkipRate: skipSummary.accountBaselineSkipRate,
      skipRateStats: skipSummary.byHookType,
      rows: filtered,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${ws.slug}-hooklab-report.xlsx"`,
      },
    });
  }

  const csv = buildHooksCsv({
    agencyBrandName: ws.agencyBrandName,
    workspaceName: ws.name,
    rows: filtered,
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${ws.slug}-hooklab-library.csv"`,
    },
  });
}
