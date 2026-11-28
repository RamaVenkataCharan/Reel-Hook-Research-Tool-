import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import crypto from "node:crypto";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import {
  workspaces,
  workspaceSeats,
  connectedAccounts,
  hookEntries,
  competitorWatchlists,
} from "@/db/schema";

const CreateWorkspaceSchema = z.object({
  name: z.string().min(2).max(80),
  niche: z.string().min(2).max(120),
  primaryLanguage: z.enum(["en", "hinglish", "hi", "multi"]).default("hinglish"),
  region: z.enum(["IN", "GLOBAL"]).default("IN"),
  agencyBrandName: z.string().min(2).max(80).default("HookLab Studio"),
  clientContactName: z.string().max(80).optional(),
  retentionDays: z.number().int().min(7).max(730).default(180),
});

export async function GET() {
  await ensureDatabaseReady();
  const db = getDb();

  const [wsRows, seatRows, accRows, wlRows, hookRows] = await Promise.all([
    db.select().from(workspaces).orderBy(workspaces.createdAt),
    db.select().from(workspaceSeats),
    db.select().from(connectedAccounts).where(eq(connectedAccounts.status, "connected")),
    db.select().from(competitorWatchlists),
    db
      .select({
        id: hookEntries.id,
        workspaceId: hookEntries.workspaceId,
        sourceType: hookEntries.sourceType,
        reelsSkipRate: hookEntries.reelsSkipRate,
        approvalStatus: hookEntries.approvalStatus,
      })
      .from(hookEntries),
  ]);

  const enriched = wsRows.map((ws) => {
    const seats = seatRows.filter((s) => s.workspaceId === ws.id);
    const accounts = accRows
      .filter((a) => a.workspaceId === ws.id)
      .map((a) => ({
        id: a.id,
        igUserId: a.igUserId,
        username: a.username,
        accountType: a.accountType,
        authMode: a.authMode,
        scopesJson: a.scopesJson,
        followersCount: a.followersCount,
        baselineViewsMedian: a.baselineViewsMedian,
        baselineSkipRate: a.baselineSkipRate,
        lastSyncedAt: a.lastSyncedAt,
        status: a.status,
      }));
    const watchlists = wlRows.filter((w) => w.workspaceId === ws.id);
    const hooks = hookRows.filter((h) => h.workspaceId === ws.id);
    return {
      ...ws,
      seats,
      connectedAccounts: accounts,
      watchlistCount: watchlists.filter((w) => w.syncStatus === "active").length,
      hookCount: hooks.length,
      approvedCount: hooks.filter((h) => h.approvalStatus === "approved").length,
      ownMeasuredCount: hooks.filter(
        (h) => h.sourceType === "own_account" && h.reelsSkipRate !== null
      ).length,
    };
  });

  return NextResponse.json({ workspaces: enriched });
}

export async function POST(req: NextRequest) {
  await ensureDatabaseReady();
  const body = await req.json();
  const parsed = CreateWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid workspace details", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const db = getDb();
  const id = `ws-${crypto.randomUUID().slice(0, 8)}`;
  const baseSlug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const slug = `${baseSlug || "client"}-${id.slice(-4)}`;

  const [created] = await db
    .insert(workspaces)
    .values({
      id,
      name: parsed.data.name,
      slug,
      niche: parsed.data.niche,
      primaryLanguage: parsed.data.primaryLanguage,
      region: parsed.data.region,
      agencyBrandName: parsed.data.agencyBrandName,
      clientContactName: parsed.data.clientContactName ?? null,
      retentionDays: parsed.data.retentionDays,
    })
    .returning();

  await db.insert(workspaceSeats).values({
    id: `seat-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: id,
    name: "Workspace Admin",
    email: "admin@agency.local",
    role: "agency_admin",
  });

  return NextResponse.json({ workspace: created }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  await ensureDatabaseReady();
  const body = await req.json();
  const schema = z.object({
    id: z.string().min(1),
    agencyBrandName: z.string().min(2).max(80).optional(),
    retentionDays: z.number().int().min(7).max(730).optional(),
    niche: z.string().min(2).max(120).optional(),
    primaryLanguage: z.enum(["en", "hinglish", "hi", "multi"]).optional(),
    addSeat: z
      .object({
        name: z.string().min(2),
        email: z.string().email(),
        role: z.enum(["agency_admin", "strategist", "client_reviewer"]),
      })
      .optional(),
  });

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid workspace update", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const db = getDb();
  const { id, addSeat, ...updates } = parsed.data;
  if (Object.keys(updates).length > 0) {
    await db.update(workspaces).set(updates).where(eq(workspaces.id, id));
  }

  if (addSeat) {
    await db.insert(workspaceSeats).values({
      id: `seat-${crypto.randomUUID().slice(0, 8)}`,
      workspaceId: id,
      name: addSeat.name,
      email: addSeat.email,
      role: addSeat.role,
    });
  }

  const [updated] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, id))
    .orderBy(desc(workspaces.createdAt));

  const seats = await db
    .select()
    .from(workspaceSeats)
    .where(eq(workspaceSeats.workspaceId, id));

  return NextResponse.json({ workspace: { ...updated, seats } });
}
