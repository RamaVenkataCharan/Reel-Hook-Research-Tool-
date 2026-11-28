import {
  pgTable,
  text,
  integer,
  real,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import type { HookAnalysisMetadata } from "@/lib/types";

export const workspaces = pgTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  niche: text("niche").notNull(),
  primaryLanguage: text("primary_language").notNull().default("hinglish"),
  region: text("region").notNull().default("IN"),
  agencyBrandName: text("agency_brand_name").notNull().default("HookLab Studio"),
  clientContactName: text("client_contact_name"),
  retentionDays: integer("retention_days").notNull().default(180),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workspaceSeats = pgTable("workspace_seats", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role").notNull().default("strategist"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const connectedAccounts = pgTable("connected_accounts", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  igUserId: text("ig_user_id").notNull(),
  username: text("username").notNull(),
  accountType: text("account_type").notNull().default("CREATOR"),
  authMode: text("auth_mode").notNull().default("sandbox_demo"),
  scopesJson: jsonb("scopes_json").$type<string[]>().notNull().default([]),
  followersCount: integer("followers_count").notNull().default(0),
  baselineViewsMedian: integer("baseline_views_median").notNull().default(0),
  baselineSkipRate: real("baseline_skip_rate"),
  accessTokenEncrypted: text("access_token_encrypted"),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  status: text("status").notNull().default("connected"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const competitorWatchlists = pgTable("competitor_watchlists", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  username: text("username").notNull(),
  igUserId: text("ig_user_id"),
  accountType: text("account_type").notNull().default("CREATOR"),
  nicheTag: text("niche_tag").notNull().default("Competitor"),
  followersCount: integer("followers_count").notNull().default(0),
  medianViews: integer("median_views").notNull().default(0),
  medianLikes: integer("median_likes").notNull().default(0),
  mediaCountTracked: integer("media_count_tracked").notNull().default(0),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  syncStatus: text("sync_status").notNull().default("active"),
  syncNote: text("sync_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const hookEntries = pgTable("hook_entries", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  sourceType: text("source_type").notNull(),
  connectedAccountId: text("connected_account_id").references(
    () => connectedAccounts.id,
    { onDelete: "set null" }
  ),
  watchlistId: text("watchlist_id").references(() => competitorWatchlists.id, {
    onDelete: "set null",
  }),
  igMediaId: text("ig_media_id"),
  creatorHandle: text("creator_handle").notNull(),
  creatorAccountType: text("creator_account_type").notNull().default("CREATOR"),
  permalink: text("permalink"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  durationSec: real("duration_sec"),
  mediaAccessStatus: text("media_access_status").notNull(),
  oembedSupported: boolean("oembed_supported").notNull().default(false),
  caption: text("caption").notNull().default(""),
  hookText: text("hook_text").notNull(),
  transcript: text("transcript").notNull().default(""),
  ocrText: text("ocr_text").notNull().default(""),
  firstFrameDescription: text("first_frame_description").notNull().default(""),
  hookType: text("hook_type").notNull(),
  language: text("language").notNull().default("en"),
  script: text("script").notNull().default("latin"),
  deliveryPacing: text("delivery_pacing").notNull().default("talking-head"),
  visualTrigger: text("visual_trigger").notNull().default(""),
  hookScore: integer("hook_score").notNull().default(70),
  analysisEngine: text("analysis_engine")
    .notNull()
    .default("local_ffmpeg_tesseract"),
  analysisJson: jsonb("analysis_json").$type<HookAnalysisMetadata>().notNull(),
  estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  views: integer("views"),
  reach: integer("reach"),
  likes: integer("likes"),
  comments: integer("comments"),
  saves: integer("saves"),
  shares: integer("shares"),
  avgWatchTimeMs: integer("avg_watch_time_ms"),
  reelsSkipRate: real("reels_skip_rate"),
  skipRateNullReason: text("skip_rate_null_reason"),
  outlierScore: real("outlier_score"),
  outlierBasis: text("outlier_basis").notNull().default("none"),
  approvalStatus: text("approval_status").notNull().default("draft"),
  reviewerNote: text("reviewer_note").notNull().default(""),
  approvedBy: text("approved_by"),
  rawVideoPurged: boolean("raw_video_purged").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const complianceLogs = pgTable("compliance_logs", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  detail: text("detail").notNull(),
  metadataJson: jsonb("metadata_json")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const hashtagBudgetUsage = pgTable("hashtag_budget_usage", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  connectedAccountId: text("connected_account_id")
    .notNull()
    .references(() => connectedAccounts.id, { onDelete: "cascade" }),
  hashtag: text("hashtag").notNull(),
  queriedAt: timestamp("queried_at", { withTimezone: true }).notNull().defaultNow(),
});
