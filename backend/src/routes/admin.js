import { withTransaction } from "../db.js";
import {
  createSession,
  destroySession,
  getAuthenticatedAdmin,
  getClearSessionCookie,
  getSessionCookie,
  verifyPassword,
} from "../lib/auth.js";
import {
  BOOKING_WINDOW_DAYS,
  ensureDailyRows,
  formatOrderRecord,
  formatOrdersBatch,
  getProducts,
  getSettings,
  getTables,
} from "../lib/catalog.js";
import { transitionOrderStatus } from "../lib/reservations.js";
import { getNowInZone, getPickupDays, isValidDateKey, safeTimeZone } from "../lib/time.js";
import { HttpError, readJsonBody } from "../lib/validate.js";

async function requireAdmin(db, req) {
  const user = await getAuthenticatedAdmin(db, req);
  if (!user) throw new HttpError(401, "Sign in required.");
  return user;
}

export async function handleAdminLogin(db, req) {
  const body = await readJsonBody(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!email || !password) {
    throw new HttpError(400, "Email and password are required.");
  }
  const user = await db.get("SELECT * FROM admin_users WHERE email = $1", [email]);
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new HttpError(401, "Invalid email or password.");
  }
  const session = await createSession(db, user.id);
  return {
    status: 200,
    headers: { "Set-Cookie": getSessionCookie(session.token) },
    body: {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    },
  };
}

export async function handleAdminLogout(db, req) {
  const user = await getAuthenticatedAdmin(db, req);
  if (user) await destroySession(db, user.tokenHash);
  return {
    status: 200,
    headers: { "Set-Cookie": getClearSessionCookie() },
    body: { ok: true },
  };
}

export async function handleAdminMe(db, req) {
  const user = await getAuthenticatedAdmin(db, req);
  if (!user) return { status: 200, body: { user: null } };
  return {
    status: 200,
    body: { user: { id: user.id, email: user.email, name: user.name, role: user.role } },
  };
}

export async function handleAdminOverview(db, req, url) {
  const user = await requireAdmin(db, req);
  const settings = await getSettings(db);
  const now = getNowInZone(settings.timezone);
  const days = getPickupDays(settings, new Date(), BOOKING_WINDOW_DAYS);
  const requested = url.searchParams.get("date");
  const showAll = requested === "all";
  if (requested && !showAll && !isValidDateKey(requested)) {
    throw new HttpError(400, "Invalid date.");
  }
  const date = !showAll && requested ? requested : days[0]?.key || now.dateKey;
  const products = await getProducts(db, { activeOnly: false });
  await ensureDailyRows(db, date, products.filter((p) => p.active), settings);

  const [orderRows, invRows, slotRows, tables, bookingRows, blockRows] = await Promise.all([
    showAll
      ? db.all(
          `SELECT * FROM orders
           ORDER BY pickup_date ASC, slot_minute ASC, created_at DESC`,
        )
      : db.all(
          `SELECT * FROM orders
           WHERE pickup_date = $1
           ORDER BY slot_minute ASC, created_at ASC`,
          [date],
        ),
    db.all(
      `SELECT product_id, capacity, reserved_count, sold_out
       FROM daily_inventory WHERE pickup_date = $1 ORDER BY product_id ASC`,
      [date],
    ),
    db.all(
      `SELECT slot_minute, capacity, reserved_count, is_closed
       FROM pickup_slots WHERE pickup_date = $1 ORDER BY slot_minute ASC`,
      [date],
    ),
    getTables(db, { activeOnly: false }),
    db.all(
      `SELECT tb.table_id, tb.slot_minute, o.public_code, o.customer_name, o.party_size
       FROM table_bookings tb
       JOIN orders o ON o.id = tb.order_id
       WHERE tb.pickup_date = $1`,
      [date],
    ),
    db.all(
      `SELECT table_id, slot_minute, reason
       FROM table_blocks WHERE pickup_date = $1`,
      [date],
    ),
  ]);

  const orders = await formatOrdersBatch(db, orderRows);

  const prepMap = {};
  let activeOrderCount = 0;
  let revenueCents = 0;
  for (const o of orders) {
    if (o.cancelled) continue;
    activeOrderCount++;
    revenueCents += o.totalCents;
    for (const it of o.items) {
      prepMap[it.productId] = (prepMap[it.productId] ?? 0) + it.qty;
    }
  }

  const inventory = invRows.map((r) => ({
    productId: r.product_id,
    capacity: r.capacity,
    reserved: r.reserved_count,
    soldOut: Boolean(r.sold_out),
    remaining: r.sold_out ? 0 : Math.max(0, r.capacity - r.reserved_count),
  }));

  const slots = slotRows.map((r) => ({
    minute: r.slot_minute,
    capacity: r.capacity,
    reserved: r.reserved_count,
    closed: Boolean(r.is_closed),
  }));

  const tableBookingsBySlot = {};
  for (const b of bookingRows) {
    (tableBookingsBySlot[b.slot_minute] ||= {})[b.table_id] = {
      orderNo: b.public_code,
      name: b.customer_name,
      partySize: b.party_size,
    };
  }
  const tableBlocksBySlot = {};
  for (const bl of blockRows) {
    (tableBlocksBySlot[bl.slot_minute] ||= {})[bl.table_id] = bl.reason;
  }

  const dineInCount = orders.filter((o) => !o.cancelled && o.fulfillmentType === "dine_in").length;
  const takeawayCount = activeOrderCount - dineInCount;

  return {
    status: 200,
    body: {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      date: showAll ? "all" : date,
      inventoryDate: date,
      days,
      summary: {
        activeOrderCount,
        dineInCount,
        takeawayCount,
        cancelledCount: orders.length - activeOrderCount,
        revenueCents,
      },
      prepTotals: prepMap,
      orders,
      inventory,
      slots,
      tables,
      tableBookingsBySlot,
      tableBlocksBySlot,
      products,
      settings,
    },
  };
}

