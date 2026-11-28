import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function resolveFfmpegPath(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const staticPath = require("ffmpeg-static") as string | null;
    if (staticPath && fs.existsSync(staticPath)) {
      return staticPath;
    }
  } catch {
    // Fallback below
  }

  const localBin = path.join(
    process.cwd(),
    "node_modules",
    "ffmpeg-static",
    process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"
  );
  if (fs.existsSync(localBin)) {
    return localBin;
  }

  return "ffmpeg";
}

export async function withTempWorkspace<T>(
  fn: (tmpDir: string) => Promise<T>
): Promise<{ result: T; rawVideoPurged: true }> {
  const dirName = `hooklab-${crypto.randomUUID()}`;
  const tmpDir = path.join(os.tmpdir(), dirName);
  fs.mkdirSync(tmpDir, { recursive: true });
  try {
    const result = await fn(tmpDir);
    return { result, rawVideoPurged: true };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export interface ParsedFfmpegProbe {
  durationSec: number | null;
  width: number | null;
  height: number | null;
  hasAudioStream: boolean;
}

export function parseFfmpegProbeStderr(stderr: string): ParsedFfmpegProbe {
  let durationSec: number | null = null;
  const durMatch = stderr.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (durMatch) {
    const hrs = Number(durMatch[1]);
    const mins = Number(durMatch[2]);
    const secs = Number(durMatch[3]);
    durationSec = Number((hrs * 3600 + mins * 60 + secs).toFixed(2));
  }

  let width: number | null = null;
  let height: number | null = null;
  const videoMatch = stderr.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  if (videoMatch) {
    width = Number(videoMatch[1]);
    height = Number(videoMatch[2]);
  }

  const hasAudioStream = /Stream #\d+:\d+.*?Audio:/i.test(stderr);

  return { durationSec, width, height, hasAudioStream };
}

async function probeMedia(ffmpegPath: string, inputPath: string): Promise<ParsedFfmpegProbe> {
  try {
    const { stderr } = await execFileAsync(ffmpegPath, ["-hide_banner", "-i", inputPath], {
      timeout: 15000,
    });
    return parseFfmpegProbeStderr(stderr || "");
  } catch (err) {
    const e = err as { stderr?: string };
    if (e?.stderr) {
      return parseFfmpegProbeStderr(e.stderr);
    }
    return { durationSec: null, width: null, height: null, hasAudioStream: false };
  }
}

async function runOcrOnImages(
  imageBuffers: Buffer[],
  languageHint: string
): Promise<{ ocrText: string; ocrConfidence: number }> {
  if (imageBuffers.length === 0) {
    return { ocrText: "", ocrConfidence: 0 };
  }

  let worker: Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>> | null =
    null;
  try {
    const { createWorker } = await import("tesseract.js");
    const langCode =
      languageHint === "hi" || languageHint === "hinglish" || languageHint === "multi"
        ? "eng+hin"
        : "eng";

    try {
      worker = await createWorker(langCode, 1, { logger: () => {} });
    } catch {
      // Fallback to English-only if Hindi traineddata fetch fails offline
      worker = await createWorker("eng", 1, { logger: () => {} });
    }

    const texts: string[] = [];
    const confidences: number[] = [];

    for (const buf of imageBuffers) {
      const res = await worker.recognize(buf);
      const cleaned = res.data.text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length >= 2)
        .join(" | ");
      if (cleaned) {
        texts.push(cleaned);
        confidences.push(res.data.confidence / 100);
      }
    }

    const deduped = Array.from(new Set(texts)).join(" / ");
    const avgConf =
      confidences.length > 0
        ? Number(
            (confidences.reduce((a, b) => a + b, 0) / confidences.length).toFixed(2)
          )
        : 0;

    return { ocrText: deduped, ocrConfidence: avgConf };
  } catch {
    return { ocrText: "", ocrConfidence: 0 };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export interface ExtractedHookMedia {
  durationSec: number | null;
  width: number | null;
  height: number | null;
  hasAudioStream: boolean;
  framesExtracted: number;
  audioBuffer5s: Buffer | null;
  firstFramePngBuffer: Buffer | null;
  ocrText: string;
  ocrConfidence: number;
  rawVideoPurged: true;
}

export async function extractHookWindowFromBuffer(params: {
  videoBuffer: Buffer;
  filename: string;
  languageHint?: string;
  skipOcr?: boolean;
}): Promise<ExtractedHookMedia> {
  const { videoBuffer, filename, languageHint = "hinglish", skipOcr = false } = params;
  const safeExt = path.extname(filename).replace(/[^a-zA-Z0-9.]/g, "") || ".mp4";
  const ffmpegPath = resolveFfmpegPath();

  const { result, rawVideoPurged } = await withTempWorkspace(async (tmpDir) => {
    const inputPath = path.join(tmpDir, `input${safeExt}`);
    fs.writeFileSync(inputPath, videoBuffer);

    const probe = await probeMedia(ffmpegPath, inputPath);

    // 1. Extract first 5 seconds of 16kHz mono PCM audio for ASR if audio stream exists
    let audioBuffer5s: Buffer | null = null;
    if (probe.hasAudioStream) {
      const audioPath = path.join(tmpDir, "hook_5s.wav");
      try {
        await execFileAsync(
          ffmpegPath,
          [
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            inputPath,
            "-t",
            "5",
            "-vn",
            "-acodec",
            "pcm_s16le",
            "-ar",
            "16000",
            "-ac",
            "1",
            audioPath,
          ],
          { timeout: 25000 }
        );
        if (fs.existsSync(audioPath)) {
          audioBuffer5s = fs.readFileSync(audioPath);
        }
      } catch {
        audioBuffer5s = null;
      }
    }

    // 2. Extract up to 3 keyframes within first 5 seconds (0.15s, 1.8s, 3.6s)
    const maxTime = probe.durationSec ?? 5;
    const timestamps = [0.15, 1.8, 3.6].filter((t) => t < Math.max(maxTime, 0.5));
    if (timestamps.length === 0) timestamps.push(0);

    const frameBuffers: Buffer[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const framePath = path.join(tmpDir, `frame_${i}.png`);
      try {
        await execFileAsync(
          ffmpegPath,
          [
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-ss",
            String(timestamps[i]),
            "-i",
            inputPath,
            "-frames:v",
            "1",
            "-vf",
            "scale='min(720,iw)':-2",
            framePath,
          ],
          { timeout: 20000 }
        );
        if (fs.existsSync(framePath)) {
          frameBuffers.push(fs.readFileSync(framePath));
        }
      } catch {
        // Continue with remaining keyframes
      }
    }

    // 3. OCR extracted keyframes via Tesseract.js (English + Hindi when available)
    const ocr = skipOcr
      ? { ocrText: "", ocrConfidence: 0 }
      : await runOcrOnImages(frameBuffers, languageHint);

    return {
      durationSec: probe.durationSec,
      width: probe.width,
      height: probe.height,
      hasAudioStream: probe.hasAudioStream,
      framesExtracted: frameBuffers.length,
      audioBuffer5s,
      firstFramePngBuffer: frameBuffers[0] ?? null,
      ocrText: ocr.ocrText,
      ocrConfidence: ocr.ocrConfidence,
    };
  });

  return {
    ...result,
    rawVideoPurged,
  };
}
