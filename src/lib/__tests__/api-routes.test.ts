import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { resetDbForTests } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { resolveFfmpegPath } from "@/lib/media-pipeline";
import { POST as uploadAnalyze } from "@/app/api/analyze/upload/route";
import { POST as postPermalink } from "@/app/api/hooks/permalink/route";
import { PATCH as patchHook } from "@/app/api/hooks/[id]/route";
import { GET as getSkipRate } from "@/app/api/analytics/skip-rate/route";
import { POST as connectMeta } from "@/app/api/meta/connect/route";
import { POST as syncMeta } from "@/app/api/meta/sync/route";
import { POST as postCompliance } from "@/app/api/compliance/route";

const execFileAsync = promisify(execFile);

describe("End-to-end API route handlers", () => {
  beforeAll(async () => {
    process.env.HOOKLAB_TEST_DB = "memory";
    await resetDbForTests();
    await ensureDatabaseReady();
  });

  afterAll(async () => {
    await resetDbForTests();
    delete process.env.HOOKLAB_TEST_DB;
  });

  it("uploads an MP4 clip, runs FFmpeg extraction, purges raw video, and persists derived hook", async () => {
    const ffmpegPath = resolveFfmpegPath();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hooklab-api-test-"));
    const mp4Path = path.join(tmpDir, "clip.mp4");

    try {
      await execFileAsync(ffmpegPath, [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=0x0E7C5B:s=360x640:d=2.0",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=16000:cl=mono",
        "-t",
        "2.0",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        mp4Path,
      ]);

      const fileBytes = fs.readFileSync(mp4Path);
      const form = new FormData();
      form.append(
        "file",
        new File([fileBytes], "hinglish-draft.mp4", { type: "video/mp4" })
      );
      form.append("workspaceId", "ws-verve-india");
      form.append("creatorHandle", "@verve.draft");
      form.append(
        "manualTranscript",
        "7 din mein acidity kam karne ka real proof dekho"
      );

      const req = new NextRequest("http://localhost:3000/api/analyze/upload", {
        method: "POST",
        body: form,
      });

      const res = await uploadAnalyze(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.hook.rawVideoPurged).toBe(true);
      expect(data.hook.mediaAccessStatus).toBe("user_uploaded");
      expect(data.hook.language).toBe("hinglish");
      expect(data.extracted.rawVideoPurged).toBe(true);
      expect(data.extracted.framesExtracted).toBeGreaterThanOrEqual(1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("rejects non-Instagram URLs and saves valid Hindi permalink entry", async () => {
    const badReq = new NextRequest("http://localhost:3000/api/hooks/permalink", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: "ws-verve-india",
        permalink: "https://example.com/not-a-reel",
        creatorHandle: "@creator",
        manualTranscript: "test",
      }),
    });
    const badRes = await postPermalink(badReq);
    expect(badRes.status).toBe(400);

    const goodReq = new NextRequest("http://localhost:3000/api/hooks/permalink", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: "ws-verve-india",
        permalink: "https://www.instagram.com/reel/D_test_hindi_1/",
        creatorHandle: "@hindi.health",
        manualTranscript: "पेट की सूजन 7 दिन में कम करने का सही तरीका",
        mediaAccessReason: "omitted_licensed_audio",
        views: 92000,
        likes: 4100,
      }),
    });
    const goodRes = await postPermalink(goodReq);
    expect(goodRes.status).toBe(201);
    const data = await goodRes.json();
    expect(data.hook.language).toBe("hi");
    expect(data.hook.script).toBe("devanagari");
    expect(data.hook.mediaAccessStatus).toBe("omitted_licensed_audio");
  });

  it("connects sandbox IG account, syncs reels_skip_rate, and updates analytics on re-tag", async () => {
    const connReq = new NextRequest("http://localhost:3000/api/meta/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: "ws-kalaakar",
        username: "@kalaakar.studio.2",
        accountType: "BUSINESS",
        authMode: "instagram_login",
      }),
    });
    const connRes = await connectMeta(connReq);
    expect(connRes.status).toBe(201);
    const connData = await connRes.json();
    expect(connData.account.username).toBe("kalaakar.studio.2");

    const syncReq = new NextRequest("http://localhost:3000/api/meta/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountId: connData.account.id }),
    });
    const syncRes = await syncMeta(syncReq);
    expect(syncRes.status).toBe(200);
    const syncData = await syncRes.json();
    expect(syncData.syncedCount).toBe(2);

    const skipRes = await getSkipRate(
      new NextRequest(
        "http://localhost:3000/api/analytics/skip-rate?workspaceId=ws-kalaakar"
      )
    );
    expect(skipRes.status).toBe(200);
    const skipData = await skipRes.json();
    expect(skipData.summary.measuredReels).toBeGreaterThanOrEqual(4);

    // Re-tag one own reel and ensure PATCH succeeds
    const targetId = skipData.ownReels[0].id;
    const patchRes = await patchHook(
      new NextRequest(`http://localhost:3000/api/hooks/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hookType: "Pattern Interrupt",
          approvalStatus: "approved",
        }),
      }),
      { params: Promise.resolve({ id: targetId }) }
    );
    expect(patchRes.status).toBe(200);
  });

  it("executes retention sweep compliance check", async () => {
    const res = await postCompliance(
      new NextRequest("http://localhost:3000/api/compliance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: "ws-verve-india",
          action: "run_retention_purge",
        }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.retentionDays).toBe(180);
  });
});