export async function handleAdminOrderStatus(db, req, code) {
  await requireAdmin(db, req);
  const body = await readJsonBody(req);
  const settings = await getSettings(db);
  const products = await getProducts(db, { activeOnly: true });

  const updated = await withTransaction(db, async (tx) => {
    const order = await tx.get("SELECT * FROM orders WHERE public_code = $1 FOR UPDATE", [code.toUpperCase()]);
    if (!order) throw new HttpError(404, "Order not found.");
    return transitionOrderStatus(tx, order, body.status, settings, products);
  });

  return { status: 200, body: { order: await formatOrderRecord(db, updated) } };
}

export async function handleAdminInventoryUpdate(db, req) {
  await requireAdmin(db, req);
  const body = await readJsonBody(req);
  const { productId, pickupDate, capacity, soldOut } = body;
  if (!isValidDateKey(pickupDate) || typeof productId !== "string") {
    throw new HttpError(400, "Valid productId and pickupDate are required.");
  }
  const prod = await db.get("SELECT id, tray FROM products WHERE id = $1", [productId]);
  if (!prod) throw new HttpError(404, "Product not found.");

  const current = await db.get(
    "SELECT capacity, reserved_count, sold_out FROM daily_inventory WHERE product_id = $1 AND pickup_date = $2",
    [productId, pickupDate],
  );
  const nextCap =
    capacity !== undefined ? Math.max(0, Math.min(500, Number(capacity) | 0)) : current?.capacity ?? prod.tray;
  const nextSoldOut = soldOut !== undefined ? (soldOut ? 1 : 0) : current?.sold_out ?? 0;

  await db.run(
    `INSERT INTO daily_inventory (product_id, pickup_date, capacity, reserved_count, sold_out)
     VALUES ($1, $2, $3, 0, $4)
     ON CONFLICT (product_id, pickup_date) DO UPDATE SET capacity = excluded.capacity, sold_out = excluded.sold_out`,
    [productId, pickupDate, nextCap, nextSoldOut],
  );

  return {
    status: 200,
    body: {
      productId,
      pickupDate,
      capacity: nextCap,
      soldOut: Boolean(nextSoldOut),
      reserved: current?.reserved_count ?? 0,
    },
  };
}

export async function handleAdminSlotUpdate(db, req) {
  await requireAdmin(db, req);
  const body = await readJsonBody(req);
  const { pickupDate, slotMinute, capacity, closed } = body;
  if (!isValidDateKey(pickupDate) || !Number.isInteger(slotMinute)) {
    throw new HttpError(400, "Valid pickupDate and slotMinute are required.");
  }
  const current = await db.get(
    "SELECT capacity, reserved_count, is_closed FROM pickup_slots WHERE pickup_date = $1 AND slot_minute = $2",
    [pickupDate, slotMinute],
  );
  const settings = await getSettings(db);
  const nextCap =
    capacity !== undefined
      ? Math.max(0, Math.min(200, Number(capacity) | 0))
      : current?.capacity ?? settings.default_slot_capacity;
  const nextClosed = closed !== undefined ? (closed ? 1 : 0) : current?.is_closed ?? 0;

  await db.run(
    `INSERT INTO pickup_slots (pickup_date, slot_minute, capacity, reserved_count, is_closed)
     VALUES ($1, $2, $3, 0, $4)
     ON CONFLICT (pickup_date, slot_minute) DO UPDATE SET capacity = excluded.capacity, is_closed = excluded.is_closed`,
    [pickupDate, slotMinute, nextCap, nextClosed],
  );

  return {
    status: 200,
    body: {
      pickupDate,
      slotMinute,
      capacity: nextCap,
      closed: Boolean(nextClosed),
      reserved: current?.reserved_count ?? 0,
    },
  };
}

