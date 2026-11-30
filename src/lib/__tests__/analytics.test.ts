import { describe, expect, it } from "vitest";
import {
  computeMedian,
  computeOutlierScore,
  computeSkipRateAnalytics,
} from "@/lib/analytics";

describe("analytics & skip-rate moat math", () => {
  it("computes median for odd, even, and empty lists", () => {
    expect(computeMedian([])).toBe(0);
    expect(computeMedian([1000, 5000, 3000])).toBe(3000);
    expect(computeMedian([1000, 2000, 4000, 5000])).toBe(3000);
  });

  it("computes outlier score from views and falls back to likes when views hidden", () => {
    expect(
      computeOutlierScore({
        views: 100000,
        likes: 4000,
        medianViews: 25000,
        medianLikes: 1000,
      })
    ).toEqual({ outlierScore: 4, outlierBasis: "views_vs_median" });

    expect(
      computeOutlierScore({
        views: null,
        likes: 3500,
        medianViews: 25000,
        medianLikes: 1000,
      })
    ).toEqual({ outlierScore: 3.5, outlierBasis: "likes_vs_median" });

    expect(
      computeOutlierScore({
        views: null,
        likes: null,
        medianViews: 25000,
        medianLikes: 1000,
      })
    ).toEqual({ outlierScore: null, outlierBasis: "none" });
  });

  it("aggregates reels_skip_rate by hookType and handles low-reach null exclusions", () => {
    const summary = computeSkipRateAnalytics([
      {
        id: "r1",
        hookType: "Result / Proof First",
        language: "hinglish",
        deliveryPacing: "fast-cut",
        publishedAt: "2026-11-10T00:00:00Z",
        views: 120000,
        reach: 100000,
        saves: 4000,
        shares: 1200,
        avgWatchTimeMs: 20000,
        reelsSkipRate: 22.0,
        skipRateNullReason: null,
      },
      {
        id: "r2",
        hookType: "Direct Question",
        language: "en",
        deliveryPacing: "talking-head",
        publishedAt: "2026-11-12T00:00:00Z",
        views: 18000,
        reach: 15000,
        saves: 300,
        shares: 60,
        avgWatchTimeMs: 10000,
        reelsSkipRate: 48.0,
        skipRateNullReason: null,
      },
      {
        id: "r3",
        hookType: "Numbered List / Framework",
        language: "hinglish",
        deliveryPacing: "b-roll-vo",
        publishedAt: "2026-11-15T00:00:00Z",
        views: 420,
        reach: 310,
        saves: 9,
        shares: 2,
        avgWatchTimeMs: 12000,
        reelsSkipRate: null,
        skipRateNullReason: "low_reach_threshold",
      },
    ]);

    expect(summary.totalOwnReels).toBe(3);
    expect(summary.measuredReels).toBe(2);
    expect(summary.lowReachExcluded).toBe(1);
    expect(summary.accountBaselineSkipRate).toBe(35);
    expect(summary.accountHoldRate3s).toBe(65);
    expect(summary.bestHookType?.hookType).toBe("Result / Proof First");
    expect(summary.bestHookType?.holdRate3s).toBe(78);
    expect(summary.bestHookType?.deltaVsBaselinePts).toBe(13);
    expect(summary.worstHookType?.hookType).toBe("Direct Question");
  });
});
