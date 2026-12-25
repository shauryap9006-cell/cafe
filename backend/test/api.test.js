import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { createAppServer } from "../src/server.js";

async function startTestServer() {
  const db = openDatabase(":memory:");
  seedDatabase(db, {
    adminEmail: "admin@test.local",
    adminPassword: "test-password-123",
    quiet: true,
  });
  const server = createAppServer({ db, quiet: true });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    db,
    server,
    baseUrl,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

async function jsonFetch(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
  const data = await res.json();
  return { status: res.status, headers: res.headers, data };
}

test("menu endpoint returns seeded catalog and live availability", async () => {
  const ctx = await startTestServer();
  try {
    const { status, data } = await jsonFetch(`${ctx.baseUrl}/api/menu`);
    assert.equal(status, 200);
    assert.equal(data.products.length, 15);
    assert.equal(data.days.length, 6);
    assert.ok(data.availability[data.days[0].key].products.country);
  } finally {
    await ctx.close();
  }
});

test("order creation, idempotency, lookup, edit, cancel, and restore flow", async () => {
  const ctx = await startTestServer();
  try {
    const menu = (await jsonFetch(`${ctx.baseUrl}/api/menu`)).data;
    const day = menu.days[0].key;
    const slot = 660; // 11:00 AM — after all bread/pastry out times
    const initialCountry = menu.availability[day].products.country.remaining;

    const payload = {
      pickupDate: day,
      slotMinute: slot,
      name: "Maya Patel",
      phone: "555-234-8910",
      email: "maya@example.com",
      notes: "Slice the loaf if possible",
      basket: { country: 2, baguette: 1 },
      idempotencyKey: "req-test-1",
    };

    const created = await jsonFetch(`${ctx.baseUrl}/api/orders`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.order.totalCents, 950 * 2 + 425);
    assert.ok(created.data.lookupToken);

    const code = created.data.order.no;
    const token = created.data.lookupToken;

    // Idempotent replay returns same order without double-reserving
    const replay = await jsonFetch(`${ctx.baseUrl}/api/orders`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.data.order.no, code);

    const afterCreate = (await jsonFetch(`${ctx.baseUrl}/api/menu?date=${day}`)).data;
    assert.equal(afterCreate.availability[day].products.country.remaining, initialCountry - 2);

    // Lookup rejects missing credentials and accepts code + phone
    const denied = await jsonFetch(`${ctx.baseUrl}/api/orders/${code}`);
    assert.equal(denied.status, 403);
    const lookup = await jsonFetch(`${ctx.baseUrl}/api/orders/lookup`, {
      method: "POST",
      body: JSON.stringify({ code, phone: "5552348910" }),
    });
    assert.equal(lookup.status, 200);
    assert.equal(lookup.data.order.name, "Maya Patel");

    // Edit reduces country loaves from 2 -> 1 and releases 1 loaf
    const updated = await jsonFetch(`${ctx.baseUrl}/api/orders/${code}`, {
      method: "PATCH",
      body: JSON.stringify({
        token,
        pickupDate: day,
        slotMinute: 690,
        name: "Maya Patel",
        phone: "555-234-8910",
        basket: { country: 1 },
      }),
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.order.totalCents, 950);
    const afterEdit = (await jsonFetch(`${ctx.baseUrl}/api/menu?date=${day}`)).data;
    assert.equal(afterEdit.availability[day].products.country.remaining, initialCountry - 1);

    // Cancel restores stock
    const cancelled = await jsonFetch(`${ctx.baseUrl}/api/orders/${code}/cancel`, {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.order.cancelled, true);
    const afterCancel = (await jsonFetch(`${ctx.baseUrl}/api/menu?date=${day}`)).data;
    assert.equal(afterCancel.availability[day].products.country.remaining, initialCountry);

    // Restore re-reserves stock
    const restored = await jsonFetch(`${ctx.baseUrl}/api/orders/${code}/restore`, {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.data.order.cancelled, false);
    const afterRestore = (await jsonFetch(`${ctx.baseUrl}/api/menu?date=${day}`)).data;
    assert.equal(afterRestore.availability[day].products.country.remaining, initialCountry - 1);
  } finally {
    await ctx.close();
  }
});

test("atomic reservation prevents overselling inventory and pickup slots", async () => {
  const ctx = await startTestServer();
  try {
    const menu = (await jsonFetch(`${ctx.baseUrl}/api/menu`)).data;
    const day = menu.days[0].key;

    // Limit country loaves to 3 via DB for crisp oversell test
    ctx.db
      .prepare("UPDATE daily_inventory SET capacity = 3, reserved_count = 0 WHERE product_id = 'country' AND pickup_date = ?")
      .run(day);

    const results = await Promise.all([
      jsonFetch(`${ctx.baseUrl}/api/orders`, {
        method: "POST",
        body: JSON.stringify({ pickupDate: day, slotMinute: 660, name: "A", phone: "555-111-1111", basket: { country: 2 } }),
      }),
      jsonFetch(`${ctx.baseUrl}/api/orders`, {
        method: "POST",
        body: JSON.stringify({ pickupDate: day, slotMinute: 660, name: "B", phone: "555-222-2222", basket: { country: 2 } }),
      }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 409]);

    const after = (await jsonFetch(`${ctx.baseUrl}/api/menu?date=${day}`)).data;
    assert.equal(after.availability[day].products.country.remaining, 1);
  } finally {
    await ctx.close();
  }
});

test("admin login, overview, prep totals, sold-out override, and status workflow", async () => {
  const ctx = await startTestServer();
  try {
    const unauth = await jsonFetch(`${ctx.baseUrl}/api/admin/overview`);
    assert.equal(unauth.status, 401);

    const login = await jsonFetch(`${ctx.baseUrl}/api/admin/login`, {
      method: "POST",
      body: JSON.stringify({ email: "admin@test.local", password: "test-password-123" }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie").split(";")[0];

    const menu = (await jsonFetch(`${ctx.baseUrl}/api/menu`)).data;
    const day = menu.days[0].key;
    const created = await jsonFetch(`${ctx.baseUrl}/api/orders`, {
      method: "POST",
      body: JSON.stringify({ pickupDate: day, slotMinute: 660, name: "Sam Lee", phone: "555-333-4444", basket: { croissant: 3 } }),
    });
    assert.equal(created.status, 201);

    const overviewAll = await jsonFetch(`${ctx.baseUrl}/api/admin/overview?date=all`, {
      headers: { Cookie: cookie },
    });
    assert.equal(overviewAll.status, 200);
    assert.equal(overviewAll.data.date, "all");
    assert.equal(overviewAll.data.orders.length, 1);

    const overview = await jsonFetch(`${ctx.baseUrl}/api/admin/overview?date=${day}`, {
      headers: { Cookie: cookie },
    });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.prepTotals.croissant, 3);
    assert.equal(overview.data.summary.activeOrderCount, 1);

    const markReady = await jsonFetch(`${ctx.baseUrl}/api/admin/orders/${created.data.order.no}/status`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ status: "ready" }),
    });
    assert.equal(markReady.status, 200);
    assert.equal(markReady.data.order.status, "ready");

    const toggleSoldOut = await jsonFetch(`${ctx.baseUrl}/api/admin/inventory`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ productId: "croissant", pickupDate: day, soldOut: true }),
    });
    assert.equal(toggleSoldOut.status, 200);
    const afterMenu = (await jsonFetch(`${ctx.baseUrl}/api/menu?date=${day}`)).data;
    assert.equal(afterMenu.availability[day].products.croissant.remaining, 0);
  } finally {
    await ctx.close();
  }
});

test("dine-in seating prevents double-booking, enforces capacity, frees on cancel, and supports admin block", async () => {
  const ctx = await startTestServer();
  try {
    const menu = (await jsonFetch(`${ctx.baseUrl}/api/menu`)).data;
    const day = menu.days[0].key;
    assert.equal(menu.tables.length, 14);

    // Reject party too big for 2-seat window table
    const tooBig = await jsonFetch(`${ctx.baseUrl}/api/orders`, {
      method: "POST",
      body: JSON.stringify({
        fulfillmentType: "dine_in",
        tableId: "W1",
        partySize: 4,
        pickupDate: day,
        slotMinute: 660,
        name: "Big Group",
        phone: "555-777-8888",
        basket: { baguette: 1 },
      }),
    });
    assert.equal(tooBig.status, 400);

    // Two simultaneous requests for W1 at the exact same slot: exactly one succeeds (201) and one gets 409
    const race = await Promise.all([
      jsonFetch(`${ctx.baseUrl}/api/orders`, {
        method: "POST",
        body: JSON.stringify({
          fulfillmentType: "dine_in",
          tableId: "W1",
          partySize: 2,
          pickupDate: day,
          slotMinute: 660,
          name: "First Guest",
          phone: "555-101-2020",
          basket: { croissant: 1 },
        }),
      }),
      jsonFetch(`${ctx.baseUrl}/api/orders`, {
        method: "POST",
        body: JSON.stringify({
          fulfillmentType: "dine_in",
          tableId: "W1",
          partySize: 2,
          pickupDate: day,
          slotMinute: 660,
          name: "Second Guest",
          phone: "555-303-4040",
          basket: { croissant: 1 },
        }),
      }),
    ]);
    assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
    const winner = race.find((r) => r.status === 201).data;
    assert.equal(winner.order.tableLabel, "Window 1");

    // Verify menu marks W1 booked
    const midMenu = (await jsonFetch(`${ctx.baseUrl}/api/menu?date=${day}`)).data;
    assert.ok(midMenu.availability[day].bookedTables[660].includes("W1"));

    // Cancel frees W1
    const cancelRes = await jsonFetch(`${ctx.baseUrl}/api/orders/${winner.order.no}/cancel`, {
      method: "POST",
      body: JSON.stringify({ token: winner.lookupToken }),
    });
    assert.equal(cancelRes.status, 200);
    const afterCancel = (await jsonFetch(`${ctx.baseUrl}/api/menu?date=${day}`)).data;
    assert.ok(!(afterCancel.availability[day].bookedTables[660] || []).includes("W1"));

    // Admin hold blocks G2 library 8-seat table
    const login = await jsonFetch(`${ctx.baseUrl}/api/admin/login`, {
      method: "POST",
      body: JSON.stringify({ email: "admin@test.local", password: "test-password-123" }),
    });
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const blk = await jsonFetch(`${ctx.baseUrl}/api/admin/tables/block`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ tableId: "G2", pickupDate: day, slotMinute: 660, blocked: true, reason: "Private tasting" }),
    });
    assert.equal(blk.status, 200);
    const blockedTry = await jsonFetch(`${ctx.baseUrl}/api/orders`, {
      method: "POST",
      body: JSON.stringify({
        fulfillmentType: "dine_in",
        tableId: "G2",
        partySize: 6,
        pickupDate: day,
        slotMinute: 660,
        name: "Third Group",
        phone: "555-909-0101",
        basket: { country: 1 },
      }),
    });
    assert.equal(blockedTry.status, 409);
  } finally {
    await ctx.close();
  }
});

