import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url")?.trim() || "";
  if (!/^https?:\/\/(www\.)?instagram\.com\/(reel|reels|p)\//i.test(url)) {
    return NextResponse.json(
      { error: "Valid Instagram Reel permalink required" },
      { status: 400 }
    );
  }

  const graphVersion = process.env.META_GRAPH_VERSION?.trim() || "v22.0";
  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();

  // Official Meta oEmbed endpoint (front-end display only, never data mining; thumbnail_url & author_name removed Nov 2025)
  try {
    const endpoint = new URL(
      `https://graph.facebook.com/${graphVersion}/instagram_oembed`
    );
    endpoint.searchParams.set("url", url);
    if (appId && appSecret) {
      endpoint.searchParams.set("access_token", `${appId}|${appSecret}`);
    }

    const res = await fetch(endpoint.toString(), {
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        html?: string;
        provider_name?: string;
        width?: number;
      };
      return NextResponse.json({
        supported: true,
        permalink: url,
        html: data.html ?? null,
        policyNote:
          "Official Meta oEmbed (front-end display only). Note: thumbnail_url and author_name were removed by Meta in Nov 2025.",
      });
    }
  } catch {
    // Graceful fallback when tokenless cap or offline
  }

  return NextResponse.json({
    supported: false,
    permalink: url,
    html: null,
    policyNote:
      "Originals open directly via official Instagram permalink. Meta oEmbed removes thumbnail_url/author_name (Nov 2025) and is limited to front-end display.",
  });
}
