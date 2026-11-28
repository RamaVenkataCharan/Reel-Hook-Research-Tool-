import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import {
  extractHookWindowFromBuffer,
  resolveFfmpegPath,
  withTempWorkspace,
} from "@/lib/media-pipeline";

const execFileAsync = promisify(execFile);

describe("FFmpeg media extraction & raw-video purge compliance", () => {
  it("extracts 1-5s audio + keyframes from real MP4 and purges temporary directory", async () => {
    const ffmpegPath = resolveFfmpegPath();
    const tmpFixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), "hooklab-fixture-"));
    const sampleMp4 = path.join(tmpFixtureDir, "sample.mp4");

    try {
      await execFileAsync(ffmpegPath, [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=0xD94E28:s=320x240:d=2.2",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=16000:cl=mono",
        "-t",
        "2.2",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        sampleMp4,
      ]);

      const buf = fs.readFileSync(sampleMp4);
      const beforeTempDirs = fs
        .readdirSync(os.tmpdir())
        .filter((d) => d.startsWith("hooklab-") && !d.startsWith("hooklab-fixture-"));

      const extracted = await extractHookWindowFromBuffer({
        videoBuffer: buf,
        filename: "sample.mp4",
        skipOcr: true,
      });

      const afterTempDirs = fs
        .readdirSync(os.tmpdir())
        .filter((d) => d.startsWith("hooklab-") && !d.startsWith("hooklab-fixture-"));

      expect(extracted.rawVideoPurged).toBe(true);
      expect(extracted.width).toBe(320);
      expect(extracted.height).toBe(240);
      expect(extracted.durationSec).toBeGreaterThanOrEqual(1.8);
      expect(extracted.hasAudioStream).toBe(true);
      expect(extracted.audioBuffer5s?.byteLength).toBeGreaterThan(100);
      expect(extracted.framesExtracted).toBeGreaterThanOrEqual(2);
      expect(extracted.firstFramePngBuffer?.byteLength).toBeGreaterThan(100);
      expect(afterTempDirs).toEqual(beforeTempDirs);
    } finally {
      fs.rmSync(tmpFixtureDir, { recursive: true, force: true });
    }
  });

  it("purges temporary workspace even when extraction throws", async () => {
    let capturedDir = "";
    await expect(
      withTempWorkspace(async (dir) => {
        capturedDir = dir;
        fs.writeFileSync(path.join(dir, "secret_clip.mp4"), "dummy");
        throw new Error("Simulated failure");
      })
    ).rejects.toThrow("Simulated failure");

    expect(fs.existsSync(capturedDir)).toBe(false);
  });
});
