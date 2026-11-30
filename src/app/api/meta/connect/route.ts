import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import { connectedAccounts, workspaces } from "@/db/schema";
import { buildInstagramLoginOAuthUrl, getMetaEnvStatus } from "@/lib/meta-api";

const ConnectSchema = z.object({
  workspaceId: z.string().min(1),
  username: z.string().min(2).max(60),
  accountType: z.enum(["BUSINESS", "CREATOR"]).default("CREATOR"),
  authMode: z
    .enum(["instagram_login", "facebook_login", "sandbox_demo"])
    .default("instagram_login"),
  followersCount: z.number().int().nonnegative().optional(),
});

export async function GET() {
  return NextResponse.json({ metaStatus: getMetaEnvStatus() });
}

export async function POST(req: NextRequest) {
  await ensureDatabaseReady();
  const body = await req.json();
  const parsed = ConnectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid account connection payload", issues: parsed.error.issues },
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

  const metaStatus = getMetaEnvStatus();
  if (metaStatus.hasAppCredentials && parsed.data.authMode !== "sandbox_demo") {
    const state = Buffer.from(
      JSON.stringify({
        workspaceId: parsed.data.workspaceId,
        nonce: crypto.randomUUID(),
      })
    ).toString("base64url");
    const oauthUrl = buildInstagramLoginOAuthUrl(state);
    return NextResponse.json({ mode: "live_oauth", oauthUrl });
  }

  const cleanUsername = parsed.data.username.replace(/^@+/, "").trim().toLowerCase();
  const scopes =
    parsed.data.authMode === "facebook_login"
      ? ["instagram_basic", "instagram_manage_insights", "pages_show_list"]
      : ["instagram_business_basic", "instagram_business_manage_insights"];

  const id = `acc-${crypto.randomUUID().slice(0, 8)}`;
  const [created] = await db
    .insert(connectedAccounts)
    .values({
      id,
      workspaceId: parsed.data.workspaceId,
      igUserId: `178414${Math.floor(100000000 + Math.random() * 899999999)}`,
      username: cleanUsername,
      accountType: parsed.data.accountType,
      authMode: parsed.data.authMode,
      scopesJson: scopes,
      followersCount: parsed.data.followersCount ?? 45000,
      baselineViewsMedian: 22000,
      baselineSkipRate: null,
      accessTokenEncrypted: `sandbox_${crypto.randomUUID()}`,
      lastSyncedAt: null,
      status: "connected",
    })
    .returning();

  return NextResponse.json(
    {
      mode: "sandbox_demo",
      account: {
        id: created.id,
        igUserId: created.igUserId,
        username: created.username,
        accountType: created.accountType,
        authMode: created.authMode,
        scopesJson: created.scopesJson,
        followersCount: created.followersCount,
        status: created.status,
      },
    },
    { status: 201 }
  );
}
