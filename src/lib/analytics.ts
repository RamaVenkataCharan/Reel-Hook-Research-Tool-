import { HOOK_TYPES, type HookTypeSkipRateStat } from "./types";

export function computeMedian(values: number[]): number {
  const valid = values.filter((v) => Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  if (valid.length % 2 === 0) {
    return Math.round((valid[mid - 1] + valid[mid]) / 2);
  }
  return valid[mid];
}

export function computeOutlierScore(params: {
  views?: number | null;
  likes?: number | null;
  medianViews?: number | null;
  medianLikes?: number | null;
}): { outlierScore: number | null; outlierBasis: "views_vs_median" | "likes_vs_median" | "none" } {
  const { views, likes, medianViews, medianLikes } = params;
  if (views != null && views >= 0 && medianViews != null && medianViews > 0) {
    return {
      outlierScore: Number((views / medianViews).toFixed(2)),
      outlierBasis: "views_vs_median",
    };
  }
  if (likes != null && likes >= 0 && medianLikes != null && medianLikes > 0) {
    return {
      outlierScore: Number((likes / medianLikes).toFixed(2)),
      outlierBasis: "likes_vs_median",
    };
  }
  return { outlierScore: null, outlierBasis: "none" };
}

export interface OwnReelMetricInput {
  id: string;
  hookType: string;
  language: string;
  deliveryPacing: string;
  publishedAt: Date | string | null;
  views: number | null;
  reach: number | null;
  saves: number | null;
  shares: number | null;
  avgWatchTimeMs: number | null;
  reelsSkipRate: number | null;
  skipRateNullReason: string | null;
}

export interface ProveDashboardSummary {
  totalOwnReels: number;
  measuredReels: number;
  lowReachExcluded: number;
  accountBaselineSkipRate: number | null;
  accountHoldRate3s: number | null;
  bestHookType: HookTypeSkipRateStat | null;
  worstHookType: HookTypeSkipRateStat | null;
  byHookType: HookTypeSkipRateStat[];
  byLanguage: Array<{
    language: string;
    totalReels: number;
    measuredReels: number;
    avgSkipRate: number | null;
    holdRate3s: number | null;
  }>;
  timeline: Array<{
    id: string;
    date: string;
    hookType: string;
    reelsSkipRate: number | null;
    holdRate3s: number | null;
    views: number | null;
    avgWatchTimeSec: number | null;
  }>;
}

export function computeSkipRateAnalytics(reels: OwnReelMetricInput[]): ProveDashboardSummary {
  const measured = reels.filter(
    (r) => r.reelsSkipRate !== null && r.reelsSkipRate !== undefined && Number.isFinite(r.reelsSkipRate)
  );
  const lowReachExcluded = reels.length - measured.length;

  const accountBaselineSkipRate =
    measured.length > 0
      ? Number(
          (
            measured.reduce((acc, r) => acc + (r.reelsSkipRate ?? 0), 0) /
            measured.length
          ).toFixed(1)
        )
      : null;

  const accountHoldRate3s =
    accountBaselineSkipRate !== null
      ? Number((100 - accountBaselineSkipRate).toFixed(1))
      : null;

  const byHookType: HookTypeSkipRateStat[] = HOOK_TYPES.map((hookType) => {
    const group = reels.filter((r) => r.hookType === hookType);
    const groupMeasured = group.filter(
      (r) => r.reelsSkipRate !== null && r.reelsSkipRate !== undefined
    );
    const avgSkipRate =
      groupMeasured.length > 0
        ? Number(
            (
              groupMeasured.reduce((acc, r) => acc + (r.reelsSkipRate ?? 0), 0) /
              groupMeasured.length
            ).toFixed(1)
          )
        : null;
    const holdRate3s =
      avgSkipRate !== null ? Number((100 - avgSkipRate).toFixed(1)) : null;

    const watchTimes = group
      .map((r) => r.avgWatchTimeMs)
      .filter((v): v is number => v !== null && v !== undefined && v > 0);
    const avgWatchTimeSec =
      watchTimes.length > 0
        ? Number(
            (
              watchTimes.reduce((acc, v) => acc + v, 0) /
              watchTimes.length /
              1000
            ).toFixed(1)
          )
        : null;

    const viewsList = group
      .map((r) => r.views)
      .filter((v): v is number => v !== null && v !== undefined);
    const medianViews = computeMedian(viewsList);

    const saveRates = group
      .filter((r) => r.saves !== null && r.reach !== null && (r.reach ?? 0) > 0)
      .map((r) => ((r.saves ?? 0) / (r.reach ?? 1)) * 100);
    const avgSaveRate =
      saveRates.length > 0
        ? Number(
            (saveRates.reduce((acc, v) => acc + v, 0) / saveRates.length).toFixed(2)
          )
        : null;

    const deltaVsBaselinePts =
      avgSkipRate !== null && accountBaselineSkipRate !== null
        ? Number((accountBaselineSkipRate - avgSkipRate).toFixed(1))
        : null;

    return {
      hookType,
      totalReels: group.length,
      measuredReels: groupMeasured.length,
      lowReachExcluded: group.length - groupMeasured.length,
      avgSkipRate,
      holdRate3s,
      avgWatchTimeSec,
      medianViews,
      avgSaveRate,
      deltaVsBaselinePts,
    };
  })
    .filter((stat) => stat.totalReels > 0)
    .sort((a, b) => {
      if (a.avgSkipRate === null && b.avgSkipRate === null) return b.totalReels - a.totalReels;
      if (a.avgSkipRate === null) return 1;
      if (b.avgSkipRate === null) return -1;
      return a.avgSkipRate - b.avgSkipRate;
    });

  const measuredHookTypes = byHookType.filter((s) => s.avgSkipRate !== null);
  const bestHookType = measuredHookTypes.length > 0 ? measuredHookTypes[0] : null;
  const worstHookType =
    measuredHookTypes.length > 1
      ? measuredHookTypes[measuredHookTypes.length - 1]
      : null;

  const languageSet = Array.from(new Set(reels.map((r) => r.language)));
  const byLanguage = languageSet.map((language) => {
    const group = reels.filter((r) => r.language === language);
    const groupMeasured = group.filter(
      (r) => r.reelsSkipRate !== null && r.reelsSkipRate !== undefined
    );
    const avgSkipRate =
      groupMeasured.length > 0
        ? Number(
            (
              groupMeasured.reduce((acc, r) => acc + (r.reelsSkipRate ?? 0), 0) /
              groupMeasured.length
            ).toFixed(1)
          )
        : null;
    return {
      language,
      totalReels: group.length,
      measuredReels: groupMeasured.length,
      avgSkipRate,
      holdRate3s: avgSkipRate !== null ? Number((100 - avgSkipRate).toFixed(1)) : null,
    };
  });

  const timeline = [...reels]
    .sort((a, b) => {
      const da = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const db = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return da - db;
    })
    .map((r) => ({
      id: r.id,
      date: r.publishedAt
        ? new Date(r.publishedAt).toISOString().slice(0, 10)
        : "Unknown",
      hookType: r.hookType,
      reelsSkipRate: r.reelsSkipRate,
      holdRate3s:
        r.reelsSkipRate !== null ? Number((100 - r.reelsSkipRate).toFixed(1)) : null,
      views: r.views,
      avgWatchTimeSec:
        r.avgWatchTimeMs !== null ? Number((r.avgWatchTimeMs / 1000).toFixed(1)) : null,
    }));

  return {
    totalOwnReels: reels.length,
    measuredReels: measured.length,
    lowReachExcluded,
    accountBaselineSkipRate,
    accountHoldRate3s,
    bestHookType,
    worstHookType,
    byHookType,
    byLanguage,
    timeline,
  };
}
