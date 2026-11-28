import ExcelJS from "exceljs";
import type { HookTypeSkipRateStat } from "./types";

export interface ExportHookRow {
  id: string;
  creatorHandle: string;
  sourceType: string;
  permalink: string | null;
  mediaAccessStatus: string;
  hookType: string;
  language: string;
  script: string;
  hookText: string;
  transcript: string;
  ocrText: string;
  firstFrameDescription: string;
  hookScore: number;
  views: number | null;
  likes: number | null;
  saves: number | null;
  shares: number | null;
  reelsSkipRate: number | null;
  outlierScore: number | null;
  approvalStatus: string;
  reviewerNote: string;
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildHooksCsv(params: {
  agencyBrandName: string;
  workspaceName: string;
  rows: ExportHookRow[];
}): string {
  const { agencyBrandName, workspaceName, rows } = params;
  const headers = [
    "Agency",
    "Client Workspace",
    "Creator Handle",
    "Source Type",
    "Permalink",
    "Media Access Status",
    "Hook Type",
    "Language",
    "Script",
    "Hook Text (0-3s)",
    "Transcript (0-5s)",
    "OCR On-Screen Text",
    "First Frame Description",
    "Hook Score",
    "Views",
    "Likes",
    "Saves (Own Only)",
    "Shares (Own Only)",
    "Reels Skip Rate % (Own Only)",
    "Outlier Score (x Median)",
    "Approval Status",
    "Reviewer Note",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        agencyBrandName,
        workspaceName,
        r.creatorHandle,
        r.sourceType,
        r.permalink ?? "",
        r.mediaAccessStatus,
        r.hookType,
        r.language,
        r.script,
        r.hookText,
        r.transcript,
        r.ocrText,
        r.firstFrameDescription,
        r.hookScore,
        r.views ?? "",
        r.likes ?? "",
        r.saves ?? "",
        r.shares ?? "",
        r.reelsSkipRate ?? "",
        r.outlierScore ?? "",
        r.approvalStatus,
        r.reviewerNote,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  // UTF-8 BOM ensures Excel opens Hindi Devanagari characters cleanly
  return `\uFEFF${lines.join("\r\n")}`;
}

export async function buildAgencyWorkbookBuffer(params: {
  agencyBrandName: string;
  workspaceName: string;
  niche: string;
  baselineSkipRate: number | null;
  skipRateStats: HookTypeSkipRateStat[];
  rows: ExportHookRow[];
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = params.agencyBrandName;
  wb.created = new Date();

  const summarySheet = wb.addWorksheet("Skip-Rate Proof Summary");
  summarySheet.addRow([`${params.agencyBrandName} — Compliant Hook & Skip-Rate Report`]);
  summarySheet.getRow(1).font = { bold: true, size: 14 };
  summarySheet.addRow(["Client Workspace", params.workspaceName]);
  summarySheet.addRow(["Niche", params.niche]);
  summarySheet.addRow([
    "Account Baseline Skip Rate (First 3s)",
    params.baselineSkipRate !== null ? `${params.baselineSkipRate}%` : "N/A",
  ]);
  summarySheet.addRow(["Generated At", new Date().toISOString()]);
  summarySheet.addRow([]);

  const statHeader = summarySheet.addRow([
    "Hook Type",
    "Total Reels",
    "Measured Skip Rate Reels",
    "Avg Skip Rate %",
    "3s Hold Rate %",
    "Delta vs Baseline (pts)",
    "Median Views",
    "Avg Watch Time (s)",
  ]);
  statHeader.font = { bold: true };

  for (const s of params.skipRateStats) {
    summarySheet.addRow([
      s.hookType,
      s.totalReels,
      s.measuredReels,
      s.avgSkipRate ?? "Low-reach null",
      s.holdRate3s ?? "Low-reach null",
      s.deltaVsBaselinePts !== null
        ? `${s.deltaVsBaselinePts > 0 ? "+" : ""}${s.deltaVsBaselinePts}`
        : "-",
      s.medianViews,
      s.avgWatchTimeSec ?? "-",
    ]);
  }
  summarySheet.columns.forEach((col) => {
    col.width = 22;
  });

  const libSheet = wb.addWorksheet("Hook Research Library");
  const libHeader = libSheet.addRow([
    "Creator",
    "Source",
    "Hook Type",
    "Language",
    "Hook Text (0-3s)",
    "OCR Text",
    "First Frame Description",
    "Hook Score",
    "Views",
    "Skip Rate %",
    "Outlier Score",
    "Approval Status",
    "Permalink",
    "Reviewer Note",
  ]);
  libHeader.font = { bold: true };

  for (const r of params.rows) {
    libSheet.addRow([
      r.creatorHandle,
      r.sourceType,
      r.hookType,
      r.language,
      r.hookText,
      r.ocrText,
      r.firstFrameDescription,
      r.hookScore,
      r.views ?? "",
      r.reelsSkipRate ?? "",
      r.outlierScore ?? "",
      r.approvalStatus,
      r.permalink ?? "Local draft upload",
      r.reviewerNote,
    ]);
  }
  libSheet.columns.forEach((col, i) => {
    col.width = i >= 4 && i <= 6 ? 38 : 18;
  });

  const complianceSheet = wb.addWorksheet("Compliance Attestation");
  complianceSheet.addRow(["Zero-Raw-Video-Storage Compliance Attestation"]);
  complianceSheet.getRow(1).font = { bold: true, size: 13 };
  complianceSheet.addRow([
    "Data Source Policy",
    "Official Instagram Graph APIs (Instagram Login + Business Discovery) & direct user uploads only. No scraping or unauthorized third-party data vendors.",
  ]);
  complianceSheet.addRow([
    "Media Storage",
    "Raw video files and keyframes are processed in temporary scratch storage and deleted immediately after derived text extraction.",
  ]);
  complianceSheet.addRow([
    "Copyright & Attribution",
    "Originals are referenced strictly by official Instagram permalink and creator attribution.",
  ]);
  complianceSheet.getColumn(1).width = 26;
  complianceSheet.getColumn(2).width = 90;

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
