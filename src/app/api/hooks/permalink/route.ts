import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import { hookEntries, workspaces } from "@/db/schema";
import { analyzeHookContent } from "@/lib/ai-analyzer";

const PermalinkSchema = z.object({
  workspaceId: z.string().min(1),
  permalink: z
    .string()
    .url()
    .refine(
      (u) => /instagram\.com\/(reel|reels|p)\//i.test(u),
      "Must be an official Instagram Reel or post permalink (instagram.com/reel/...)"
    ),
  creatorHandle: z.string().min(1).max(80),
  caption: z.string().max(2500).default(""),
  manualTranscript: z.string().max(1500).default(""),
  ocrText: z.string().max(1000).default(""),
  mediaAccessReason: z
    .enum(["omitted_licensed_audio", "omitted_downloads_off", "metadata_only"])
    .default("metadata_only"),
  views: z.number().int().nonnegative().nullable().optional(),
  likes: z.number().int().nonnegative().nullable().optional(),
  comments: z.number().int().nonnegative().nullable().optional(),
});

export async function POST(req: NextRequest) {
  await ensureDatabaseReady();
  const body = await req.json();
  const parsed = PermalinkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Reel permalink submission", issues: parsed.error.issues },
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

  const openaiKey = req.headers.get("x-openai-key")?.trim() || undefined;
  const geminiKey = req.headers.get("x-gemini-key")?.trim() || undefined;

  const analyzed = await analyzeHookContent({
    transcript: parsed.data.manualTranscript,
    ocrText: parsed.data.ocrText,
    caption: parsed.data.caption,
    workspaceNiche: ws.niche,
    preferredLanguage: ws.primaryLanguage,
    openaiApiKey: openaiKey,
    geminiApiKey: geminiKey,
  });

  const handle = parsed.data.creatorHandle.startsWith("@")
    ? parsed.data.creatorHandle
    : `@${parsed.data.creatorHandle}`;

  const id = `hook-link-${crypto.randomUUID().slice(0, 8)}`;
  const [created] = await db
    .insert(hookEntries)
    .values({
      id,
      workspaceId: parsed.data.workspaceId,
      sourceType: "permalink",
      creatorHandle: handle,
      creatorAccountType: "CREATOR",
      permalink: parsed.data.permalink,
      publishedAt: new Date(),
      durationSec: null,
      mediaAccessStatus: parsed.data.mediaAccessReason,
      oembedSupported: true,
      caption: parsed.data.caption,
      hookText: analyzed.hookText,
      transcript: analyzed.transcript,
      ocrText: analyzed.ocrText,
      firstFrameDescription:
        parsed.data.mediaAccessReason === "omitted_licensed_audio"
          ? "Metadata-only entry: Meta omits media_url for licensed library audio (post-July 2026 rule). Upload clip if ASR/OCR extraction is needed."
          : parsed.data.mediaAccessReason === "omitted_downloads_off"
            ? "Metadata-only entry: downloads disabled by creator. Saved with caption & manual hook transcript."
            : analyzed.firstFrameDescription,
      hookType: analyzed.hookType,
      language: analyzed.language,
      script: analyzed.script,
      deliveryPacing: analyzed.deliveryPacing,
      visualTrigger: analyzed.visualTrigger,
      hookScore: analyzed.hookScore,
      analysisEngine: analyzed.analysisEngine,
      analysisJson: analyzed.analysisJson,
      estimatedCostUsd: analyzed.estimatedCostUsd,
      tags: [...analyzed.tags, "pasted-permalink"],
      views: parsed.data.views ?? null,
      likes: parsed.data.likes ?? null,
      comments: parsed.data.comments ?? null,
      skipRateNullReason: "not_own_account",
      approvalStatus: "draft",
      reviewerNote: "",
      rawVideoPurged: true,
    })
    .returning();

  return NextResponse.json({ hook: created }, { status: 201 });
}
