import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";

import app from "../app.js";
import { connectDatabase, disconnectDatabase, getDb } from "../db/client.js";
import { COLLECTIONS } from "../db/collections.js";
import { ensureIndexes } from "../db/indexes.js";
import { withTenantMeta } from "../db/repository.js";

async function createTestSession(brokerId: string, userId: string, csrf: string) {
  const token = `test_sess_${crypto.randomBytes(12).toString("hex")}`;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const db = getDb();
  await db.collection(COLLECTIONS.sessions).insertOne({
    _id: `sess_${crypto.randomBytes(6).toString("hex")}` as unknown as never,
    brokerId,
    userId,
    tokenHash,
    csrfToken: csrf,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 3600_000),
    createdAt: new Date(),
  });
  return token;
}

async function run() {
  await connectDatabase();
  const db = getDb();
  await ensureIndexes(db);
  const suffix = crypto.randomBytes(4).toString("hex");
  const brokerId = `br_test_${suffix}`;
  const slug = `testaudit${suffix}`;
  const adminId = `u_admin_${suffix}`;
  const approverId = `u_approver_${suffix}`;
  const csrf = `csrf_${suffix}`;

  // Seed isolated test broker + 2 users (preparer + approver for separation of duties)
  await db.collection(COLLECTIONS.brokers).insertOne({
    _id: brokerId as unknown as never,
    name: "Audit Test Brokers",
    slug,
    state: "active",
    plan: "Growth",
    vehicleUnits: 20,
    aiUnits: 20,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  await db.collection(COLLECTIONS.users).insertMany([
    {
      _id: adminId as unknown as never,
      email: `admin_${suffix}@test.local`,
      name: "Test Admin",
      state: "active",
      createdAt: new Date(),
    },
    {
      _id: approverId as unknown as never,
      email: `approver_${suffix}@test.local`,
      name: "Test Approver",
      state: "active",
      createdAt: new Date(),
    },
  ]);

  await db.collection(COLLECTIONS.memberships).insertMany([
    withTenantMeta(brokerId, adminId, {
      _id: `m1_${suffix}`,
      userId: adminId,
      roles: ["broker_admin"],
      accessScope: "Company",
      state: "active",
    }) as never,
    withTenantMeta(brokerId, adminId, {
      _id: `m2_${suffix}`,
      userId: approverId,
      roles: ["accounts"],
      accessScope: "Company",
      state: "active",
    }) as never,
  ]);

  const adminCookie = await createTestSession(brokerId, adminId, csrf);
  const approverCookie = await createTestSession(brokerId, approverId, csrf);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  async function req(
    path: string,
    opts: {
      method?: string;
      body?: unknown;
      rawBody?: Buffer;
      contentType?: string;
      cookie?: string;
      slugOverride?: string;
    } = {}
  ) {
    const headers: Record<string, string> = {
      "X-Broker-Slug": opts.slugOverride ?? slug,
      "X-CSRF-Token": csrf,
    };
    if (opts.cookie !== undefined) {
      if (opts.cookie) headers["Cookie"] = `advx_session=${opts.cookie}`;
    } else {
      headers["Cookie"] = `advx_session=${adminCookie}`;
    }
    if (opts.contentType) {
      headers["Content-Type"] = opts.contentType;
    } else if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${baseUrl}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.rawBody
        ? new Uint8Array(opts.rawBody)
        : opts.body !== undefined
          ? JSON.stringify(opts.body)
          : undefined,
    });
    const text = await res.text();
    let json: unknown = text;
    try {
      json = JSON.parse(text);
    } catch {
      // keep text
    }
    return { status: res.status, data: json as Record<string, any> };
  }

  const results: Array<{ phase: string; status: string }> = [];

  try {
    // Phase 1 & 2: Health & DB
    const health = await req("/api/health", { cookie: "" });
    assert.equal(health.status, 200);
    assert.equal(health.data.data.status, "ok");
    results.push({ phase: "Phase 1 & 2 (Setup & DB)", status: "PASS" });

    // Phase 3: Auth & Tenant Isolation
    const unauth = await req("/v2/customers", { cookie: "" });
    assert.ok(unauth.status === 401 || unauth.status === 403);
    const unknownTenant = await req("/v2/customers", {
      slugOverride: "nonexistent-broker-xyz",
    });
    assert.ok(unknownTenant.status === 403 || unknownTenant.status === 404);
    results.push({ phase: "Phase 3 (Auth & Multi-tenancy)", status: "PASS" });

    // Phase 4: Organisation & Users
    const usersRes = await req("/v2/memberships");
    assert.equal(usersRes.status, 200);
    assert.ok(Array.isArray(usersRes.data.items));
    results.push({ phase: "Phase 4 (Organisation & Users)", status: "PASS" });

    // Phase 5: Sales (Customer -> Lead -> Quote -> Select)
    const cust = await req("/v2/customers", {
      method: "POST",
      body: {
        name: "Audit Motors Pvt Ltd",
        email: `audit_${suffix}@motors.test`,
        phone: "9876543210",
        city: "Bengaluru",
      },
    });
    assert.equal(cust.status, 201);
    const customerId = cust.data.id;

    const lead = await req("/v2/leads", {
      method: "POST",
      body: {
        customerId,
        product: "motor",
        source: "direct",
        nextActionAt: new Date(Date.now() + 86400_000).toISOString(),
      },
    });
    assert.equal(lead.status, 201);
    const leadId = lead.data.id;

    const quote = await req(`/v2/leads/${leadId}/quotes`, {
      method: "POST",
      body: {
        insurer: "HDFC ERGO",
        type: "Comprehensive",
        net: 1000000,
        payable: 1180000,
        validUntil: "2027-12-31",
      },
    });
    assert.equal(quote.status, 201);
    const quoteId = quote.data.id;

    const sel = await req(`/v2/quotes/${quoteId}/select`, {
      method: "POST",
      body: { version: 1 },
    });
    assert.equal(sel.status, 200);
    results.push({ phase: "Phase 5 (Sales & Quotations)", status: "PASS" });

    // Phase 6: Payment Link & Idempotent Webhook
    const link = await req("/v2/payment-links", {
      method: "POST",
      body: { quoteId, version: sel.data.version ?? 2 },
    });
    assert.equal(link.status, 201);
    const linkId = link.data.id;

    const evtId = `evt_${suffix}`;
    const wh = await req("/v2/events/payments", {
      method: "POST",
      cookie: "",
      body: {
        eventId: evtId,
        linkId,
        amount: 1180000,
        currency: "INR",
        result: "paid",
      },
    });
    assert.equal(wh.status, 200);
    assert.equal(wh.data.state, "confirmed");

    // Idempotent replay
    const whReplay = await req("/v2/events/payments", {
      method: "POST",
      cookie: "",
      body: {
        eventId: evtId,
        linkId,
        amount: 1180000,
        currency: "INR",
        result: "paid",
      },
    });
    assert.equal(whReplay.status, 200);
    const queue = await req("/v2/issuance-queue");
    assert.equal(queue.status, 200);
    const paymentId = queue.data.items[0].paymentId;
    assert.ok(paymentId);
    results.push({ phase: "Phase 6 (Payment Integration)", status: "PASS" });

    // Phase 7: Document Upload, SHA-256 & Extraction
    const fakePdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");
    const docInit = await req("/v2/documents", {
      method: "POST",
      body: {
        name: "audit_policy.pdf",
        bytes: fakePdf.length,
        type: "application/pdf",
        leadId,
      },
    });
    assert.equal(docInit.status, 201);
    const docId = docInit.data.id;

    const putRes = await req(`/v2/documents/${docId}/upload`, {
      method: "PUT",
      rawBody: fakePdf,
      contentType: "application/pdf",
    });
    assert.equal(putRes.status, 200);

    const comp = await req(`/v2/documents/${docId}/complete`, { method: "POST" });
    assert.ok(comp.status === 200 || comp.status === 202);
    assert.equal(comp.data.state, "clean");
    assert.ok(comp.data.sha256);

    const ext = await req("/v2/extractions", {
      method: "POST",
      body: { documentId: docId },
    });
    assert.equal(ext.status, 202);
    const extDetail = await req(`/v2/extractions/${ext.data.id}`);
    assert.equal(extDetail.status, 200);
    const extFields = extDetail.data.fields;
    results.push({ phase: "Phase 7 (Document Management)", status: "PASS" });

    // Phase 8: Policy Draft -> Edit -> Review -> Issue
    const pol = await req("/v2/policies", {
      method: "POST",
      body: {
        quoteId,
        paymentId,
        documentId: docId,
        number: extFields.policyNumber || `POL-AUD-${suffix}`,
        product: "motor",
        startDate: extFields.startDate || "2026-12-29",
        expiryDate: extFields.expiryDate || "2027-12-28",
        motor: { registration: "KA01AB1234" },
      },
    });
    assert.equal(pol.status, 201);
    const policyId = pol.data.id;

    const patchPol = await req(`/v2/policies/${policyId}`, {
      method: "PATCH",
      body: {
        version: 1,
        number: extFields.policyNumber || `POL-AUD-${suffix}`,
        startDate: extFields.startDate || "2026-12-29",
        expiryDate: extFields.expiryDate || "2027-12-28",
      },
    });
    assert.equal(patchPol.status, 200);
    assert.equal(patchPol.data.version, 2);

    const rev = await req(`/v2/policies/${policyId}/reviews`, {
      method: "POST",
      body: { version: 2, decision: "verified", note: "Matches PDF" },
    });
    assert.equal(rev.status, 201);

    const appPol = await req(`/v2/policies/${policyId}/approve`, {
      method: "POST",
      body: { version: 2, reviewId: rev.data.id },
    });
    assert.equal(appPol.status, 200);
    assert.equal(appPol.data.state, "issued");
    results.push({ phase: "Phase 8 (Policy Management)", status: "PASS" });

    // Phase 9: Servicing (Renewals, Claims, Endorsements)
    const rens = await req("/v2/renewals");
    assert.equal(rens.status, 200);
    assert.ok(rens.data.items.length >= 1);

    const claim = await req(`/v2/policies/${policyId}/claims`, {
      method: "POST",
      body: { lossDate: "2026-12-30", description: "Bumper scratch" },
    });
    assert.equal(claim.status, 201);
    const claimSettle = await req(`/v2/claims/${claim.data.id}`, {
      method: "PATCH",
      body: { version: 1, state: "settled", settlementRef: "UTR-AUD-1" },
    });
    assert.equal(claimSettle.status, 200);

    const endor = await req(`/v2/policies/${policyId}/endorsements`, {
      method: "POST",
      body: {
        version: 3,
        effective: "2026-12-30",
        netDelta: 50000,
        reason: "Cover increase",
      },
    });
    assert.equal(endor.status, 201);
    const endorApp = await req(`/v2/endorsements/${endor.data.id}/approve`, {
      method: "POST",
      body: { policyVersion: 3 },
    });
    assert.equal(endorApp.status, 200);
    assert.equal(endorApp.data.policyVersion, 4);
    results.push({ phase: "Phase 9 (Servicing)", status: "PASS" });

    // Phase 10: Commission Engine
    const grid = await req("/v2/grids", {
      method: "POST",
      body: {
        product: "motor",
        insurer: "HDFC ERGO",
        basis: "net",
        poolBps: 2500,
        stepBps: 200,
        from: "2026-12-01",
        priority: 10,
      },
    });
    assert.equal(grid.status, 201);

    const sim = await req(`/v2/grids/${grid.data.id}/preview`, {
      method: "POST",
      body: { version: 1, net: 1000000, levels: 3 },
    });
    assert.equal(sim.status, 200);
    assert.equal(sim.data.pool, 250000);
    assert.equal(sim.data.seller, 210000);
    assert.equal(sim.data.agent, 20000);
    assert.equal(sim.data.target, 20000);

    const pub = await req(`/v2/grids/${grid.data.id}/publish`, {
      method: "POST",
      body: { version: 1 },
    });
    assert.equal(pub.status, 200);

    const comm = await req(`/v2/policies/${policyId}/commission`);
    assert.equal(comm.status, 200);
    assert.equal(comm.data.state, "posted");
    results.push({ phase: "Phase 10 (Commission Engine)", status: "PASS" });

    // Phase 11: Accounting & Finance
    const obs = await req("/v2/obligations");
    assert.equal(obs.status, 200);
    assert.ok(obs.data.items.length >= 1);
    const ob = obs.data.items[0];

    const st = await req("/v2/settlements", {
      method: "POST",
      body: {
        items: [{ id: ob.id, amount: 100000, version: ob.version }],
        account: "HDFC Bank",
        reference: `BATCH-${suffix}`,
      },
    });
    assert.equal(st.status, 201);

    // Self-approval must fail (Separation of duties)
    const selfApp = await req(`/v2/settlements/${st.data.id}/decision`, {
      method: "POST",
      body: { decision: "approve", version: 1 },
    });
    assert.equal(selfApp.status, 403);

    // Different user approves
    const otherApp = await req(`/v2/settlements/${st.data.id}/decision`, {
      method: "POST",
      cookie: approverCookie,
      body: { decision: "approve", version: 1 },
    });
    assert.equal(otherApp.status, 202);

    const tr = await req("/v2/events/transfers", {
      method: "POST",
      cookie: approverCookie,
      body: {
        eventId: `tr_${suffix}`,
        transfer: st.data.id,
        reference: `BATCH-${suffix}`,
        amount: 100000,
        result: "success",
      },
    });
    assert.equal(tr.status, 200);
    assert.equal(tr.data.state, "settled");
    assert.ok(tr.data.journalId);

    const jr = await req(`/v2/journals/${tr.data.journalId}`);
    assert.equal(jr.status, 200);
    assert.equal(jr.data.totalDebits, jr.data.totalCredits);
    results.push({ phase: "Phase 11 (Accounting & Finance)", status: "PASS" });

    // Phase 12: Credit Wallet & Vehicle Lookup
    const w1 = await req("/v2/wallets");
    assert.equal(w1.status, 200);
    const v1 = await req("/v2/integrations/vehicle-lookup", {
      method: "POST",
      body: { registration: "KA01AB1234" },
    });
    assert.equal(v1.status, 200);
    assert.equal(v1.data.unitsCharged, 1);
    const v2 = await req("/v2/integrations/vehicle-lookup", {
      method: "POST",
      body: { registration: "KA01AB1234" },
    });
    assert.equal(v2.status, 200);
    assert.equal(v2.data.cached, true);
    assert.equal(v2.data.unitsCharged, 0);
    results.push({ phase: "Phase 12 (Credit Wallet & Lookup)", status: "PASS" });

    // Phase 13: Dashboard & Reports
    const dash = await req("/v2/dashboard");
    assert.equal(dash.status, 200);
    assert.equal(dash.data.kpis.issuedPolicies, 1);
    const rep = await req("/v2/reports?kind=policies");
    assert.equal(rep.status, 200);
    assert.ok(rep.data.rows.length >= 1);
    results.push({ phase: "Phase 13 (Dashboards & Reports)", status: "PASS" });

    console.log("\n=== ADVANCEREX PHASE 1 TO 13 AUDIT RESULTS ===");
    for (const r of results) {
      console.log(`  [PASS] ${r.phase}`);
    }
    console.log("All 13 phases verified end-to-end!\n");
  } finally {
    server.close();
    // Clean up all test records for br_test_<suffix>
    for (const colName of Object.values(COLLECTIONS)) {
      await db.collection(colName).deleteMany({ brokerId }).catch(() => {});
    }
    await db.collection(COLLECTIONS.brokers).deleteMany({ _id: brokerId as unknown as never });
    await db
      .collection(COLLECTIONS.users)
      .deleteMany({ _id: { $in: [adminId, approverId] as unknown as never[] } });
    await db.collection(COLLECTIONS.sessions).deleteMany({ brokerId });
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error("AUDIT FAILED:", err);
  process.exit(1);
});
