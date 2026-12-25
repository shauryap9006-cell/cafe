import { formatTime } from "./time.js";
import { ensureDailyRows } from "./catalog.js";
import { HttpError } from "./validate.js";

export const ORDER_STATUSES = ["confirmed", "baking", "ready", "picked_up", "cancelled"];

export async function getAlternativeSlot(db, pickupDate, afterMinute) {
  const row = await db.get(
    `SELECT slot_minute FROM pickup_slots
     WHERE pickup_date = $1 AND is_closed = 0 AND reserved_count < capacity AND slot_minute > $2
     ORDER BY slot_minute ASC LIMIT 1`,
    [pickupDate, afterMinute],
  );
  return row ? row.slot_minute : null;
}

export async function reserveTableAtomically(db, orderId, data) {
  if (data.fulfillmentType !== "dine_in") return;
  const table = await db.get(
    "SELECT id, label, seats, active FROM cafe_tables WHERE id = $1",
    [data.tableId],
  );
  if (!table || !table.active) {
    throw new HttpError(400, "That table is not available.", {
      table: "Pick an open table on the café floor plan.",
    });
  }
  const partySize = data.partySize || 1;
  if (partySize > table.seats) {
    throw new HttpError(
      400,
      `${table.label} fits up to ${table.seats} guest${table.seats === 1 ? "" : "s"}.`,
      { table: `Choose a larger table for ${partySize} guests.` },
    );
  }
  const blocked = await db.get(
    "SELECT reason FROM table_blocks WHERE table_id = $1 AND pickup_date = $2 AND slot_minute = $3",
    [table.id, data.pickupDate, data.slotMinute],
  );
  if (blocked) {
    throw new HttpError(
      409,
      `${table.label} is held at ${formatTime(data.slotMinute)}. Pick another seat.`,
      { table: `${table.label} is unavailable at ${formatTime(data.slotMinute)}.` },
      "table_taken",
    );
  }
  // ON CONFLICT DO NOTHING avoids aborting the Postgres transaction on concurrent double-booking
  const booked = await db.get(
    `INSERT INTO table_bookings (table_id, pickup_date, slot_minute, order_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (table_id, pickup_date, slot_minute) DO NOTHING
     RETURNING table_id`,
    [table.id, data.pickupDate, data.slotMinute, orderId],
  );
  if (!booked) {
    throw new HttpError(
      409,
      `${table.label} was just booked for ${formatTime(data.slotMinute)}. Pick another seat.`,
      { table: `${table.label} was just booked. Choose another table.` },
      "table_taken",
    );
  }
}

export async function releaseResources(db, order) {
  const items = await db.all(
    "SELECT product_id, qty FROM order_items WHERE order_id = $1",
    [order.id],
  );
  await db.run("DELETE FROM table_bookings WHERE order_id = $1", [order.id]);
  await db.run(
    `UPDATE pickup_slots SET reserved_count = GREATEST(0, reserved_count - 1)
     WHERE pickup_date = $1 AND slot_minute = $2`,
    [order.pickup_date, order.slot_minute],
  );
  for (const it of items) {
    await db.run(
      `UPDATE daily_inventory SET reserved_count = GREATEST(0, reserved_count - $1)
       WHERE product_id = $2 AND pickup_date = $3`,
      [it.qty, it.product_id, order.pickup_date],
    );
  }
}

export async function reserveSlotAtomically(db, pickupDate, slotMinute, { conflictMessage } = {}) {
  const slotCheck = await db.get(
    "SELECT capacity, reserved_count, is_closed FROM pickup_slots WHERE pickup_date = $1 AND slot_minute = $2",
    [pickupDate, slotMinute],
  );
  if (!slotCheck) {
    throw new HttpError(400, "That time slot is not available.", {
      slot: "Pick one of the listed times.",
    });
  }
  const slotRes = await db.run(
    `UPDATE pickup_slots
     SET reserved_count = reserved_count + 1
     WHERE pickup_date = $1 AND slot_minute = $2 AND is_closed = 0 AND reserved_count < capacity`,
    [pickupDate, slotMinute],
  );
  if (slotRes.rowCount === 0) {
    if (conflictMessage) {
      throw new HttpError(409, conflictMessage, { slot: conflictMessage }, "slot_full");
    }
    const next = await getAlternativeSlot(db, pickupDate, slotMinute);
    const msg =
      next != null
        ? `${formatTime(slotMinute)} filled up just now. Next open slot is ${formatTime(next)}.`
        : `${formatTime(slotMinute)} filled up just now. Pick another time.`;
    throw new HttpError(409, msg, { slot: msg }, "slot_full");
  }
}

