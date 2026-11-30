"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import type { ComplianceLogDto, WorkspaceDto } from "./types";

interface Props {
  workspace: WorkspaceDto;
  onRefreshAll: () => Promise<void>;
}

export function AgencyComplianceView({ workspace, onRefreshAll }: Props) {
  const [logs, setLogs] = useState<ComplianceLogDto[]>([]);
  const [agencyBrand, setAgencyBrand] = useState(workspace.agencyBrandName);
  const [retentionDays, setRetentionDays] = useState(workspace.retentionDays);
  const [seatName, setSeatName] = useState("");
  const [seatEmail, setSeatEmail] = useState("");
  const [seatRole, setSeatRole] = useState<
    "agency_admin" | "strategist" | "client_reviewer"
  >("strategist");
  const [openaiKey, setOpenaiKey] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function reloadLogs() {
    const res = await fetch(`/api/compliance?workspaceId=${workspace.id}`);
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs || []);
    }
  }

  useEffect(() => {
    let active = true;
    async function initView() {
      const res = await fetch(`/api/compliance?workspaceId=${workspace.id}`);
      if (!active) return;
      if (res.ok) {
        const data = await res.json();
        if (active) setLogs(data.logs || []);
      }
      setOpenaiKey(sessionStorage.getItem("hooklab_openai_key") || "");
      setGeminiKey(sessionStorage.getItem("hooklab_gemini_key") || "");
    }
    void initView();
    return () => {
      active = false;
    };
  }, [workspace.id]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/workspaces", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: workspace.id,
        agencyBrandName: agencyBrand,
        retentionDays: Number(retentionDays),
      }),
    });
    if (res.ok) {
      setStatusMsg("Updated white-label agency branding and retention window.");
      await onRefreshAll();
      await reloadLogs();
    }
  }

  async function handleAddSeat(e: React.FormEvent) {
    e.preventDefault();
    if (!seatName.trim() || !seatEmail.trim()) return;
    const res = await fetch("/api/workspaces", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: workspace.id,
        addSeat: {
          name: seatName.trim(),
          email: seatEmail.trim(),
          role: seatRole,
        },
      }),
    });
    if (res.ok) {
      setSeatName("");
      setSeatEmail("");
      setStatusMsg("Added workspace team seat.");
      await onRefreshAll();
    }
  }

  async function handleRunRetentionPurge() {
    const res = await fetch("/api/compliance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: workspace.id,
        action: "run_retention_purge",
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setStatusMsg(
        `Retention sweep completed (${data.retentionDays}-day window): ${data.purgedCount} expired records purged.`
      );
      await reloadLogs();
      await onRefreshAll();
    }
  }

  async function handleDisconnectAccount(accountId: string, username: string) {
    const res = await fetch(`/api/meta/accounts/${accountId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok) {
      setStatusMsg(
        `Disconnected @${username} and cascade-purged ${data.purgedHookCount} synced Reels & insights.`
      );
      await reloadLogs();
      await onRefreshAll();
    }
  }

  function handleSaveSessionKeys(e: React.FormEvent) {
    e.preventDefault();
    if (openaiKey.trim()) {
      sessionStorage.setItem("hooklab_openai_key", openaiKey.trim());
    } else {
      sessionStorage.removeItem("hooklab_openai_key");
    }
    if (geminiKey.trim()) {
      sessionStorage.setItem("hooklab_gemini_key", geminiKey.trim());
    } else {
      sessionStorage.removeItem("hooklab_gemini_key");
    }
    setStatusMsg("Saved AI provider keys in browser sessionStorage (never persisted on disk).");
  }

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#0E7C5B]/25 bg-[#0E7C5B]/10 px-4 py-2.5 text-xs font-medium text-[#0E7C5B]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Compliance Guardrails Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0E7C5B]">
            <ShieldCheck className="h-4 w-4" />
            Compliance & Privacy Architecture (GDPR · India DPDP · Meta Terms)
          </div>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#3F3F46]">
            <li>
              <strong>Zero Raw Video Storage:</strong> Uploaded clips are extracted in temporary OS scratch storage and deleted immediately in a <code className="font-mono">finally</code> block. Only derived text + official permalink are kept.
            </li>
            <li>
              <strong>Authorized Sources Only:</strong> Uses Official Instagram Login, Meta Business Discovery (Business/Creator accounts only), Meta oEmbed, and direct user uploads. No scraping or third-party scraper vendors.
            </li>
            <li>
              <strong>Account Disconnect & Erasure:</strong> Disconnecting an Instagram account immediately revokes its session token and deletes all synced captions, handles, and skip-rate insights.
            </li>
          </ul>

          <div className="mt-4 space-y-2 border-t border-[#F0ECE4] pt-4">
            <p className="text-xs font-semibold text-[#18181B]">
              Connected Accounts ({workspace.connectedAccounts.length})
            </p>
            {workspace.connectedAccounts.length === 0 ? (
              <p className="text-xs text-[#71717A]">
                No connected IG accounts in this workspace.
              </p>
            ) : (
              workspace.connectedAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E1DA] bg-[#FAF8F5] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-[#18181B]">
                      @{acc.username}
                    </span>
                    <span className="ml-2 text-[#71717A]">{acc.authMode}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDisconnectAccount(acc.id, acc.username)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Disconnect & Purge Data
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* White-Label & Retention Policy */}
        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#18181B]">
            <Lock className="h-4 w-4 text-[#D94E28]" />
            Agency Branding & Retention Window
          </div>
          <form onSubmit={handleSaveSettings} className="mt-4 space-y-3">
            <div>
              <label className="text-xs font-medium text-[#3F3F46]">
                White-Label Agency Name (used on CSV & Excel headers)
              </label>
              <input
                type="text"
                value={agencyBrand}
                onChange={(e) => setAgencyBrand(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D4CFC7] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[#3F3F46]">
                Personal Data Retention Policy (Days)
              </label>
              <select
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#D4CFC7] bg-white px-3 py-2 text-sm"
              >
                <option value={30}>30 days (Strict)</option>
                <option value={90}>90 days</option>
                <option value={180}>180 days (Standard Agency)</option>
                <option value={365}>365 days</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                className="rounded-xl bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
              >
                Save Policy & Branding
              </button>
              <button
                type="button"
                onClick={handleRunRetentionPurge}
                className="rounded-xl border border-[#D4CFC7] bg-white px-4 py-2 text-xs font-semibold text-[#18181B] hover:bg-[#FAF8F5]"
              >
                Run Retention Sweep Now
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Team Seats + Optional Session AI Keys */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#18181B]">
            <UserPlus className="h-4 w-4 text-[#D94E28]" />
            Workspace Seats ({workspace.seats.length})
          </div>
          <div className="mt-3 space-y-2">
            {workspace.seats.map((seat) => (
              <div
                key={seat.id}
                className="flex items-center justify-between rounded-xl border border-[#F0ECE4] bg-[#FAF8F5] px-3.5 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#18181B]">{seat.name}</p>
                  <p className="font-mono text-[11px] text-[#71717A]">{seat.email}</p>
                </div>
                <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] capitalize text-[#3F3F46] ring-1 ring-[#E5E1DA]">
                  {seat.role.replace("_", " ")}
                </span>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSeat} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={seatName}
              onChange={(e) => setSeatName(e.target.value)}
              placeholder="Member name"
              className="rounded-xl border border-[#D4CFC7] px-3 py-1.5 text-xs"
            />
            <input
              type="email"
              value={seatEmail}
              onChange={(e) => setSeatEmail(e.target.value)}
              placeholder="email@agency.com"
              className="rounded-xl border border-[#D4CFC7] px-3 py-1.5 text-xs"
            />
            <div className="flex gap-2">
              <select
                value={seatRole}
                onChange={(e) =>
                  setSeatRole(
                    e.target.value as "agency_admin" | "strategist" | "client_reviewer"
                  )
                }
                className="flex-1 rounded-xl border border-[#D4CFC7] bg-white px-2 py-1.5 text-xs"
              >
                <option value="strategist">Strategist</option>
                <option value="client_reviewer">Client Reviewer</option>
                <option value="agency_admin">Admin</option>
              </select>
              <button
                type="submit"
                className="rounded-xl bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Add
              </button>
            </div>
          </form>
        </div>

        <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#18181B]">
            <KeyRound className="h-4 w-4 text-[#D94E28]" />
            Optional AI ASR / Vision Keys (Session Only)
          </div>
          <p className="mt-1 text-xs text-[#52525B]">
            Leave blank to run the built-in FFmpeg + Tesseract OCR + Hinglish/English classifier locally ($0). Provide an OpenAI or Gemini key for cloud <code className="font-mono">gpt-4o-mini-transcribe</code> or multimodal Hindi/Hinglish ASR.
          </p>
          <form onSubmit={handleSaveSessionKeys} className="mt-3 space-y-2.5">
            <input
              type="password"
              value={openaiKey}
              onChange={(e) => setOpenaiKey(e.target.value)}
              placeholder="OPENAI_API_KEY (optional, session only)"
              className="w-full rounded-xl border border-[#D4CFC7] px-3 py-2 font-mono text-xs"
            />
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="GEMINI_API_KEY (optional, session only)"
              className="w-full rounded-xl border border-[#D4CFC7] px-3 py-2 font-mono text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#D94E28] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B83E1D]"
            >
              Save Session Keys
            </button>
          </form>
        </div>
      </div>

      {/* Audit Log */}
      <div className="rounded-2xl border border-[#E5E1DA] bg-white p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#18181B]">
          <ShieldAlert className="h-4 w-4 text-[#0E7C5B]" />
          Compliance & Media Purge Audit Log
        </div>
        <div className="mt-3 space-y-2">
          {logs.map((log) => (
            <div
              key={log.id}
              className="flex flex-col justify-between gap-1 rounded-xl border border-[#F0ECE4] bg-[#FAF8F5] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
            >
              <div>
                <span className="rounded bg-[#18181B] px-1.5 py-0.5 font-mono text-[10px] text-white">
                  {log.eventType}
                </span>
                <span className="ml-2 text-[#18181B]">{log.detail}</span>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-[#71717A]">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