test("admin restore enforces stock, slot, table-block, and status transition guards", async () => {
  const ctx = await startTestServer();
  try {
    const login = await jsonFetch(`${ctx.baseUrl}/api/admin/login`, {
      method: "POST",
      body: JSON.stringify({ email: "admin@test.local", password: "test-password-123" }),
    });
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const menu = (await jsonFetch(`${ctx.baseUrl}/api/menu`)).data;
    const day = menu.days[0].key;

    // Create dine-in order on T1
    const created = await jsonFetch(`${ctx.baseUrl}/api/orders`, {
      method: "POST",
      body: JSON.stringify({
        fulfillmentType: "dine_in",
        tableId: "T1",
        partySize: 2,
        pickupDate: day,
        slotMinute: 660,
        name: "Restore Test",
        phone: "555-888-9999",
        basket: { baguette: 1 },
      }),
    });
    assert.equal(created.status, 201);
    const code = created.data.order.no;

    // Cancel via admin
    const cancelled = await jsonFetch(`${ctx.baseUrl}/api/admin/orders/${code}/status`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ status: "cancelled" }),
    });
    assert.equal(cancelled.status, 200);

    // Direct cancelled -> picked_up rejected
    const skip = await jsonFetch(`${ctx.baseUrl}/api/admin/orders/${code}/status`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ status: "picked_up" }),
    });
    assert.equal(skip.status, 409);

    // Block sold-out restore
    await jsonFetch(`${ctx.baseUrl}/api/admin/inventory`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ productId: "baguette", pickupDate: day, soldOut: true }),
    });
    const soldOutRestore = await jsonFetch(`${ctx.baseUrl}/api/admin/orders/${code}/status`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ status: "confirmed" }),
    });
    assert.equal(soldOutRestore.status, 409);
    await jsonFetch(`${ctx.baseUrl}/api/admin/inventory`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ productId: "baguette", pickupDate: day, soldOut: false }),
    });

    // Block closed-slot restore
    await jsonFetch(`${ctx.baseUrl}/api/admin/slots`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ pickupDate: day, slotMinute: 660, closed: true }),
    });
    const closedSlotRestore = await jsonFetch(`${ctx.baseUrl}/api/admin/orders/${code}/status`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ status: "confirmed" }),
    });
    assert.equal(closedSlotRestore.status, 409);
    await jsonFetch(`${ctx.baseUrl}/api/admin/slots`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ pickupDate: day, slotMinute: 660, closed: false }),
    });

    // Block held-table restore
    await jsonFetch(`${ctx.baseUrl}/api/admin/tables/block`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ tableId: "T1", pickupDate: day, slotMinute: 660, blocked: true, reason: "Repair" }),
    });
    const heldTableRestore = await jsonFetch(`${ctx.baseUrl}/api/admin/orders/${code}/status`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ status: "confirmed" }),
    });
    assert.equal(heldTableRestore.status, 409);
    await jsonFetch(`${ctx.baseUrl}/api/admin/tables/block`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ tableId: "T1", pickupDate: day, slotMinute: 660, blocked: false }),
    });

    // Clean restore succeeds once guards pass
    const okRestore = await jsonFetch(`${ctx.baseUrl}/api/admin/orders/${code}/status`, {
      method: "PATCH",
      headers: { Cookie: cookie },
      body: JSON.stringify({ status: "confirmed" }),
    });
    assert.equal(okRestore.status, 200);
    assert.equal(okRestore.data.order.status, "confirmed");
  } finally {
    await ctx.close();
  }
});

