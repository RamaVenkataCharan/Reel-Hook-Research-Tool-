import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import {
  complianceLogs,
  connectedAccounts,
  hashtagBudgetUsage,
  hookEntries,
} from "@/db/schema";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDatabaseReady();
  const { id } = await context.params;
  const db = getDb();

  const [account] = await db
    .select()
    .from(connectedAccounts)
    .where(eq(connectedAccounts.id, id));
  if (!account) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  // Cascade purge synced creator captions, handles, and skip-rate insights per GDPR / India DPDP Act & Meta Platform Terms
  const deletedHooks = await db
    .delete(hookEntries)
    .where(eq(hookEntries.connectedAccountId, id))
    .returning();

  await db
    .delete(hashtagBudgetUsage)
    .where(eq(hashtagBudgetUsage.connectedAccountId, id));

  await db
    .update(connectedAccounts)
    .set({
      status: "disconnected",
      accessTokenEncrypted: null,
      baselineSkipRate: null,
    })
    .where(eq(connectedAccounts.id, id));

  await db.insert(complianceLogs).values({
    id: `comp-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: account.workspaceId,
    eventType: "account_disconnected_purged",
    detail: `Disconnected @${account.username}, revoked token, and purged ${deletedHooks.length} synced own-account Reels & skip-rate insights (GDPR / India DPDP compliance).`,
    metadataJson: {
      accountId: id,
      username: account.username,
      purgedHookCount: deletedHooks.length,
    },
  });

  return NextResponse.json({
    disconnectedId: id,
    purgedHookCount: deletedHooks.length,
  });
}