export async function handleAdminProductUpdate(db, req, productId) {
  await requireAdmin(db, req);
  const body = await readJsonBody(req);
  const prod = await db.get("SELECT * FROM products WHERE id = $1", [productId]);
  if (!prod) throw new HttpError(404, "Product not found.");

  const priceCents =
    body.price !== undefined ? Math.max(0, Math.round(Number(body.price))) : prod.price_cents;
  const tray =
    body.tray !== undefined ? Math.max(0, Math.min(500, Number(body.tray) | 0)) : prod.tray;
  const active = body.active !== undefined ? (body.active ? 1 : 0) : prod.active;
  const name = body.name !== undefined ? String(body.name).trim().slice(0, 80) || prod.name : prod.name;
  const about = body.about !== undefined ? String(body.about).trim().slice(0, 240) : prod.about;

  await db.run(
    "UPDATE products SET name = $1, price_cents = $2, tray = $3, active = $4, about = $5 WHERE id = $6",
    [name, priceCents, tray, active, about, productId],
  );

  return {
    status: 200,
    body: { ok: true, id: productId },
  };
}

export async function handleAdminSettingsUpdate(db, req) {
  await requireAdmin(db, req);
  const body = await readJsonBody(req);
  const cur = await getSettings(db);

  const name = body.name !== undefined ? String(body.name).trim().slice(0, 80) || cur.name : cur.name;
  const tagline = body.tagline !== undefined ? String(body.tagline).trim().slice(0, 180) : cur.tagline;
  const street = body.street !== undefined ? String(body.street).trim().slice(0, 160) : cur.street;
  const phone = body.phone !== undefined ? String(body.phone).trim().slice(0, 40) : cur.phone;
  const email = body.email !== undefined ? String(body.email).trim().slice(0, 100) : cur.email;
  const timezone = body.timezone !== undefined ? safeTimeZone(String(body.timezone)) : cur.timezone;
  const currency = body.currency !== undefined ? String(body.currency).toUpperCase().slice(0, 3) : cur.currency;
  const kitchenNote =
    body.kitchen !== undefined ? String(body.kitchen).trim().slice(0, 240) : cur.kitchen_note;
  const cutoffMin =
    body.cutoff !== undefined ? Math.max(0, Math.min(1439, Number(body.cutoff) | 0)) : cur.cutoff_min;
  const holidayDates = Array.isArray(body.holidays)
    ? body.holidays.filter((d) => isValidDateKey(d))
    : cur.holiday_dates;

  await db.run(
    `UPDATE shop_settings
     SET name = $1, tagline = $2, street = $3, phone = $4, email = $5, timezone = $6,
         currency = $7, cutoff_min = $8, holiday_dates_json = $9, kitchen_note = $10, updated_at = $11
     WHERE id = 1`,
    [
      name,
      tagline,
      street,
      phone,
      email,
      timezone,
      currency,
      cutoffMin,
      JSON.stringify(holidayDates),
      kitchenNote,
      new Date().toISOString(),
    ],
  );

  return { status: 200, body: { settings: await getSettings(db) } };
}

export async function handleAdminTableBlock(db, req) {
  await requireAdmin(db, req);
  const body = await readJsonBody(req);
  const { tableId, pickupDate, slotMinute, blocked, reason } = body;
  if (!tableId || !isValidDateKey(pickupDate) || !Number.isInteger(slotMinute)) {
    throw new HttpError(400, "Valid tableId, pickupDate, and slotMinute are required.");
  }
  const table = await db.get("SELECT id, label FROM cafe_tables WHERE id = $1", [tableId]);
  if (!table) throw new HttpError(404, "Table not found.");

  if (blocked) {
    await db.run(
      `INSERT INTO table_blocks (table_id, pickup_date, slot_minute, reason)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (table_id, pickup_date, slot_minute) DO UPDATE SET reason = excluded.reason`,
      [tableId, pickupDate, slotMinute, String(reason || "Held by baker").slice(0, 80)],
    );
  } else {
    await db.run(
      "DELETE FROM table_blocks WHERE table_id = $1 AND pickup_date = $2 AND slot_minute = $3",
      [tableId, pickupDate, slotMinute],
    );
  }
  return { status: 200, body: { ok: true, tableId, pickupDate, slotMinute, blocked: Boolean(blocked) } };
}
