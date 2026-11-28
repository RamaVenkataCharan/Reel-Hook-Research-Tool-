export const HOOK_TYPES = [
  "Contrarian Claim",
  "Curiosity Gap",
  "Pain Point Callout",
  "Result / Proof First",
  "Numbered List / Framework",
  "Story / Micro-Drama",
  "Pattern Interrupt",
  "Direct Question",
  "Mistake / Warning",
] as const;

export type HookType = (typeof HOOK_TYPES)[number];

export const LANGUAGES = ["en", "hinglish", "hi", "multi"] as const;
export type HookLanguage = (typeof LANGUAGES)[number];

export const SCRIPTS = ["latin", "devanagari", "mixed"] as const;
export type HookScript = (typeof SCRIPTS)[number];

export const DELIVERY_PACINGS = [
  "fast-cut",
  "talking-head",
  "b-roll-vo",
  "text-only",
  "skit",
] as const;
export type DeliveryPacing = (typeof DELIVERY_PACINGS)[number];

export const SOURCE_TYPES = [
  "upload",
  "permalink",
  "own_account",
  "watchlist",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const MEDIA_ACCESS_STATUSES = [
  "user_uploaded",
  "media_url_processed",
  "omitted_licensed_audio",
  "omitted_downloads_off",
  "metadata_only",
] as const;
export type MediaAccessStatus = (typeof MEDIA_ACCESS_STATUSES)[number];

export const APPROVAL_STATUSES = [
  "draft",
  "approved",
  "in_production",
  "archived",
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const ANALYSIS_ENGINES = [
  "openai_gpt4o",
  "gemini_flash",
  "local_ffmpeg_tesseract",
  "manual_entry",
] as const;
export type AnalysisEngine = (typeof ANALYSIS_ENGINES)[number];

export interface HookSubScores {
  clarity: number;
  curiosity: number;
  specificity: number;
  visualAlignment: number;
}

export interface HookAdaptationTemplate {
  language: "en" | "hinglish" | "hi";
  hookLine: string;
  onScreenText: string;
  firstFrameCue: string;
}

export interface HookAnalysisMetadata {
  subScores: HookSubScores;
  whyItWorks: string;
  extractedKeywords: string[];
  adaptationTemplates: HookAdaptationTemplate[];
  frameMetrics?: {
    width?: number;
    height?: number;
    durationSec?: number;
    hasAudioStream?: boolean;
    framesExtracted?: number;
    ocrConfidence?: number;
  };
  costBreakdownUsd: {
    asr: number;
    ocr: number;
    llm: number;
    total: number;
  };
}

export interface HookTypeSkipRateStat {
  hookType: HookType;
  totalReels: number;
  measuredReels: number;
  lowReachExcluded: number;
  avgSkipRate: number | null;
  holdRate3s: number | null;
  avgWatchTimeSec: number | null;
  medianViews: number;
  avgSaveRate: number | null;
  deltaVsBaselinePts: number | null;
}
