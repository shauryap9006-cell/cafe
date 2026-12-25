import crypto from "node:crypto";
import { withTransaction } from "../db.js";
import { generateToken, hashToken, tokensEqual } from "../lib/auth.js";
import {
  BOOKING_WINDOW_DAYS,
  buildEditableUntil,
  ensureDailyRows,
  formatOrderRecord,
  getProducts,
  getSettings,
  validateBasketIssues,
} from "../lib/catalog.js";
import {
  releaseResources,
  reserveExistingOrderResources,
  reserveInventoryLines,
  reserveSlotAtomically,
  reserveTableAtomically,
} from "../lib/reservations.js";
import { getPickupDays, isBeforeCutoff } from "../lib/time.js";
import { HttpError, normalizePhone, readJsonBody, validateOrderInput } from "../lib/validate.js";

async function generateOrderCode(db) {
  for (let i = 0; i < 40; i++) {
    const n = 200 + crypto.randomInt(799);
    if (/14|18|55|88/.test(String(n))) continue;
    const code = String(n);
    if (!(await db.get("SELECT 1 FROM orders WHERE public_code = $1", [code]))) {
      return code;
    }
  }
  for (let i = 0; i < 40; i++) {
    const code = String(1000 + crypto.randomInt(8999));
    if (!(await db.get("SELECT 1 FROM orders WHERE public_code = $1", [code]))) {
      return code;
    }
  }
  return "O" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

function authorizeOrderAccess(orderRow, token, phone) {
  if (token && tokensEqual(token, orderRow.lookup_token_hash)) {
    return true;
  }
  if (phone) {
    const provided = normalizePhone(phone);
    const stored = normalizePhone(orderRow.customer_phone);
    if (provided.length >= 7 && provided === stored) {
      return true;
    }
  }
  return false;
}

function assertPickupDayAllowed(pickupDate, settings, now = new Date()) {
  const allowed = getPickupDays(settings, now, BOOKING_WINDOW_DAYS);
  const match = allowed.find((d) => d.key === pickupDate);
  if (!match) {
    throw new HttpError(400, "That date is closed or past its order cutoff.", {
      day: "Choose an open date before the cutoff.",
    });
  }
  return match;
}

function buildLineSnapshots(basket, productsMap) {
  let totalCents = 0;
  const lineSnapshots = Object.entries(basket)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([productId, qty]) => {
      const p = productsMap[productId];
      const lineTotalCents = p.price * qty;
      totalCents += lineTotalCents;
      return {
        productId,
        name: p.name,
        qty,
        unitPriceCents: p.price,
        lineTotalCents,
      };
    });
  return { totalCents, lineSnapshots };
}

async function insertOrderItems(db, orderId, lineSnapshots) {
  if (!lineSnapshots.length) return;
  const orderIds = lineSnapshots.map(() => orderId);
  const productIds = lineSnapshots.map((l) => l.productId);
  const names = lineSnapshots.map((l) => l.name);
  const qtys = lineSnapshots.map((l) => l.qty);
  const unitPrices = lineSnapshots.map((l) => l.unitPriceCents);
  const lineTotals = lineSnapshots.map((l) => l.lineTotalCents);
  await db.run(
    `INSERT INTO order_items
     (order_id, product_id, product_name_snapshot, qty, unit_price_cents, line_total_cents)
     SELECT order_id, product_id, product_name_snapshot, qty, unit_price_cents, line_total_cents
     FROM UNNEST($1::int[], $2::text[], $3::text[], $4::int[], $5::int[], $6::int[])
     AS t(order_id, product_id, product_name_snapshot, qty, unit_price_cents, line_total_cents)`,
    [orderIds, productIds, names, qtys, unitPrices, lineTotals],
  );
}

