import { computeMedian, computeOutlierScore } from "./analytics";
import type { MediaAccessStatus } from "./types";

export interface MetaEnvStatus {
  hasAppCredentials: boolean;
  graphVersion: string;
  redirectUri: string;
  mode: "live_oauth" | "sandbox_demo";
}

export function getMetaEnvStatus(): MetaEnvStatus {
  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  const graphVersion = process.env.META_GRAPH_VERSION?.trim() || "v22.0";
  const redirectUri =
    process.env.META_REDIRECT_URI?.trim() || "http://localhost:3000/api/meta/callback";

  return {
    hasAppCredentials: Boolean(appId && appSecret),
    graphVersion,
    redirectUri,
    mode: appId && appSecret ? "live_oauth" : "sandbox_demo",
  };
}

export function buildInstagramLoginOAuthUrl(state: string): string | null {
  const appId = process.env.META_APP_ID?.trim();
  const redirectUri =
    process.env.META_REDIRECT_URI?.trim() || "http://localhost:3000/api/meta/callback";
  if (!appId) return null;

  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set(
    "scope",
    "instagram_business_basic,instagram_business_manage_insights"
  );
  url.searchParams.set("state", state);
  return url.toString();
}

export interface SyncedOwnReelPayload {
  igMediaId: string;
  permalink: string;
  publishedAt: Date;
  caption: string;
  mediaAccessStatus: MediaAccessStatus;
  mediaUrl: string | null;
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  avgWatchTimeMs: number | null;
  reelsSkipRate: number | null;
  skipRateNullReason: string | null;
}

export async function fetchOwnReelsWithInsights(params: {
  igUserId: string;
  accessToken?: string | null;
  username: string;
  workspaceNiche: string;
  primaryLanguage: string;
}): Promise<{ mode: "live" | "sandbox"; reels: SyncedOwnReelPayload[] }> {
  const { igUserId, accessToken, username, primaryLanguage } = params;
  const graphVersion = process.env.META_GRAPH_VERSION?.trim() || "v22.0";

  if (accessToken && !accessToken.startsWith("sandbox_")) {
    const mediaRes = await fetch(
      `https://graph.instagram.com/${graphVersion}/${encodeURIComponent(
        igUserId
      )}/media?fields=id,caption,media_type,media_product_type,permalink,timestamp,media_url&limit=15&access_token=${encodeURIComponent(
        accessToken
      )}`
    );
    if (!mediaRes.ok) {
      throw new Error(`Instagram Graph API media fetch failed (${mediaRes.status})`);
    }
    const mediaJson = (await mediaRes.json()) as {
      data?: Array<{
        id: string;
        caption?: string;
        media_product_type?: string;
        permalink?: string;
        timestamp?: string;
        media_url?: string;
      }>;
    };

    const reelsOnly = (mediaJson.data || []).filter(
      (m) => m.media_product_type === "REELS" || !m.media_product_type
    );

    const results: SyncedOwnReelPayload[] = [];
    for (const item of reelsOnly) {
      let views: number | null = null;
      let reach: number | null = null;
      let likes: number | null = null;
      let comments: number | null = null;
      let saves: number | null = null;
      let shares: number | null = null;
      let avgWatchTimeMs: number | null = null;
      let reelsSkipRate: number | null = null;

      try {
        const insRes = await fetch(
          `https://graph.instagram.com/${graphVersion}/${encodeURIComponent(
            item.id
          )}/insights?metric=views,reach,likes,comments,saves,shares,ig_reels_avg_watch_time,reels_skip_rate&access_token=${encodeURIComponent(
            accessToken
          )}`
        );
        if (insRes.ok) {
          const insJson = (await insRes.json()) as {
            data?: Array<{ name: string; values?: Array<{ value: number | null }> }>;
          };
          for (const metric of insJson.data || []) {
            const val = metric.values?.[0]?.value ?? null;
            if (metric.name === "views") views = val;
            if (metric.name === "reach") reach = val;
            if (metric.name === "likes") likes = val;
            if (metric.name === "comments") comments = val;
            if (metric.name === "saves") saves = val;
            if (metric.name === "shares") shares = val;
            if (metric.name === "ig_reels_avg_watch_time") avgWatchTimeMs = val;
            if (metric.name === "reels_skip_rate") reelsSkipRate = val;
          }
        }
      } catch {
        // Insights can legitimately be omitted for low-reach Reels
      }

      results.push({
        igMediaId: item.id,
        permalink: item.permalink || `https://www.instagram.com/${username}/`,
        publishedAt: item.timestamp ? new Date(item.timestamp) : new Date(),
        caption: item.caption || "",
        mediaAccessStatus: item.media_url
          ? "media_url_processed"
          : "omitted_licensed_audio",
        mediaUrl: item.media_url ?? null,
        views,
        reach,
        likes,
        comments,
        saves,
        shares,
        avgWatchTimeMs,
        reelsSkipRate,
        skipRateNullReason: reelsSkipRate === null ? "low_reach_threshold" : null,
      });
    }

    return { mode: "live", reels: results };
  }

  // Sandbox / Demo Official API response mirroring Dec 2025 reels_skip_rate & July 2026 media_url rules
  const stamp = Date.now().toString().slice(-5);
  const isHinglish = primaryLanguage === "hinglish" || primaryLanguage === "hi";
  return {
    mode: "sandbox",
    reels: [
      {
        igMediaId: `18099${stamp}01`,
        permalink: `https://www.instagram.com/reel/SYNC_${stamp}_A/`,
        publishedAt: new Date(Date.now() - 2 * 86_400_000),
        caption: isHinglish
          ? `Humne 21 din ka audit share kiya — proof screen pe hai. #${username.replace(/\./g, "")}`
          : `21-day audited breakdown — real proof inside the first 3 seconds.`,
        mediaAccessStatus: "media_url_processed",
        mediaUrl: null,
        views: 88400,
        reach: 74200,
        likes: 4320,
        comments: 196,
        saves: 3180,
        shares: 990,
        avgWatchTimeMs: 19600,
        reelsSkipRate: 23.4,
        skipRateNullReason: null,
      },
      {
        igMediaId: `18099${stamp}02`,
        permalink: `https://www.instagram.com/reel/SYNC_${stamp}_B/`,
        publishedAt: new Date(Date.now() - 86_400_000),
        caption: isHinglish
          ? `Agar aap bhi yeh daily galti kar rahe ho toh watch time drop hoga.`
          : `Stop making this daily workflow mistake if your retention is stalling.`,
        mediaAccessStatus: "omitted_licensed_audio",
        mediaUrl: null,
        views: 54100,
        reach: 46300,
        likes: 2190,
        comments: 102,
        saves: 1540,
        shares: 480,
        avgWatchTimeMs: 15800,
        reelsSkipRate: 30.2,
        skipRateNullReason: null,
      },
    ],
  };
}

