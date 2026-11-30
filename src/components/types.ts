import type {
  AnalysisEngine,
  ApprovalStatus,
  DeliveryPacing,
  HookAnalysisMetadata,
  HookLanguage,
  HookScript,
  HookType,
  MediaAccessStatus,
  SourceType,
} from "@/lib/types";
import type { ProveDashboardSummary } from "@/lib/analytics";

export interface WorkspaceSeatDto {
  id: string;
  workspaceId: string;
  name: string;
  email: string;
  role: "agency_admin" | "strategist" | "client_reviewer";
  active: boolean;
}

export interface ConnectedAccountDto {
  id: string;
  igUserId: string;
  username: string;
  accountType: string;
  authMode: string;
  scopesJson: string[];
  followersCount: number;
  baselineViewsMedian: number;
  baselineSkipRate: number | null;
  lastSyncedAt: string | null;
  status: string;
}

export interface WorkspaceDto {
  id: string;
  name: string;
  slug: string;
  niche: string;
  primaryLanguage: string;
  region: string;
  agencyBrandName: string;
  clientContactName: string | null;
  retentionDays: number;
  seats: WorkspaceSeatDto[];
  connectedAccounts: ConnectedAccountDto[];
  watchlistCount: number;
  hookCount: number;
  approvedCount: number;
  ownMeasuredCount: number;
}

export interface HookEntryDto {
  id: string;
  workspaceId: string;
  sourceType: SourceType;
  connectedAccountId: string | null;
  watchlistId: string | null;
  igMediaId: string | null;
  creatorHandle: string;
  creatorAccountType: string;
  permalink: string | null;
  publishedAt: string | null;
  durationSec: number | null;
  mediaAccessStatus: MediaAccessStatus;
  oembedSupported: boolean;
  caption: string;
  hookText: string;
  transcript: string;
  ocrText: string;
  firstFrameDescription: string;
  hookType: HookType;
  language: HookLanguage;
  script: HookScript;
  deliveryPacing: DeliveryPacing;
  visualTrigger: string;
  hookScore: number;
  analysisEngine: AnalysisEngine;
  analysisJson: HookAnalysisMetadata;
  estimatedCostUsd: number;
  tags: string[];
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  avgWatchTimeMs: number | null;
  reelsSkipRate: number | null;
  skipRateNullReason: string | null;
  outlierScore: number | null;
  outlierBasis: string;
  approvalStatus: ApprovalStatus;
  reviewerNote: string;
  approvedBy: string | null;
  rawVideoPurged: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WatchlistDto {
  id: string;
  workspaceId: string;
  username: string;
  igUserId: string | null;
  accountType: string;
  nicheTag: string;
  followersCount: number;
  medianViews: number;
  medianLikes: number;
  mediaCountTracked: number;
  lastSyncedAt: string | null;
  syncStatus: string;
  syncNote: string | null;
}

export interface ComplianceLogDto {
  id: string;
  workspaceId: string;
  eventType: string;
  detail: string;
  metadataJson: Record<string, unknown>;
  createdAt: string;
}

export type { ProveDashboardSummary };