export async function reserveInventoryLines(db, pickupDate, items, productsMap = {}, { strictLeftMessage = true } = {}) {
  const sorted = [...items].sort((a, b) => a.productId.localeCompare(b.productId));
  for (const line of sorted) {
    const invRes = await db.run(
      `UPDATE daily_inventory
       SET reserved_count = reserved_count + $1
       WHERE product_id = $2 AND pickup_date = $3 AND sold_out = 0 AND reserved_count + $1 <= capacity`,
      [line.qty, line.productId, pickupDate],
    );
    if (invRes.rowCount === 0) {
      if (!strictLeftMessage) {
        throw new HttpError(
          409,
          `${line.name} no longer has enough left to restore this order.`,
          { basket: `${line.name} is unavailable.` },
          "stock_conflict",
        );
      }
      const p = productsMap[line.productId];
      const inv = await db.get(
        "SELECT capacity, reserved_count, sold_out FROM daily_inventory WHERE product_id = $1 AND pickup_date = $2",
        [line.productId, pickupDate],
      );
      const left = !inv || inv.sold_out ? 0 : Math.max(0, inv.capacity - inv.reserved_count);
      const label = p ? p.name : line.name;
      const plural = p ? p.plural : `${line.name.toLowerCase()}s`;
      const msg =
        left === 0
          ? `${label} just sold out for that day.`
          : `Only ${left} ${left === 1 ? label.toLowerCase() : plural} left right now.`;
      throw new HttpError(409, msg, { basket: msg }, "stock_conflict");
    }
  }
}

export async function reserveExistingOrderResources(db, order, settings, products, { slotConflictMessage } = {}) {
  await ensureDailyRows(db, order.pickup_date, products, settings);
  await reserveSlotAtomically(db, order.pickup_date, order.slot_minute, {
    conflictMessage: slotConflictMessage,
  });
  const rows = await db.all(
    `SELECT product_id, product_name_snapshot, qty
     FROM order_items WHERE order_id = $1 ORDER BY product_id ASC`,
    [order.id],
  );
  const items = rows.map((it) => ({
    productId: it.product_id,
    name: it.product_name_snapshot,
    qty: it.qty,
  }));
  await reserveInventoryLines(db, order.pickup_date, items, {}, { strictLeftMessage: false });
  if (order.fulfillment_type === "dine_in" && order.table_id) {
    await reserveTableAtomically(db, order.id, {
      fulfillmentType: "dine_in",
      tableId: order.table_id,
      partySize: order.party_size || 1,
      pickupDate: order.pickup_date,
      slotMinute: order.slot_minute,
    });
  }
}

export async function transitionOrderStatus(db, order, nextStatus, settings, products) {
  if (!ORDER_STATUSES.includes(nextStatus)) {
    throw new HttpError(400, "Invalid order status.");
  }
  if (order.status === nextStatus) return order;

  if (order.status === "cancelled" && nextStatus === "picked_up") {
    throw new HttpError(409, "Restore a cancelled order before marking it picked up.");
  }

  if (nextStatus === "cancelled" && order.status !== "cancelled") {
    await releaseResources(db, order);
  } else if (order.status === "cancelled" && nextStatus !== "cancelled") {
    await reserveExistingOrderResources(db, order, settings, products, {
      slotConflictMessage: "That time slot is closed or full.",
    });
  }

  return db.get(
    "UPDATE orders SET status = $1, updated_at = $2 WHERE id = $3 RETURNING *",
    [nextStatus, new Date().toISOString(), order.id],
  );
}
