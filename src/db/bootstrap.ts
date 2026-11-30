import { count } from "drizzle-orm";
import { executeRawSql, getDb } from "./index";
import { workspaces } from "./schema";
import { seedInitialData } from "./seed";

const DDL_SQL = `
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  niche TEXT NOT NULL,
  primary_language TEXT NOT NULL DEFAULT 'hinglish',
  region TEXT NOT NULL DEFAULT 'IN',
  agency_brand_name TEXT NOT NULL DEFAULT 'HookLab Studio',
  client_contact_name TEXT,
  retention_days INTEGER NOT NULL DEFAULT 180,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspace_seats (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'strategist',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS connected_accounts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  ig_user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  account_type TEXT NOT NULL DEFAULT 'CREATOR',
  auth_mode TEXT NOT NULL DEFAULT 'sandbox_demo',
  scopes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  followers_count INTEGER NOT NULL DEFAULT 0,
  baseline_views_median INTEGER NOT NULL DEFAULT 0,
  baseline_skip_rate REAL,
  access_token_encrypted TEXT,
  token_expires_at TIMESTAMPTZ,
  last_synced_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'connected',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS competitor_watchlists (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  ig_user_id TEXT,
  account_type TEXT NOT NULL DEFAULT 'CREATOR',
  niche_tag TEXT NOT NULL DEFAULT 'Competitor',
  followers_count INTEGER NOT NULL DEFAULT 0,
  median_views INTEGER NOT NULL DEFAULT 0,
  median_likes INTEGER NOT NULL DEFAULT 0,
  media_count_tracked INTEGER NOT NULL DEFAULT 0,
  last_synced_at TIMESTAMPTZ,
  sync_status TEXT NOT NULL DEFAULT 'active',
  sync_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hook_entries (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL,
  connected_account_id TEXT REFERENCES connected_accounts(id) ON DELETE SET NULL,
  watchlist_id TEXT REFERENCES competitor_watchlists(id) ON DELETE SET NULL,
  ig_media_id TEXT,
  creator_handle TEXT NOT NULL,
  creator_account_type TEXT NOT NULL DEFAULT 'CREATOR',
  permalink TEXT,
  published_at TIMESTAMPTZ,
  duration_sec REAL,
  media_access_status TEXT NOT NULL,
  oembed_supported BOOLEAN NOT NULL DEFAULT FALSE,
  caption TEXT NOT NULL DEFAULT '',
  hook_text TEXT NOT NULL,
  transcript TEXT NOT NULL DEFAULT '',
  ocr_text TEXT NOT NULL DEFAULT '',
  first_frame_description TEXT NOT NULL DEFAULT '',
  hook_type TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  script TEXT NOT NULL DEFAULT 'latin',
  delivery_pacing TEXT NOT NULL DEFAULT 'talking-head',
  visual_trigger TEXT NOT NULL DEFAULT '',
  hook_score INTEGER NOT NULL DEFAULT 70,
  analysis_engine TEXT NOT NULL DEFAULT 'local_ffmpeg_tesseract',
  analysis_json JSONB NOT NULL,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  views INTEGER,
  reach INTEGER,
  likes INTEGER,
  comments INTEGER,
  saves INTEGER,
  shares INTEGER,
  avg_watch_time_ms INTEGER,
  reels_skip_rate REAL,
  skip_rate_null_reason TEXT,
  outlier_score REAL,
  outlier_basis TEXT NOT NULL DEFAULT 'none',
  approval_status TEXT NOT NULL DEFAULT 'draft',
  reviewer_note TEXT NOT NULL DEFAULT '',
  approved_by TEXT,
  raw_video_purged BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS compliance_logs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  detail TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hashtag_budget_usage (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  connected_account_id TEXT NOT NULL REFERENCES connected_accounts(id) ON DELETE CASCADE,
  hashtag TEXT NOT NULL,
  queried_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

type GlobalBootstrap = {
  __hooklabInitPromise?: Promise<void>;
};

const g = globalThis as unknown as GlobalBootstrap;

export async function ensureDatabaseReady(options?: {
  skipSeed?: boolean;
}): Promise<void> {
  if (!g.__hooklabInitPromise) {
    g.__hooklabInitPromise = (async () => {
      await executeRawSql(DDL_SQL);
      const shouldSkipSeed =
        options?.skipSeed || process.env.HOOKLAB_SKIP_AUTO_SEED === "1";
      if (!shouldSkipSeed) {
        const db = getDb();
        const [{ total }] = await db.select({ total: count() }).from(workspaces);
        if (Number(total) === 0) {
          await seedInitialData();
        }
      }
    })().catch((err) => {
      g.__hooklabInitPromise = undefined;
      throw err;
    });
  }
  return g.__hooklabInitPromise;
}