test("rejects unknown fulfillmentType, dates outside booking window, and sets security headers", async () => {
  const ctx = await startTestServer();
  try {
    const menu = (await jsonFetch(`${ctx.baseUrl}/api/menu`)).data;
    const day = menu.days[0].key;

    const badFulfill = await jsonFetch(`${ctx.baseUrl}/api/orders`, {
      method: "POST",
      body: JSON.stringify({
        fulfillmentType: "delivery",
        pickupDate: day,
        slotMinute: 660,
        name: "Bad Mode",
        phone: "555-444-5555",
        basket: { baguette: 1 },
      }),
    });
    assert.equal(badFulfill.status, 400);

    const farFuture = "2099-01-10";
    const badDay = await jsonFetch(`${ctx.baseUrl}/api/orders`, {
      method: "POST",
      body: JSON.stringify({
        pickupDate: farFuture,
        slotMinute: 660,
        name: "Far Date",
        phone: "555-444-5555",
        basket: { baguette: 1 },
      }),
    });
    assert.equal(badDay.status, 400);

    const health = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(health.headers.get("x-frame-options"), "DENY");
    assert.equal(health.headers.get("referrer-policy"), "same-origin");
    assert.ok(health.headers.get("content-security-policy"));

    const page = await fetch(`${ctx.baseUrl}/`);
    assert.equal(page.status, 200);
    assert.equal(page.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.ok(page.headers.get("content-security-policy").includes("default-src 'self'"));
    assert.ok(!page.headers.get("content-security-policy").includes("cdn.jsdelivr.net"));
  } finally {
    await ctx.close();
  }
});
