# Privacy Policy — Reel Hook Research Tool

> **STATUS: DRAFT — FOR LEGAL REVIEW**
> **DO NOT PUBLISH** this document at a public URL (including for Meta App Review) until it has been reviewed and approved by legal counsel, and all `[PLACEHOLDER]` fields have been replaced with your entity's real details.

*Last updated: [DATE]*

## 1. Who We Are

`[LEGAL ENTITY NAME]` ("we", "our", "us") operates **Reel Hook Research Tool** (`[APP_DOMAIN]`), a software workspace that helps social media agencies and creators analyze the opening hooks of Instagram Reels and understand audience retention patterns.

Contact for privacy inquiries: `[PRIVACY_EMAIL]`  
Registered address: `[BUSINESS_ADDRESS]`

## 2. Data We Collect

We collect only the minimum data needed to provide hook analysis and own-account insights:

1. **Account & Workspace Information:** Name, email address, and workspace membership details you provide when creating an account.
2. **User-Uploaded Clip Metadata (No Raw Video Storage):** When you upload a short video clip for hook analysis, our worker temporarily extracts audio and opening frames in an isolated scratch directory, runs transcription and OCR, and **immediately deletes the uploaded video file**. We store only the derived transcript, on-screen text, first-frame description, hook classification, and language label.
3. **Pasted Permalinks & Public Metadata:** Official Instagram permalinks, captions, creator handles, and metrics you submit or sync via official Meta APIs.
4. **Connected Instagram Account Data (Own-Account Insights):** When you explicitly connect an Instagram Professional (Business or Creator) account via Meta OAuth, we store encrypted access tokens and sync your own Reels' metadata and insights (`views`, `reach`, `ig_reels_avg_watch_time`, `reels_skip_rate`, where available).

## 3. Data We Do NOT Collect or Store

- **No raw video files:** Uploaded videos are never persisted in object storage or databases.
- **No scraping:** We use only official Meta APIs and user-provided uploads/permalinks.
- **No personal Instagram accounts:** Meta's Basic Display API is retired; only Professional (Business/Creator) accounts are supported.

## 4. How We Use Your Data

- To transcribe, classify, and organize opening hooks in your workspace.
- To compute aggregated hook-type associations (e.g., average `reels_skip_rate` grouped by hook type for your own connected account).
- To maintain security, audit logs, and compliance with Meta Platform Terms.

We **do not sell** your data and **do not** use your connected Instagram data to train third-party foundation models.

## 5. Third-Party Processors

Depending on your workspace configuration, derived text (transcripts and captions—never raw video) may be sent to `[SELECTED_AI_PROVIDER]` for hook classification, and application data is hosted on `[HOSTING_PROVIDER]` / `[DATABASE_PROVIDER]`.

## 6. Data Retention & Deletion

- Workspace data is retained for `[RETENTION_DAYS, e.g. 180]` days or until you delete it.
- You can disconnect your Instagram account at any time inside the app, which revokes/deletes stored tokens and synced account data.
- You may also request full data deletion via `[PRIVACY_EMAIL]` or through Meta's **Data Deletion Request Callback** (see `data-deletion-spec.md`).

## 7. Your Rights (India DPDP Act & GDPR)

Depending on your jurisdiction, you have the right to access, correct, export, or request erasure of your personal data, and to withdraw consent for connected-account syncing at any time.
