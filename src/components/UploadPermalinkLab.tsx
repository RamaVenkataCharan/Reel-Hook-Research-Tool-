"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Cpu,
  FileVideo,
  Link as LinkIcon,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import type { HookEntryDto, WorkspaceDto } from "./types";

interface Props {
  workspace: WorkspaceDto;
  onCreatedHook: (hook: HookEntryDto) => Promise<void>;
}

export function UploadPermalinkLab({ workspace, onCreatedHook }: Props) {
  const [mode, setMode] = useState<"upload" | "permalink">("upload");

  // Upload state
  const [file, setFile] = useState<File | null>(null);
  const [uploadHandle, setUploadHandle] = useState("@" + workspace.slug.replace(/-/g, ""));
  const [uploadPermalink, setUploadPermalink] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadTranscript, setUploadTranscript] = useState("");
  const [uploadOcr, setUploadOcr] = useState("");
  const [analyzing, setAnalyzing] = useState(false);

  // Permalink state
  const [permalinkUrl, setPermalinkUrl] = useState("");
  const [linkHandle, setLinkHandle] = useState("");
  const [linkCaption, setLinkCaption] = useState("");
  const [linkTranscript, setLinkTranscript] = useState("");
  const [linkOcr, setLinkOcr] = useState("");
  const [linkReason, setLinkReason] = useState<
    "omitted_licensed_audio" | "omitted_downloads_off" | "metadata_only"
  >("omitted_licensed_audio");
  const [linkViews, setLinkViews] = useState("");
  const [linkLikes, setLinkLikes] = useState("");

  const [resultHook, setResultHook] = useState<HookEntryDto | null>(null);
  const [extractInfo, setExtractInfo] = useState<{
    durationSec: number | null;
    framesExtracted: number;
    hasAudioStream: boolean;
    rawVideoPurged: boolean;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setErrorMsg("Select an MP4, MOV, or WebM Reel clip first.");
      return;
    }
    setAnalyzing(true);
    setErrorMsg(null);
    setResultHook(null);
    setExtractInfo(null);

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("workspaceId", workspace.id);
      form.append("creatorHandle", uploadHandle);
      form.append("permalink", uploadPermalink);
      form.append("caption", uploadCaption);
      form.append("manualTranscript", uploadTranscript);
      form.append("manualOcrText", uploadOcr);

      const headers: Record<string, string> = {};
      const oKey = sessionStorage.getItem("hooklab_openai_key");
      const gKey = sessionStorage.getItem("hooklab_gemini_key");
      if (oKey) headers["x-openai-key"] = oKey;
      if (gKey) headers["x-gemini-key"] = gKey;

      const res = await fetch("/api/analyze/upload", {
        method: "POST",
        headers,
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload analysis failed");

      setResultHook(data.hook);
      setExtractInfo(data.extracted);
      setFile(null);
      await onCreatedHook(data.hook);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handlePermalinkSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAnalyzing(true);
    setErrorMsg(null);
    setResultHook(null);
    setExtractInfo(null);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      const oKey = sessionStorage.getItem("hooklab_openai_key");
      const gKey = sessionStorage.getItem("hooklab_gemini_key");
      if (oKey) headers["x-openai-key"] = oKey;
      if (gKey) headers["x-gemini-key"] = gKey;

      const res = await fetch("/api/hooks/permalink", {
        method: "POST",
        headers,
        body: JSON.stringify({
          workspaceId: workspace.id,
          permalink: permalinkUrl.trim(),
          creatorHandle: linkHandle.trim(),
          caption: linkCaption.trim(),
          manualTranscript: linkTranscript.trim(),
          ocrText: linkOcr.trim(),
          mediaAccessReason: linkReason,
          views: linkViews ? Number(linkViews) : null,
          likes: linkLikes ? Number(linkLikes) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.issues?.[0]?.message || data.error || "Permalink entry failed"
        );
      }

      setResultHook(data.hook);
      setPermalinkUrl("");
      setLinkCaption("");
      setLinkTranscript("");
      setLinkOcr("");
      await onCreatedHook(data.hook);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save permalink");
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-3">
        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0ECE4] pb-4">
            <div>
              <h2 className="text-lg font-semibold text-[#18181B]">
                1–5s Hook Extraction & Metadata Entry
              </h2>
              <p className="text-xs text-[#71717A]">
                Extract first-frame + 5s audio via FFmpeg & Tesseract OCR, or save a permalink when Meta omits{" "}
                <code className="font-mono">media_url</code>.
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-[#FAF8F5] p-1 ring-1 ring-[#E5E1DA]">
              <button
                type="button"
                onClick={() => {
                  setMode("upload");
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === "upload"
                    ? "bg-[#18181B] text-white"
                    : "text-[#52525B] hover:text-[#18181B]"
                }`}
              >
                <FileVideo className="h-3.5 w-3.5" />
                Upload Clip
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("permalink");
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === "permalink"
                    ? "bg-[#18181B] text-white"
                    : "text-[#52525B] hover:text-[#18181B]"
                }`}
              >
                <LinkIcon className="h-3.5 w-3.5" />
                Paste Permalink
              </button>
            </div>
          </div>

          {mode === "upload" ? (
            <form onSubmit={handleUploadSubmit} className="mt-4 space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D4CFC7] bg-[#FAF8F5] p-6 text-center transition hover:border-[#D94E28]">
                <UploadCloud className="h-8 w-8 text-[#D94E28]" />
                <p className="mt-2 text-sm font-semibold text-[#18181B]">
                  {file ? file.name : "Choose an MP4 / MOV / WebM Reel clip"}
                </p>
                <p className="mt-1 text-xs text-[#71717A]">
                  FFmpeg extracts 0–5s audio + 3 keyframes in temporary scratch storage, then deletes raw video immediately.
                </p>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Creator / Draft Handle
                  </label>
                  <input
                    type="text"
                    value={uploadHandle}
                    onChange={(e) => setUploadHandle(e.target.value)}
                    placeholder="@creator_handle"
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm outline-none focus:border-[#D94E28]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Instagram Permalink (optional for drafts)
                  </label>
                  <input
                    type="url"
                    value={uploadPermalink}
                    onChange={(e) => setUploadPermalink(e.target.value)}
                    placeholder="https://www.instagram.com/reel/..."
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm outline-none focus:border-[#D94E28]"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-[#3F3F46]">
                  Spoken Hook Transcript / Hinglish Hint (optional — auto-fills via OpenAI/Gemini when API key configured)
                </label>
                <textarea
                  rows={2}
                  value={uploadTranscript}
                  onChange={(e) => setUploadTranscript(e.target.value)}
                  placeholder="e.g., 7 din subah jeera water try kiya — bloating 8/10 se 2/10 pe aaya..."
                  className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm outline-none focus:border-[#D94E28]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Additional On-Screen Text (merged with Tesseract OCR)
                  </label>
                  <input
                    type="text"
                    value={uploadOcr}
                    onChange={(e) => setUploadOcr(e.target.value)}
                    placeholder="Optional overlay text"
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm outline-none focus:border-[#D94E28]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Caption Context
                  </label>
                  <input
                    type="text"
                    value={uploadCaption}
                    onChange={(e) => setUploadCaption(e.target.value)}
                    placeholder="Reel caption or shoot brief"
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm outline-none focus:border-[#D94E28]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={analyzing}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D94E28] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#B83E1D] disabled:opacity-60"
              >
                <Cpu className="h-4 w-4" />
                {analyzing
                  ? "Extracting 1–5s Window & Running OCR..."
                  : "Extract 1–5s Hook & Save to Library"}
              </button>
            </form>
          ) : (
            <form onSubmit={handlePermalinkSubmit} className="mt-4 space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                Meta omits <code className="font-mono">media_url</code> since July 2026 for Reels using licensed audio or disabled downloads. Save those Reels cleanly here with source attribution and manual hook notes.
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Official Instagram Reel Permalink *
                  </label>
                  <input
                    type="url"
                    required
                    value={permalinkUrl}
                    onChange={(e) => setPermalinkUrl(e.target.value)}
                    placeholder="https://www.instagram.com/reel/..."
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm outline-none focus:border-[#D94E28]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Creator Handle *
                  </label>
                  <input
                    type="text"
                    required
                    value={linkHandle}
                    onChange={(e) => setLinkHandle(e.target.value)}
                    placeholder="@creator_handle"
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm outline-none focus:border-[#D94E28]"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-[#3F3F46]">
                  Manual Opening Hook / Transcript (Hinglish, Hindi, or English) *
                </label>
                <textarea
                  rows={2}
                  required
                  value={linkTranscript}
                  onChange={(e) => setLinkTranscript(e.target.value)}
                  placeholder="e.g., पेट की सूजन 7 दिन में कम? पहले डिनर का टाइम बदलो।"
                  className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm outline-none focus:border-[#D94E28]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    On-Screen Text Overlay
                  </label>
                  <input
                    type="text"
                    value={linkOcr}
                    onChange={(e) => setLinkOcr(e.target.value)}
                    placeholder="Text shown in 0–3s"
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm outline-none focus:border-[#D94E28]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Video Availability Reason
                  </label>
                  <select
                    value={linkReason}
                    onChange={(e) =>
                      setLinkReason(
                        e.target.value as
                          | "omitted_licensed_audio"
                          | "omitted_downloads_off"
                          | "metadata_only"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] bg-white px-3 py-2 text-sm"
                  >
                    <option value="omitted_licensed_audio">
                      Licensed audio (media_url omitted)
                    </option>
                    <option value="omitted_downloads_off">
                      Owner disabled Reel downloads
                    </option>
                    <option value="metadata_only">Metadata-only bookmark</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Observed Views
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={linkViews}
                    onChange={(e) => setLinkViews(e.target.value)}
                    placeholder="e.g., 142000"
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Observed Likes
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={linkLikes}
                    onChange={(e) => setLinkLikes(e.target.value)}
                    placeholder="e.g., 8400"
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="text-xs font-medium text-[#3F3F46]">
                    Caption Summary
                  </label>
                  <input
                    type="text"
                    value={linkCaption}
                    onChange={(e) => setLinkCaption(e.target.value)}
                    placeholder="Optional caption"
                    className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={analyzing}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#27272A] disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {analyzing
                  ? "Classifying & Saving Entry..."
                  : "Classify Hook & Save Permalink"}
              </button>
            </form>
          )}

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {errorMsg}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Extraction Result + Unit Economics + Compliance Attestation */}
      <div className="space-y-4 lg:col-span-2">
        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#0E7C5B]" />
            <h3 className="text-sm font-semibold text-[#18181B]">
              Extraction Output & Unit Economics
            </h3>
          </div>

          {resultHook ? (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-2 rounded-xl bg-[#0E7C5B]/10 px-3 py-2 text-xs font-medium text-[#0E7C5B]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Saved to {workspace.name} · Raw Video Purged:{" "}
                  {String(resultHook.rawVideoPurged)}
                </span>
              </div>

              {extractInfo && (
                <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                  <div className="rounded-lg bg-[#FAF8F5] p-2.5">
                    <p className="text-[10px] text-[#71717A]">Duration</p>
                    <p className="mt-0.5 font-semibold">
                      {extractInfo.durationSec ?? "—"}s
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F5] p-2.5">
                    <p className="text-[10px] text-[#71717A]">Keyframes</p>
                    <p className="mt-0.5 font-semibold">{extractInfo.framesExtracted}</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F5] p-2.5">
                    <p className="text-[10px] text-[#71717A]">Audio Track</p>
                    <p className="mt-0.5 font-semibold">
                      {extractInfo.hasAudioStream ? "5s WAV" : "Silent"}
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[#E5E1DA] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-[#18181B] px-2 py-0.5 font-semibold text-white">
                    {resultHook.hookType}
                  </span>
                  <span className="font-mono font-semibold text-[#D94E28]">
                    Score: {resultHook.hookScore}/100
                  </span>
                </div>
                <p className="mt-2.5 text-sm font-medium text-[#18181B]">
                  &ldquo;{resultHook.hookText}&rdquo;
                </p>
                {resultHook.ocrText && (
                  <p className="mt-1.5 font-mono text-[11px] text-[#52525B]">
                    OCR: {resultHook.ocrText}
                  </p>
                )}
                <p className="mt-2 text-[#52525B]">
                  {resultHook.analysisJson?.whyItWorks}
                </p>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[#FAF8F5] px-3.5 py-2.5 font-mono text-xs">
                <span className="text-[#52525B]">
                  Engine: {resultHook.analysisEngine}
                </span>
                <span className="font-semibold text-[#18181B]">
                  Unit cost: ${resultHook.estimatedCostUsd.toFixed(5)}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3 text-xs text-[#52525B]">
              <p>
                Submit a clip or Reel permalink on the left to see structured JSON hook output, OCR results, language detection (English / Hinglish / Devanagari), and unit cost breakdown.
              </p>
              <div className="rounded-xl bg-[#FAF8F5] p-3.5 font-mono text-[11px] leading-relaxed">
                <p className="font-semibold text-[#18181B]">
                  Unit Cost Benchmarks (Report Section 7)
                </p>
                <p className="mt-1">· 5s gpt-4o-mini-transcribe: ~$0.00025</p>
                <p>· Tesseract OCR (local): $0.00000</p>
                <p>· Structured Hook JSON: &lt;$0.00200</p>
                <p className="mt-1 font-semibold text-[#0E7C5B]">
                  Total per analyzed hook: &lt; $0.01 (₹0.20)
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
