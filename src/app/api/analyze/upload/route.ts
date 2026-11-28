import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import { complianceLogs, hookEntries, workspaces } from "@/db/schema";
import { extractHookWindowFromBuffer } from "@/lib/media-pipeline";
import { analyzeHookContent } from "@/lib/ai-analyzer";

export async function POST(req: NextRequest) {
  await ensureDatabaseReady();
  const formData = await req.formData();

  const file = formData.get("file");
  const workspaceId = String(formData.get("workspaceId") || "").trim();
  const existingHookId = String(formData.get("existingHookId") || "").trim();
  const creatorHandle =
    String(formData.get("creatorHandle") || "").trim() || "@uploaded.reel";
  const permalinkRaw = String(formData.get("permalink") || "").trim();
  const caption = String(formData.get("caption") || "").trim();
  const manualTranscript = String(formData.get("manualTranscript") || "").trim();
  const manualOcrText = String(formData.get("manualOcrText") || "").trim();
  const openaiKey = req.headers.get("x-openai-key")?.trim() || undefined;
  const geminiKey = req.headers.get("x-gemini-key")?.trim() || undefined;

  if (!workspaceId) {
    return NextResponse.json({ error: "workspaceId is required" }, { status: 400 });
  }

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { error: "Please attach an MP4, MOV, or WebM Reel clip" },
      { status: 400 }
    );
  }

  if (file.size > 150 * 1024 * 1024) {
    return NextResponse.json(
      { error: "File exceeds 150MB upload cap for 1-5s hook extraction" },
      { status: 400 }
    );
  }

  const db = getDb();
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const videoBuffer = Buffer.from(await file.arrayBuffer());
  const extracted = await extractHookWindowFromBuffer({
    videoBuffer,
    filename: file.name || "reel.mp4",
    languageHint: ws.primaryLanguage,
  });

  const combinedOcr = [extracted.ocrText, manualOcrText].filter(Boolean).join(" | ");
  const analyzed = await analyzeHookContent({
    transcript: manualTranscript,
    ocrText: combinedOcr,
    caption,
    filename: file.name,
    workspaceNiche: ws.niche,
    preferredLanguage: ws.primaryLanguage,
    audioBuffer5s: extracted.audioBuffer5s,
    firstFramePngBuffer: extracted.firstFramePngBuffer,
    frameMetrics: {
      width: extracted.width,
      height: extracted.height,
      durationSec: extracted.durationSec,
      hasAudioStream: extracted.hasAudioStream,
      framesExtracted: extracted.framesExtracted,
      ocrConfidence: extracted.ocrConfidence,
    },
    openaiApiKey: openaiKey,
    geminiApiKey: geminiKey,
  });

  if (existingHookId) {
    const [updated] = await db
      .update(hookEntries)
      .set({
        durationSec: extracted.durationSec ?? undefined,
        mediaAccessStatus: "user_uploaded",
        hookText: analyzed.hookText,
        transcript: analyzed.transcript,
        ocrText: analyzed.ocrText,
        firstFrameDescription: analyzed.firstFrameDescription,
        hookType: analyzed.hookType,
        language: analyzed.language,
        script: analyzed.script,
        deliveryPacing: analyzed.deliveryPacing,
        visualTrigger: analyzed.visualTrigger,
        hookScore: analyzed.hookScore,
        analysisEngine: analyzed.analysisEngine,
        analysisJson: analyzed.analysisJson,
        estimatedCostUsd: analyzed.estimatedCostUsd,
        rawVideoPurged: extracted.rawVideoPurged,
        updatedAt: new Date(),
      })
      .where(eq(hookEntries.id, existingHookId))
      .returning();

    await db.insert(complianceLogs).values({
      id: `comp-${crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      eventType: "temp_media_purged",
      detail: `Upgraded metadata-only entry ${existingHookId} via temporary upload (${file.name}); raw video deleted after 1-5s extraction.`,
      metadataJson: {
        existingHookId,
        rawVideoPurged: extracted.rawVideoPurged,
        framesExtracted: extracted.framesExtracted,
      },
    });

    return NextResponse.json({ hook: updated, extracted: { ...extracted, audioBuffer5s: undefined, firstFramePngBuffer: undefined } });
  }

  const newId = `hook-up-${crypto.randomUUID().slice(0, 8)}`;
  const formattedHandle = creatorHandle.startsWith("@")
    ? creatorHandle
    : `@${creatorHandle}`;

  const [created] = await db
    .insert(hookEntries)
    .values({
      id: newId,
      workspaceId,
      sourceType: "upload",
      creatorHandle: formattedHandle,
      creatorAccountType: "UPLOAD_LOCAL",
      permalink: permalinkRaw || null,
      publishedAt: new Date(),
      durationSec: extracted.durationSec,
      mediaAccessStatus: "user_uploaded",
      oembedSupported: Boolean(permalinkRaw),
      caption,
      hookText: analyzed.hookText,
      transcript: analyzed.transcript,
      ocrText: analyzed.ocrText,
      firstFrameDescription: analyzed.firstFrameDescription,
      hookType: analyzed.hookType,
      language: analyzed.language,
      script: analyzed.script,
      deliveryPacing: analyzed.deliveryPacing,
      visualTrigger: analyzed.visualTrigger,
      hookScore: analyzed.hookScore,
      analysisEngine: analyzed.analysisEngine,
      analysisJson: analyzed.analysisJson,
      estimatedCostUsd: analyzed.estimatedCostUsd,
      tags: analyzed.tags,
      approvalStatus: "draft",
      reviewerNote: "",
      rawVideoPurged: extracted.rawVideoPurged,
    })
    .returning();

  await db.insert(complianceLogs).values({
    id: `comp-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId,
    eventType: "temp_media_purged",
    detail: `Processed uploaded clip (${file.name}) in temporary sandbox (${extracted.framesExtracted} keyframes, ${extracted.hasAudioStream ? "5s audio extracted" : "no audio track"}); stored derived text only and purged raw video.`,
    metadataJson: {
      hookId: newId,
      durationSec: extracted.durationSec,
      framesExtracted: extracted.framesExtracted,
      rawVideoPurged: extracted.rawVideoPurged,
    },
  });

  return NextResponse.json(
    {
      hook: created,
      extracted: {
        durationSec: extracted.durationSec,
        width: extracted.width,
        height: extracted.height,
        hasAudioStream: extracted.hasAudioStream,
        framesExtracted: extracted.framesExtracted,
        ocrConfidence: extracted.ocrConfidence,
        rawVideoPurged: extracted.rawVideoPurged,
      },
    },
    { status: 201 }
  );
}
