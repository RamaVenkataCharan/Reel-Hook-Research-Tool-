## Summary

<!-- High-level overview of the changes and why they exist -->

## Scope & Architecture

- **Database & Schema**:
- **Media & AI Pipeline**:
- **Official Meta API & Compliance**:
- **UI & Agency Workflows**:

## Compliance Checklist

- [ ] **Zero Raw Video Storage**: Uploaded clips and temporary media fetches are deleted immediately after 1–5s extraction (`rawVideoPurged: true`).
- [ ] **No Scraping / Authorized Sources Only**: Uses Official Meta APIs (Instagram Login, Business Discovery, oEmbed) and direct user uploads only.
- [ ] **Attribution & Originals**: Every external Reel stores official Instagram `permalink` + creator attribution; never re-serves video.
- [ ] **GDPR / India DPDP Act**: Account disconnect triggers cascade deletion of synced captions, handles, and skip-rate insights with audit logging.

## Verification

- [ ] `npx tsc --noEmit`
- [ ] `npm run lint`
- [ ] `npm test`
- [ ] `npm run build`