export async function handleCreateOrder(db, req) {
  const body = await readJsonBody(req);
  const settings = await getSettings(db);
  const { errors, data } = validateOrderInput(body, settings, { requireAll: true });
  if (Object.keys(errors).length) {
    throw new HttpError(400, "Please check your order details.", errors, "validation");
  }

  if (data.idempotencyKey) {
    const existing = await db.get(
      "SELECT * FROM orders WHERE idempotency_key = $1",
      [data.idempotencyKey],
    );
    if (existing) {
      return {
        status: 200,
        body: {
          order: await formatOrderRecord(db, existing),
          replayed: true,
        },
      };
    }
  }

  assertPickupDayAllowed(data.pickupDate, settings);

  const products = await getProducts(db, { activeOnly: true });
  const productsMap = Object.fromEntries(products.map((p) => [p.id, p]));
  const lookupToken = generateToken();
  const nowIso = new Date().toISOString();

  let created;
  try {
    created = await withTransaction(db, async (tx) => {
      await ensureDailyRows(tx, data.pickupDate, products, settings);

      const issues = await validateBasketIssues(
        data.basket,
        data.pickupDate,
        data.slotMinute,
        productsMap,
        settings,
        tx,
      );
      if (issues.length) {
        throw new HttpError(409, issues[0].text, { basket: issues[0].text }, "stock_conflict");
      }

      await reserveSlotAtomically(tx, data.pickupDate, data.slotMinute);
      const { totalCents, lineSnapshots } = buildLineSnapshots(data.basket, productsMap);
      await reserveInventoryLines(tx, data.pickupDate, lineSnapshots, productsMap);

      const publicCode = await generateOrderCode(tx);
      const editableUntil = buildEditableUntil(data.pickupDate, settings);
      const orderRow = await tx.get(
        `INSERT INTO orders
         (public_code, lookup_token_hash, status, fulfillment_type, table_id, party_size,
          pickup_date, slot_minute, customer_name, customer_phone, customer_email, notes,
          total_cents, payment_status, editable_until, idempotency_key, created_at, updated_at)
         VALUES ($1, $2, 'confirmed', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'pay_at_counter', $13, $14, $15, $16)
         RETURNING *`,
        [
          publicCode,
          hashToken(lookupToken),
          data.fulfillmentType,
          data.tableId,
          data.partySize,
          data.pickupDate,
          data.slotMinute,
          data.customerName,
          data.customerPhone,
          data.customerEmail,
          data.notes,
          totalCents,
          editableUntil,
          data.idempotencyKey,
          nowIso,
          nowIso,
        ],
      );

      await reserveTableAtomically(tx, orderRow.id, data);
      await insertOrderItems(tx, orderRow.id, lineSnapshots);
      return orderRow;
    });
  } catch (err) {
    if (err?.code === "23505" && data.idempotencyKey) {
      const existing = await db.get(
        "SELECT * FROM orders WHERE idempotency_key = $1",
        [data.idempotencyKey],
      );
      if (existing) {
        return {
          status: 200,
          body: {
            order: await formatOrderRecord(db, existing),
            replayed: true,
          },
        };
      }
    }
    throw err;
  }

  return {
    status: 201,
    body: {
      order: await formatOrderRecord(db, created),
      lookupToken,
    },
  };
}

export async function handleGetOrder(db, code, url) {
  const token = url.searchParams.get("token");
  const phone = url.searchParams.get("phone");
  const orderRow = await db.get("SELECT * FROM orders WHERE public_code = $1", [code.toUpperCase()]);
  if (!orderRow) throw new HttpError(404, "Order not found.");
  if (!authorizeOrderAccess(orderRow, token, phone)) {
    throw new HttpError(403, "Include your order token or matching phone number to view this order.");
  }
  return { status: 200, body: { order: await formatOrderRecord(db, orderRow) } };
}

export async function handleLookupOrder(db, req) {
  const body = await readJsonBody(req);
  const code = String(body.code ?? "").trim().toUpperCase();
  const phone = String(body.phone ?? "").trim();
  if (!code || normalizePhone(phone).length < 7) {
    throw new HttpError(400, "Enter your order number and the phone number on the order.");
  }
  const orderRow = await db.get("SELECT * FROM orders WHERE public_code = $1", [code]);
  if (!orderRow || !authorizeOrderAccess(orderRow, null, phone)) {
    throw new HttpError(404, "No matching order found. Check the number and phone.");
  }
  return { status: 200, body: { order: await formatOrderRecord(db, orderRow) } };
}