export interface WatchlistSyncResult {
  status: "active" | "personal_blocked";
  username: string;
  igUserId: string | null;
  accountType: "BUSINESS" | "CREATOR" | "PERSONAL";
  followersCount: number;
  medianViews: number;
  medianLikes: number;
  syncNote: string;
  reels: Array<{
    igMediaId: string;
    permalink: string;
    publishedAt: Date;
    caption: string;
    mediaAccessStatus: MediaAccessStatus;
    views: number | null;
    likes: number | null;
    comments: number | null;
    outlierScore: number | null;
    outlierBasis: "views_vs_median" | "likes_vs_median" | "none";
  }>;
}

export async function syncCompetitorBusinessDiscovery(params: {
  targetUsername: string;
  ownIgUserId?: string | null;
  accessToken?: string | null;
  nicheTag: string;
}): Promise<WatchlistSyncResult> {
  const cleanUser = params.targetUsername.replace(/^@+/, "").trim().toLowerCase();
  const graphVersion = process.env.META_GRAPH_VERSION?.trim() || "v22.0";

  // Explicit guardrail: personal accounts cannot be accessed via official Meta API
  if (
    cleanUser.includes("personal") ||
    cleanUser.includes("private") ||
    cleanUser.endsWith(".priv")
  ) {
    return {
      status: "personal_blocked",
      username: cleanUser,
      igUserId: null,
      accountType: "PERSONAL",
      followersCount: 0,
      medianViews: 0,
      medianLikes: 0,
      syncNote:
        "Blocked by Meta API rule: Business Discovery only returns Business and Creator accounts (Basic Display API shut down Dec 4, 2024).",
      reels: [],
    };
  }

  if (
    params.ownIgUserId &&
    params.accessToken &&
    !params.accessToken.startsWith("sandbox_")
  ) {
    const fields = `business_discovery.username(${cleanUser}){id,username,followers_count,media_count,media.limit(12){id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,view_count,media_url}}`;
    const res = await fetch(
      `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(
        params.ownIgUserId
      )}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(
        params.accessToken
      )}`
    );
    if (!res.ok) {
      const text = await res.text();
      if (text.includes("Invalid user id") || text.includes("Business Discovery")) {
        return {
          status: "personal_blocked",
          username: cleanUser,
          igUserId: null,
          accountType: "PERSONAL",
          followersCount: 0,
          medianViews: 0,
          medianLikes: 0,
          syncNote:
            "Account not found in Business Discovery — likely a Personal account or unavailable username.",
          reels: [],
        };
      }
      throw new Error(`Meta Business Discovery error (${res.status})`);
    }

    const data = (await res.json()) as {
      business_discovery?: {
        id: string;
        username: string;
        followers_count?: number;
        media?: {
          data?: Array<{
            id: string;
            caption?: string;
            media_product_type?: string;
            permalink?: string;
            timestamp?: string;
            like_count?: number;
            comments_count?: number;
            view_count?: number;
            media_url?: string;
          }>;
        };
      };
    };

    const bd = data.business_discovery;
    const rawMedia = (bd?.media?.data || []).filter(
      (m) => m.media_product_type === "REELS" || !m.media_product_type
    );
    const medianViews = computeMedian(
      rawMedia.map((m) => m.view_count).filter((v): v is number => v != null)
    );
    const medianLikes = computeMedian(
      rawMedia.map((m) => m.like_count).filter((v): v is number => v != null)
    );

    const reels = rawMedia.map((m) => {
      const outlier = computeOutlierScore({
        views: m.view_count ?? null,
        likes: m.like_count ?? null,
        medianViews,
        medianLikes,
      });
      return {
        igMediaId: m.id,
        permalink: m.permalink || `https://www.instagram.com/${cleanUser}/`,
        publishedAt: m.timestamp ? new Date(m.timestamp) : new Date(),
        caption: m.caption || "",
        mediaAccessStatus: (m.media_url
          ? "media_url_processed"
          : "omitted_licensed_audio") as MediaAccessStatus,
        views: m.view_count ?? null,
        likes: m.like_count ?? null,
        comments: m.comments_count ?? null,
        outlierScore: outlier.outlierScore,
        outlierBasis: outlier.outlierBasis,
      };
    });

    return {
      status: "active",
      username: bd?.username || cleanUser,
      igUserId: bd?.id || null,
      accountType: "BUSINESS",
      followersCount: bd?.followers_count || 0,
      medianViews,
      medianLikes,
      syncNote: `Synced ${reels.length} Reels via Official Business Discovery. Saves/shares are excluded by Meta API for non-owned accounts.`,
      reels,
    };
  }

  // Realistic Sandbox Business Discovery output reflecting July 2026 media_url omission
  const seedHash = cleanUser
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const baseMedianViews = 28000 + (seedHash % 45) * 1000;
  const baseMedianLikes = Math.round(baseMedianViews * 0.048);
  const stamp = Date.now().toString().slice(-4);

  const sampleItems = [
    {
      suffix: "out1",
      views: Math.round(baseMedianViews * 4.4),
      likes: Math.round(baseMedianLikes * 4.1),
      comments: 318,
      mediaAccessStatus: "media_url_processed" as MediaAccessStatus,
      caption: `Why 90% of ${params.nicheTag} creators miss this 3-second framing shift. Full breakdown for @${cleanUser}.`,
      days: 3,
    },
    {
      suffix: "lic2",
      views: Math.round(baseMedianViews * 2.3),
      likes: Math.round(baseMedianLikes * 2.1),
      comments: 142,
      mediaAccessStatus: "omitted_licensed_audio" as MediaAccessStatus,
      caption: `Stop copying global templates — test this ${params.nicheTag} angle before Monday.`,
      days: 7,
    },
    {
      suffix: "dl3",
      views: Math.round(baseMedianViews * 0.95),
      likes: Math.round(baseMedianLikes * 0.9),
      comments: 54,
      mediaAccessStatus: "omitted_downloads_off" as MediaAccessStatus,
      caption: `3 quick mistakes ruining ${params.nicheTag} retention in the first 2 seconds.`,
      days: 11,
    },
  ];

  const reels = sampleItems.map((item, idx) => {
    const outlier = computeOutlierScore({
      views: item.views,
      likes: item.likes,
      medianViews: baseMedianViews,
      medianLikes: baseMedianLikes,
    });
    return {
      igMediaId: `181${seedHash}${stamp}${idx}`,
      permalink: `https://www.instagram.com/reel/BD_${cleanUser.replace(/\./g, "_")}_${item.suffix}/`,
      publishedAt: new Date(Date.now() - item.days * 86_400_000),
      caption: item.caption,
      mediaAccessStatus: item.mediaAccessStatus,
      views: item.views,
      likes: item.likes,
      comments: item.comments,
      outlierScore: outlier.outlierScore,
      outlierBasis: outlier.outlierBasis,
    };
  });

  return {
    status: "active",
    username: cleanUser,
    igUserId: `178414${seedHash}991`,
    accountType: seedHash % 2 === 0 ? "CREATOR" : "BUSINESS",
    followersCount: 95000 + (seedHash % 180) * 1000,
    medianViews: baseMedianViews,
    medianLikes: baseMedianLikes,
    syncNote:
      "Official Business Discovery (Sandbox): 1 original-audio Reel processed + 2 metadata-only Reels (media_url omitted per July 2026 licensed audio / downloads-off rules). Saves & shares unavailable for non-owned accounts.",
    reels,
  };
}
