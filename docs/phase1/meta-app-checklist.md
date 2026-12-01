# Meta Developer App Setup Checklist (Manual Steps — Phase 1)

> Complete these steps by hand in the Meta Developer Portal.
> **Important:** Start App Review and Business Verification early—review can take 2–6 weeks.

---

## 1. Create the Meta Developer App

1. Go to [developers.facebook.com](https://developers.facebook.com/) and click **My Apps → Create App**.
2. Choose the **Business** / **Instagram** use case (select **API setup with Instagram login**).
3. Record your **App ID** and **App Secret** in your local `.env` only (never commit to git).

## 2. Configure URLs & Legal Pages (Before App Review Submission)

> **Do not** publish `docs/compliance/privacy-policy.md` until it has been reviewed by legal counsel.

1. Once reviewed and hosted on your domain, add:
   - **Privacy Policy URL**: `https://<YOUR_DOMAIN>/privacy`
   - **Data Deletion Callback URL**: `https://<YOUR_DOMAIN>/api/meta/data-deletion` (see `docs/compliance/data-deletion-spec.md`)
   - **Valid OAuth Redirect URIs**: `http://localhost:3000/api/meta/callback` (dev) and `https://<YOUR_DOMAIN>/api/meta/callback` (prod)

## 3. Begin Business Verification

1. Open **App Settings → Basic** and link a **Meta Business Portfolio** (Business Manager).
2. Start **Business Verification** (upload business registration / GST / incorporation docs as required in India).
3. Add a verified business email and domain.

## 4. Set Up Instagram Test Accounts

1. Create or designate 1–2 **Instagram Professional (Business or Creator)** test accounts.
2. Add them under **App Roles → Roles → Instagram Testers** and accept the tester invite from each Instagram account's settings (*Apps and Websites → Tester Invites*).
3. Post a few test Reels so `views`, `reach`, `ig_reels_avg_watch_time`, and `reels_skip_rate` have real data to inspect.

## 5. CRITICAL Phase 1 API Test: Instagram Login vs Facebook Login

In `docs/phase0/meta-api-check.md`, two items are **unverified** for **Instagram Login**:
- **Business Discovery** (Phase 5 competitor watchlists)
- **Hashtag Search** (Phase 6 discovery)

Before locking in the Phase 4–6 auth architecture, test this in **Meta Graph API Explorer**:

1. Generate an **Instagram Login** token with `instagram_business_basic` and `instagram_business_manage_insights`.
2. Test Own-Account Reels & Insights (`graph.instagram.com`):
   - `GET /me/media?fields=id,caption,media_type,permalink,timestamp`
   - `GET /{ig-media-id}/insights?metric=views,reach,ig_reels_avg_watch_time,reels_skip_rate`
   - Confirm whether `reels_skip_rate` returns a number or `null` on low-reach Reels.
3. Test **Business Discovery** with that same Instagram Login token:
   - `GET /me?fields=business_discovery.username(<TARGET_PRO_ACCOUNT>){followers_count,media_count}`
   - Record whether it succeeds or returns an unsupported/permission error (meaning Phases 5–6 will require a secondary **Facebook Login** flow with `instagram_basic` + `pages_read_engagement`).
4. Test **Hashtag Search** with that same Instagram Login token (if available in dev mode) and record the result.

## 6. App Review Screencast (Prepare Once Phase 4 UI Exists)

1. Record a short, clear screencast showing:
   - User clicking **Connect Instagram** and granting `instagram_business_manage_insights`.
   - The app fetching the user's own Reels and displaying `reels_skip_rate` grouped by hook type.
   - The **Disconnect Account** button deleting tokens and synced data.
2. Submit for App Review for `instagram_business_manage_insights` first; request Business Discovery / `Instagram Public Content Access` in a follow-up submission if needed.
