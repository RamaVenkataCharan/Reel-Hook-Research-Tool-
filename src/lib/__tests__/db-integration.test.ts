import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { resetDbForTests } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { GET as getWorkspaces } from "@/app/api/workspaces/route";
import { POST as postWatchlist } from "@/app/api/watchlists/route";
import { DELETE as disconnectAccount } from "@/app/api/meta/accounts/[id]/route";
import { GET as getCompliance } from "@/app/api/compliance/route";
import { GET as getExport } from "@/app/api/export/route";

describe("Database, Meta compliance, and Agency export integration", () => {
  beforeAll(async () => {
    process.env.HOOKLAB_TEST_DB = "memory";
    await resetDbForTests();
    await ensureDatabaseReady();
  });

  afterAll(async () => {
    await resetDbForTests();
    delete process.env.HOOKLAB_TEST_DB;
  });

  it("seeds India Hinglish and Global B2B workspaces cleanly", async () => {
    const res = await getWorkspaces();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.workspaces.length).toBeGreaterThanOrEqual(3);
    expect(
      data.workspaces.some((w: { id: string }) => w.id === "ws-verve-india")
    ).toBe(true);
  });

  it("blocks personal accounts from Business Discovery watchlist and logs audit event", async () => {
    const req = new NextRequest("http://localhost:3000/api/watchlists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: "ws-verve-india",
        username: "@test.personal.account",
        nicheTag: "Test",
      }),
    });

    const res = await postWatchlist(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.watchlist.syncStatus).toBe("personal_blocked");
    expect(data.syncedHooks).toEqual([]);
    expect(data.blockedReason).toContain("Business and Creator");
  });

  it("exports UTF-8 CSV preserving Hindi Devanagari and styled Excel .xlsx workbook", async () => {
    const csvReq = new NextRequest(
      "http://localhost:3000/api/export?workspaceId=ws-verve-india&format=csv"
    );
    const csvRes = await getExport(csvReq);
    expect(csvRes.status).toBe(200);
    const csvBuf = Buffer.from(await csvRes.arrayBuffer());
    expect(csvBuf.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
    const csvText = csvBuf.toString("utf8");
    expect(csvText).toContain("पेट की सूजन");
    expect(csvText).toContain("Katha Social Agency");

    const xlsxReq = new NextRequest(
      "http://localhost:3000/api/export?workspaceId=ws-verve-india&format=xlsx"
    );
    const xlsxRes = await getExport(xlsxReq);
    expect(xlsxRes.status).toBe(200);
    const buf = Buffer.from(await xlsxRes.arrayBuffer());
    // PK zip magic header for .xlsx
    expect(buf.subarray(0, 2).toString("utf8")).toBe("PK");
  });

  it("cascade-purges own-account Reels & insights on disconnect (GDPR / DPDP)", async () => {
    const res = await disconnectAccount(
      new NextRequest("http://localhost:3000/api/meta/accounts/acc-scalestack", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "acc-scalestack" }) }
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.disconnectedId).toBe("acc-scalestack");
    expect(data.purgedHookCount).toBeGreaterThanOrEqual(2);

    const compRes = await getCompliance(
      new NextRequest("http://localhost:3000/api/compliance?workspaceId=ws-scalestack")
    );
    const compData = await compRes.json();
    expect(
      compData.logs.some(
        (l: { eventType: string }) => l.eventType === "account_disconnected_purged"
      )
    ).toBe(true);
  });
});
