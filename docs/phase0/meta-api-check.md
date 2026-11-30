# Meta API Feasibility Check — Reel Hook Research Tool

> **Date:** 2026-11-30
> **Method:** Web searches targeting `developers.facebook.com` official docs.
> **Note:** Source URLs below are from search-result redirects. Where the
> redirect resolves to `developers.facebook.com`, the fact is marked
> **confirmed from Meta docs**. Where the source is a third-party site or
> the redirect could not be verified, it is marked **unverified (third-party
> source)**.

---

## 1. Own-Account Reel Insights (Core Feature)

### Endpoint

```
GET /{ig-media-id}/insights?metric=views,reach,ig_reels_avg_watch_time,reels_skip_rate
```

### Fields

| Field | Description | Status |
|-------|-------------|--------|
| `views` | Number of times the Reel was viewed. Meta transitioned from older `impressions`/`plays` to standardized `views`. | ✅ Confirmed from Meta docs |
| `reach` | Unique accounts that viewed the Reel. | ✅ Confirmed from Meta docs |
| `ig_reels_avg_watch_time` | Average watch time per viewer. | ✅ Confirmed from Meta docs |
| `ig_reels_video_view_total_time` | Total cumulative watch time. | ✅ Confirmed from Meta docs |
| `reels_skip_rate` | Percentage of views from people who skipped during the first 3 seconds. Calculated as: skips in first 3s ÷ initial views. | ✅ Confirmed from Meta docs |

### Key Notes on `reels_skip_rate`

- **Definition:** An "initial view" = the reel starts to play for the first time in a reel session. — ✅ Confirmed from Meta docs
- **Status:** Meta marks this metric as **"estimated and in development"**. — ✅ Confirmed from Meta docs
- **Supported media type:** `REELS` only. — ✅ Confirmed from Meta docs
- **Nullable:** This metric may not be available for all Reels (especially low-reach ones). Our app MUST handle `null` gracefully. — ✅ Confirmed from Meta docs
- **Data delay:** Insights data can lag up to **48 hours** before fully populating. — ✅ Confirmed from Meta docs

### Required Permissions

| Login Method | Scope | Source |
|-------------|-------|--------|
| **Instagram Login** (`graph.instagram.com`) | `instagram_business_manage_insights` | ✅ Confirmed from Meta docs |
| **Facebook Login** (`graph.facebook.com`) | `instagram_manage_insights` + `pages_read_engagement` | ✅ Confirmed from Meta docs |

> **Recommendation for our app:** Use **Instagram Login** (`instagram_business_manage_insights`).
> This does NOT require the user to have a linked Facebook Page, making
> onboarding simpler for Indian creators who may not have one.

### App Review

- **Required:** Yes. The `instagram_business_manage_insights` permission requires App Review. — ✅ Confirmed from Meta docs
- **Timeline:** App Review typically takes 2–6 weeks. Start in Phase 1. — ⚠️ Unverified (timeline is anecdotal; Meta does not publish SLAs)

### Account Requirements

- Only works for **Instagram Professional Accounts** (Business or Creator). Personal accounts are NOT supported. — ✅ Confirmed from Meta docs
- The Instagram Basic Display API is **completely shut down** (end-of-life). All integrations must use Instagram Graph API or Instagram API with Instagram Login. — ✅ Confirmed from Meta docs

---

## 2. Business Discovery (Competitor Watchlists — Phase 5)

### Endpoint

```
GET /{your-ig-user-id}?fields=business_discovery.username(TARGET){id,username,name,followers_count,media_count,media{id,caption,comments_count,like_count,media_type,media_url,permalink,timestamp}}
```

### Required Permissions

| Login Method | Scope | Source |
|-------------|-------|--------|
| **Facebook Login** | `instagram_basic` + `instagram_manage_insights` + `pages_read_engagement` | ✅ Confirmed from Meta docs |
| **Instagram Login** | ⚠️ Unverified — docs suggest `instagram_business_basic` may work, but Business Discovery historically required Facebook Login. Needs testing. | ⚠️ Unverified |

### Constraints

