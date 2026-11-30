-- Phase 1 Initial PostgreSQL Schema for Reel Hook Research Tool
-- Rule: NEVER store raw video files; only derived text, labels, permalinks, and metrics.
-- Do not run against an existing database without explicit approval.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    primary_language TEXT NOT NULL DEFAULT 'hinglish',
    region TEXT NOT NULL DEFAULT 'IN',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    source_type TEXT NOT NULL CHECK (
        source_type IN ('upload', 'permalink', 'own_account', 'discovery')
    ),
    permalink TEXT,
    author_handle TEXT,
    caption TEXT NOT NULL DEFAULT '',
    posted_at TIMESTAMPTZ,
    metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reels_workspace_id ON reels(workspace_id);
CREATE INDEX IF NOT EXISTS idx_reels_source_type ON reels(source_type);
CREATE INDEX IF NOT EXISTS idx_reels_posted_at ON reels(posted_at DESC);

CREATE TABLE IF NOT EXISTS hooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reel_id UUID NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
    transcript TEXT NOT NULL DEFAULT '',
    on_screen_text TEXT NOT NULL DEFAULT '',
    first_frame_description TEXT NOT NULL DEFAULT '',
    hook_type TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'en',
    confidence DOUBLE PRECISION CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
    prompt_version TEXT NOT NULL DEFAULT 'v1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hooks_reel_id ON hooks(reel_id);
CREATE INDEX IF NOT EXISTS idx_hooks_hook_type ON hooks(hook_type);
CREATE INDEX IF NOT EXISTS idx_hooks_language ON hooks(language);

CREATE TABLE IF NOT EXISTS own_account_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reel_id UUID NOT NULL UNIQUE REFERENCES reels(id) ON DELETE CASCADE,
    views INTEGER,
    reach INTEGER,
    avg_watch_time DOUBLE PRECISION,
    skip_rate DOUBLE PRECISION,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_own_account_metrics_reel_id ON own_account_metrics(reel_id);
