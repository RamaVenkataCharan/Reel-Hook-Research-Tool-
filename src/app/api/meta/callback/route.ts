import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { getDb } from "@/db";
import { connectedAccounts } from "@/db/schema";

export async function GET(req: NextRequest) {
  await ensureDatabaseReady();
  const code = req.nextUrl.searchParams.get("code");
  const stateParam = req.nextUrl.searchParams.get("state");

  if (!code || !stateParam) {
    return NextResponse.redirect(new URL("/?oauth=missing_params", req.url));
  }

  let workspaceId = "ws-verve-india";
  try {
    const parsed = JSON.parse(
      Buffer.from(stateParam, "base64url").toString("utf8")
    ) as { workspaceId?: string };
    if (parsed.workspaceId) workspaceId = parsed.workspaceId;
  } catch {
    // Use fallback workspace
  }

  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  const redirectUri =
    process.env.META_REDIRECT_URI?.trim() || "http://localhost:3000/api/meta/callback";

  if (!appId || !appSecret) {
    return NextResponse.redirect(new URL("/?oauth=missing_credentials", req.url));
  }

  try {
    const tokenForm = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      code,
    });

    const tokenRes = await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      body: tokenForm,
    });
    if (!tokenRes.ok) {
      return NextResponse.redirect(new URL("/?oauth=token_error", req.url));
    }

    const tokenData = (await tokenRes.json()) as {
      access_token: string;
      user_id: number | string;
    };

    const profileRes = await fetch(
      `https://graph.instagram.com/v22.0/me?fields=user_id,username,account_type,followers_count&access_token=${encodeURIComponent(
        tokenData.access_token
      )}`
    );
    const profile = profileRes.ok
      ? ((await profileRes.json()) as {
          user_id?: string;
          username?: string;
          account_type?: string;
          followers_count?: number;
        })
      : {};

    const db = getDb();
    await db.insert(connectedAccounts).values({
      id: `acc-${crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      igUserId: String(profile.user_id || tokenData.user_id),
      username: profile.username || `ig_${tokenData.user_id}`,
      accountType: profile.account_type || "CREATOR",
      authMode: "instagram_login",
      scopesJson: ["instagram_business_basic", "instagram_business_manage_insights"],
      followersCount: profile.followers_count || 0,
      accessTokenEncrypted: tokenData.access_token,
      status: "connected",
    });

    return NextResponse.redirect(new URL("/?oauth=connected", req.url));
  } catch {
    return NextResponse.redirect(new URL("/?oauth=failed", req.url));
  }
}