| Constraint | Detail | Status |
|-----------|--------|--------|
| Both accounts must be Professional | Your app user AND the target must be Business or Creator accounts. | ✅ Confirmed from Meta docs |
| Age-gated accounts | Data about age-gated accounts will not be returned. | ✅ Confirmed from Meta docs |
| Stories excluded | Cannot fetch Stories via Business Discovery. | ✅ Confirmed from Meta docs |
| `media_url` optional | May not be present for all media (e.g., licensed audio, downloads-off). Our app treats it as optional. | ✅ Confirmed from Meta docs |
| Business Manager requirement | If the Facebook Page role was assigned via Meta Business Manager, `ads_management` or `ads_read` is also required. | ✅ Confirmed from Meta docs |

### Rate Limits

| Limit | Detail | Status |
|-------|--------|--------|
| Discovery API rate limit | Increased from 240 to **1,000 queries per user per hour**. | ✅ Confirmed from Meta docs (changelog) |
| New field | `profile_picture_url` added for creator profile queries. | ✅ Confirmed from Meta docs (changelog) |

### App Review

- **Required:** Yes. Business Discovery requires approved permissions. — ✅ Confirmed from Meta docs

---

## 3. Hashtag Search (Phase 6)

### Endpoints

```
GET /ig_hashtag_search?q={hashtag}&user_id={user-id}
GET /{ig-hashtag-id}/top_media?user_id={user-id}&fields=...
GET /{ig-hashtag-id}/recent_media?user_id={user-id}&fields=...
```

### Required Permissions & Feature

| Requirement | Detail | Status |
|------------|--------|--------|
| **Feature** | `Instagram Public Content Access` (requires App Review) | ✅ Confirmed from Meta docs |
| **Permission** | `instagram_basic` | ✅ Confirmed from Meta docs |
| **BM-linked accounts** | May additionally require `ads_management`, `business_management`, or `pages_read_engagement` | ✅ Confirmed from Meta docs |

### Rate Limits — The 30-Hashtag Rule

| Rule | Detail | Status |
|------|--------|--------|
| **30-hashtag cap** | Max 30 **unique** hashtags per connected IG Business/Creator account per rolling 7-day period. | ✅ Confirmed from Meta docs |
| Re-querying same hashtag | Does NOT consume another slot within the 7-day window, and does NOT reset the timer. | ✅ Confirmed from Meta docs |
| Counting applies to | Both `ig_hashtag_search` lookups AND `top_media`/`recent_media` fetches, even with a known ID. | ✅ Confirmed from Meta docs |
| Standard app-level limit | 200 × (number of users) requests per hour. | ✅ Confirmed from Meta docs |

### Content Constraints

| Constraint | Detail | Status |
|-----------|--------|--------|
| `top_media` result cap | Max **200 results** per query (pagination stripped after 200th). | ✅ Confirmed from Meta docs (changelog) |
| Ranking update | `top_media` now includes Reels alongside photos/carousels, with hourly refresh. | ✅ Confirmed from Meta docs (changelog) |
| Emojis | Not supported in hashtag query strings. | ✅ Confirmed from Meta docs |
| Stories | Hashtags on Stories are not searchable. | ✅ Confirmed from Meta docs |
| Commenting | Cannot comment on discovered media via this API. | ✅ Confirmed from Meta docs |
| Sensitive terms | Flagged terms return a generic error. | ✅ Confirmed from Meta docs |

### App Review

- **Required:** Yes. `Instagram Public Content Access` is a feature that requires App Review. — ✅ Confirmed from Meta docs
- **Our budget plan:** Hard-cap of 30 unique hashtags per connected account per rolling 7 days, displayed in the UI. This matches the API limit exactly. — ✅ Design decision (not an API fact)

---

## 4. Instagram Login vs Facebook Login — Summary Decision

| Capability | Instagram Login | Facebook Login |
|-----------|----------------|----------------|
| **Own-account media & insights** | ✅ Full support | ✅ Full support |
| **No Facebook Page required** | ✅ | ❌ (Page link needed) |
| **Business Discovery** | ⚠️ Unverified | ✅ Confirmed |
| **Hashtag Search** | ⚠️ Unverified | ✅ Confirmed |
| **API host** | `graph.instagram.com` | `graph.facebook.com` |
| **Scope naming** | `instagram_business_*` | `instagram_*` |

