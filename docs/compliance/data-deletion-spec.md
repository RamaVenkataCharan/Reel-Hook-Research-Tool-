# Data Deletion Callback Specification — Meta App Review

> **STATUS: DRAFT — FOR LEGAL REVIEW**
> This specification defines the endpoint required by Meta Platform Terms when a user removes the app or requests data deletion from their Instagram/Facebook settings.

---

## 1. Verification Status Against Meta Docs

The points below were checked via web search against `developers.facebook.com` documentation. Items where the exact live dashboard wording or redirect target could not be directly inspected are marked **unverified**.

| Item | Detail | Status | Source URL |
|------|--------|--------|------------|
| Callback protocol | Meta sends an HTTPS `POST` request with form-urlencoded parameter `signed_request`. | Confirmed from Meta docs (via search) | https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback |
| `signed_request` format | Two base64url parts separated by `.`: `<encoded_sig>.<payload>`. Payload JSON contains `algorithm` (`HMAC-SHA256`), `issued_at`, and `user_id`. | Confirmed from Meta docs (via search) | https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback |
| Signature verification | Compute HMAC-SHA256 of raw `payload` using `META_APP_SECRET` and compare with decoded signature using constant-time comparison (`crypto.timingSafeEqual`). | Confirmed from Meta docs (via search) | https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback |
| Response schema | HTTP `200 OK`, `Content-Type: application/json`, body: `{ "url": "<status_page_url>", "confirmation_code": "<alphanumeric_code>" }`. | Confirmed from Meta docs (via search) | https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback |
| Instagram Login dashboard path | Configured under **Instagram > API Setup with Instagram Login** (or Business Login Settings) alongside Deauthorize Callback URL. | **Unverified** (exact current UI labels in Meta App Dashboard must be confirmed when creating the app) | https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login |
| `user_id` identity in Instagram Login `signed_request` | Search results indicate `user_id` may be an **App-Scoped ID (ASID)** rather than the `/me` IG professional account ID; app should store both during OAuth. | **Unverified** (must be tested with a live Instagram Login test user in Phase 1/4) | https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login |

---

## 2. Planned Endpoints (To Be Implemented Before App Review)

### `POST /api/meta/data-deletion`

1. Parse `application/x-www-form-urlencoded` body and read `signed_request`.
2. Split `signed_request` on `.` into `encoded_sig` and `payload`.
3. Verify `data.algorithm === "HMAC-SHA256"` and validate the HMAC-SHA256 signature against `META_APP_SECRET` using `crypto.timingSafeEqual`. Return `400 Bad Request` if invalid.
4. Look up the connected account matching `data.user_id` (checking both `app_scoped_user_id` and `ig_user_id`).
5. Purge/delete:
   - Encrypted OAuth access tokens
   - Synced `own_account` reels, derived hooks, and `own_account_metrics`
   - Record an audit entry (`confirmation_code`, `requested_at`, `completed_at`) without retaining PII beyond the compliance receipt.
6. Return:
   ```json
   {
     "url": "https://<YOUR_DOMAIN>/deletion-status?code=<CONFIRMATION_CODE>",
     "confirmation_code": "<CONFIRMATION_CODE>"
   }
   ```

### `GET /deletion-status?code=<CONFIRMATION_CODE>`

- Public, human-readable status page showing whether the deletion request for `<CONFIRMATION_CODE>` is `completed` or `in_progress`, plus a support contact email.

---

## 3. Pre-Review Checklist

- [ ] Confirm exact Data Deletion Callback URL field location in Meta App Dashboard under **Instagram Login** settings.
- [ ] Test live `signed_request` payload with a test Instagram account to verify whether `user_id` is ASID or IG User ID.
- [ ] Have legal counsel review retention of the `confirmation_code` audit receipt.