export async function handleUpdateOrder(db, code, req) {
  const body = await readJsonBody(req);
  const settings = await getSettings(db);
  const existing = await db.get("SELECT * FROM orders WHERE public_code = $1", [code.toUpperCase()]);
  if (!existing) throw new HttpError(404, "Order not found.");
  if (!authorizeOrderAccess(existing, body.token || req.headers["x-order-token"], body.phone)) {
    throw new HttpError(403, "Not authorized to change this order.");
  }
  if (existing.status === "cancelled") {
    throw new HttpError(409, "Cancelled orders must be restored before editing.");
  }
  if (existing.status === "ready" || existing.status === "picked_up") {
    throw new HttpError(409, "This order is already packed and can no longer be changed.");
  }
  if (!isBeforeCutoff(existing.pickup_date, settings)) {
    throw new HttpError(409, "The cutoff for changing this order has passed.");
  }

  const { errors, data } = validateOrderInput(body, settings, { requireAll: true });
  if (Object.keys(errors).length) {
    throw new HttpError(400, "Please check your updated order details.", errors, "validation");
  }
  assertPickupDayAllowed(data.pickupDate, settings);

  const products = await getProducts(db, { activeOnly: true });
  const productsMap = Object.fromEntries(products.map((p) => [p.id, p]));
  const nowIso = new Date().toISOString();

  const updated = await withTransaction(db, async (tx) => {
    const current = await tx.get("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [existing.id]);
    if (current.status === "cancelled" || current.status === "picked_up") {
      throw new HttpError(409, "Order can no longer be updated.");
    }

    await releaseResources(tx, current);
    await ensureDailyRows(tx, data.pickupDate, products, settings);

    const issues = await validateBasketIssues(
      data.basket,
      data.pickupDate,
      data.slotMinute,
      productsMap,
      settings,
      tx,
    );
    if (issues.length) {
      throw new HttpError(409, issues[0].text, { basket: issues[0].text }, "stock_conflict");
    }

    await reserveSlotAtomically(tx, data.pickupDate, data.slotMinute);
    const { totalCents, lineSnapshots } = buildLineSnapshots(data.basket, productsMap);
    await reserveInventoryLines(tx, data.pickupDate, lineSnapshots, productsMap);
    await reserveTableAtomically(tx, existing.id, data);

    await tx.run("DELETE FROM order_items WHERE order_id = $1", [existing.id]);
    await insertOrderItems(tx, existing.id, lineSnapshots);

    return tx.get(
      `UPDATE orders
       SET fulfillment_type = $1, table_id = $2, party_size = $3,
           pickup_date = $4, slot_minute = $5, customer_name = $6, customer_phone = $7,
           customer_email = $8, notes = $9, total_cents = $10, editable_until = $11, updated_at = $12
       WHERE id = $13
       RETURNING *`,
      [
        data.fulfillmentType,
        data.tableId,
        data.partySize,
        data.pickupDate,
        data.slotMinute,
        data.customerName,
        data.customerPhone,
        data.customerEmail,
        data.notes,
        totalCents,
        buildEditableUntil(data.pickupDate, settings),
        nowIso,
        existing.id,
      ],
    );
  });

  return { status: 200, body: { order: await formatOrderRecord(db, updated) } };
}

export async function handleCancelOrder(db, code, req) {
  const body = await readJsonBody(req);
  const settings = await getSettings(db);
  const existing = await db.get("SELECT * FROM orders WHERE public_code = $1", [code.toUpperCase()]);
  if (!existing) throw new HttpError(404, "Order not found.");
  if (!authorizeOrderAccess(existing, body.token || req.headers["x-order-token"], body.phone)) {
    throw new HttpError(403, "Not authorized to cancel this order.");
  }
  if (existing.status === "cancelled") {
    return { status: 200, body: { order: await formatOrderRecord(db, existing) } };
  }
  if (existing.status === "picked_up") {
    throw new HttpError(409, "This order has already been picked up.");
  }
  if (!isBeforeCutoff(existing.pickup_date, settings)) {
    throw new HttpError(409, "The cutoff for cancelling this order has passed.");
  }

  const updated = await withTransaction(db, async (tx) => {
    const current = await tx.get("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [existing.id]);
    if (current.status === "cancelled") return current;
    await releaseResources(tx, current);
    return tx.get(
      "UPDATE orders SET status = 'cancelled', updated_at = $1 WHERE id = $2 RETURNING *",
      [new Date().toISOString(), existing.id],
    );
  });

  return { status: 200, body: { order: await formatOrderRecord(db, updated) } };
}

export async function handleRestoreOrder(db, code, req) {
  const body = await readJsonBody(req);
  const settings = await getSettings(db);
  const existing = await db.get("SELECT * FROM orders WHERE public_code = $1", [code.toUpperCase()]);
  if (!existing) throw new HttpError(404, "Order not found.");
  if (!authorizeOrderAccess(existing, body.token || req.headers["x-order-token"], body.phone)) {
    throw new HttpError(403, "Not authorized to restore this order.");
  }
  if (existing.status !== "cancelled") {
    return { status: 200, body: { order: await formatOrderRecord(db, existing) } };
  }
  if (!isBeforeCutoff(existing.pickup_date, settings)) {
    throw new HttpError(409, "The cutoff for restoring this order has passed.");
  }

  const products = await getProducts(db, { activeOnly: true });
  const updated = await withTransaction(db, async (tx) => {
    const current = await tx.get("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [existing.id]);
    if (current.status !== "cancelled") return current;
    await reserveExistingOrderResources(tx, current, settings, products, {
      slotConflictMessage: "That time slot has filled up since you cancelled.",
    });
    return tx.get(
      "UPDATE orders SET status = 'confirmed', updated_at = $1 WHERE id = $2 RETURNING *",
      [new Date().toISOString(), existing.id],
    );
  });

  return { status: 200, body: { order: await formatOrderRecord(db, updated) } };
}