> **Recommendation:** Start with **Instagram Login** for own-account
> features (Phase 4). When adding Business Discovery (Phase 5) and Hashtag
> Search (Phase 6), verify whether Instagram Login scopes cover those
> features or if a fallback to Facebook Login is needed. This should be
> tested during Meta app setup in Phase 1.

---

## 5. Recent Changelog Changes (Last 6 Months)

| Change | Impact on Our App | Status |
|--------|-------------------|--------|
| `top_media` capped at 200 results, `paging.next` stripped after 200th | Use `recent_media` for deeper pagination in Phase 6. | ✅ Confirmed from Meta docs |
| `top_media` ranking now includes Reels (hourly refresh) | Positive: more Reels in hashtag discovery results. | ✅ Confirmed from Meta docs |
| Discovery API rate limit → 1,000/user/hour (up from 240) | Positive: more headroom for competitor watchlists in Phase 5. | ✅ Confirmed from Meta docs |
| `profile_picture_url` added to Discovery | Nice-to-have for watchlist UI. | ✅ Confirmed from Meta docs |
| Instagram Basic Display API — fully shut down | We already plan to use Instagram Login / Graph API only. No impact. | ✅ Confirmed from Meta docs |
| Commerce Order Management API sunsetted | No impact on our app. | ✅ Confirmed from Meta docs |
| Legacy share attachment type removed from webhooks | No impact (we don't use webhooks for shares). | ✅ Confirmed from Meta docs |
| `reels_skip_rate` marked as "estimated and in development" | **Risk:** Meta could change calculation or deprecate. We label results as "associations" and show confidence caveats. | ✅ Confirmed from Meta docs |

---

## 6. Items That Could NOT Be Fetched or Verified

| Item | Why | Recommendation |
|------|-----|----------------|
| Business Discovery availability via Instagram Login scopes | Docs focus on Facebook Login permissions for this endpoint. Third-party sources suggest it may work with `instagram_business_basic` but no official confirmation found. | Test during Phase 1 Meta app setup. If it doesn't work, implement Facebook Login as a secondary auth flow for Phases 5–6. |
| Hashtag Search availability via Instagram Login scopes | Same situation as Business Discovery. | Test alongside Business Discovery. |
| App Review timeline SLA | Meta does not publish a guaranteed timeline. Anecdotal range: 2–6 weeks. | Start App Review as early as Phase 1. Build upload-only MVP (Phases 2–3) while waiting. |
| Exact threshold below which `reels_skip_rate` returns `null` | No documentation specifies a minimum reach/views threshold. | Handle `null` in all code paths. Show "not enough data" in the UI when skip_rate is null. |
| `reels_skip_rate` long-term stability | Marked "in development" — no guarantee it won't change. | Build the product around it but always label results as estimates. Have a fallback plan (manual tagging + avg_watch_time proxy). |

---

## 7. Permissions Summary for App Review Submission

| Phase | Feature | Permissions Needed | App Review? |
|-------|---------|-------------------|-------------|
| 4 | Own-account Reel sync + insights | `instagram_business_manage_insights` (Instagram Login) | Yes |
| 5 | Competitor watchlists (Business Discovery) | `instagram_basic` + `instagram_manage_insights` + `pages_read_engagement` (Facebook Login) | Yes |
| 6 | Hashtag discovery | `Instagram Public Content Access` feature + `instagram_basic` | Yes |

> **Action item for Phase 1:** Submit App Review for `instagram_business_manage_insights` immediately. Add Business Discovery and Hashtag Search permissions in a later submission once Phase 4 is approved.

---

## Sources

All "confirmed from Meta docs" facts were sourced from search results resolving to `developers.facebook.com` documentation pages:

- Instagram Media Insights: `https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/insights`
- Business Discovery: `https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery`
- Hashtag Search: `https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/hashtag-search` (or Facebook Login variant)
- Instagram Platform Changelog: `https://developers.facebook.com/docs/instagram-platform/changelog`
- Instagram Login overview: `https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login`

> ⚠️ **Note:** The direct URLs above are the canonical documentation paths.
> The search-result redirect URLs in the research logs may not resolve to these
> exact pages. Always verify by visiting the canonical URLs directly.
