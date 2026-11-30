import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import { complianceLogs, hookEntries } from "@/db/schema";
import { APPROVAL_STATUSES, HOOK_TYPES } from "@/lib/types";
import crypto from "node:crypto";

const PatchHookSchema = z.object({
  hookType: z.enum(HOOK_TYPES).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  reviewerNote: z.string().max(500).optional(),
  approvedBy: z.string().max(100).nullable().optional(),
  hookText: z.string().min(2).max(400).optional(),
  transcript: z.string().max(2000).optional(),
  ocrText: z.string().max(1000).optional(),
  tags: z.array(z.string()).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDatabaseReady();
  const { id } = await context.params;
  const body = await req.json();
  const parsed = PatchHookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid hook update", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const db = getDb();
  const [updated] = await db
    .update(hookEntries)
    .set({
      ...parsed.data,
      updatedAt: new Date(),
    })
    .where(eq(hookEntries.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Hook entry not found" }, { status: 404 });
  }

  return NextResponse.json({ hook: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDatabaseReady();
  const { id } = await context.params;
  const db = getDb();

  const [deleted] = await db
    .delete(hookEntries)
    .where(eq(hookEntries.id, id))
    .returning();

  if (!deleted) {
    return NextResponse.json({ error: "Hook entry not found" }, { status: 404 });
  }

  await db.insert(complianceLogs).values({
    id: `comp-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: deleted.workspaceId,
    eventType: "retention_cleanup",
    detail: `Deleted derived hook entry ${deleted.id} (${deleted.creatorHandle}) on user request.`,
    metadataJson: { hookId: deleted.id, creatorHandle: deleted.creatorHandle },
  });

  return NextResponse.json({ deletedId: deleted.id });
}
