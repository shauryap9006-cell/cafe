import { formatTime } from "./time.js";
import { ensureDailyRows } from "./catalog.js";
import { HttpError } from "./validate.js";

export const ORDER_STATUSES = ["confirmed", "baking", "ready", "picked_up", "cancelled"];

export function getAlternativeSlot(db, pickupDate, afterMinute) {
  const row = db
    .prepare(
      `SELECT slot_minute FROM pickup_slots
       WHERE pickup_date = ? AND is_closed = 0 AND reserved_count < capacity AND slot_minute > ?
       ORDER BY slot_minute ASC LIMIT 1`,
    )
    .get(pickupDate, afterMinute);
  return row ? row.slot_minute : null;
}

export function reserveTableAtomically(db, orderId, data) {
  if (data.fulfillmentType !== "dine_in") return;
  const table = db
    .prepare("SELECT id, label, seats, active FROM cafe_tables WHERE id = ?")
    .get(data.tableId);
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
  const blocked = db
    .prepare("SELECT reason FROM table_blocks WHERE table_id = ? AND pickup_date = ? AND slot_minute = ?")
    .get(table.id, data.pickupDate, data.slotMinute);
  if (blocked) {
    throw new HttpError(
      409,
      `${table.label} is held at ${formatTime(data.slotMinute)}. Pick another seat.`,
      { table: `${table.label} is unavailable at ${formatTime(data.slotMinute)}.` },
      "table_taken",
    );
  }
  try {
    db.prepare(
      `INSERT INTO table_bookings (table_id, pickup_date, slot_minute, order_id)
       VALUES (?, ?, ?, ?)`,
    ).run(table.id, data.pickupDate, data.slotMinute, orderId);
  } catch {
    throw new HttpError(
      409,
      `${table.label} was just booked for ${formatTime(data.slotMinute)}. Pick another seat.`,
      { table: `${table.label} was just booked. Choose another table.` },
      "table_taken",
    );
  }
}

export function releaseResources(db, order) {
  const items = db
    .prepare("SELECT product_id, qty FROM order_items WHERE order_id = ?")
    .all(order.id);
  db.prepare("DELETE FROM table_bookings WHERE order_id = ?").run(order.id);
  db.prepare(
    `UPDATE pickup_slots SET reserved_count = MAX(0, reserved_count - 1)
     WHERE pickup_date = ? AND slot_minute = ?`,
  ).run(order.pickup_date, order.slot_minute);
  const releaseInv = db.prepare(
    `UPDATE daily_inventory SET reserved_count = MAX(0, reserved_count - ?)
     WHERE product_id = ? AND pickup_date = ?`,
  );
  for (const it of items) {
    releaseInv.run(it.qty, it.product_id, order.pickup_date);
  }
}

export function reserveSlotAtomically(db, pickupDate, slotMinute, { conflictMessage } = {}) {
  const slotCheck = db
    .prepare("SELECT capacity, reserved_count, is_closed FROM pickup_slots WHERE pickup_date = ? AND slot_minute = ?")
    .get(pickupDate, slotMinute);
  if (!slotCheck) {
    throw new HttpError(400, "That time slot is not available.", {
      slot: "Pick one of the listed times.",
    });
  }
  const slotRes = db
    .prepare(
      `UPDATE pickup_slots
       SET reserved_count = reserved_count + 1
       WHERE pickup_date = ? AND slot_minute = ? AND is_closed = 0 AND reserved_count < capacity`,
    )
    .run(pickupDate, slotMinute);
  if (slotRes.changes === 0) {
    if (conflictMessage) {
      throw new HttpError(409, conflictMessage, { slot: conflictMessage }, "slot_full");
    }
    const next = getAlternativeSlot(db, pickupDate, slotMinute);
    const msg =
      next != null
        ? `${formatTime(slotMinute)} filled up just now. Next open slot is ${formatTime(next)}.`
        : `${formatTime(slotMinute)} filled up just now. Pick another time.`;
    throw new HttpError(409, msg, { slot: msg }, "slot_full");
  }
}

export function reserveInventoryLines(db, pickupDate, items, productsMap = {}, { strictLeftMessage = true } = {}) {
  const sorted = [...items].sort((a, b) => a.productId.localeCompare(b.productId));
  const reserveInv = db.prepare(
    `UPDATE daily_inventory
     SET reserved_count = reserved_count + ?
     WHERE product_id = ? AND pickup_date = ? AND sold_out = 0 AND reserved_count + ? <= capacity`,
  );
  for (const line of sorted) {
    const invRes = reserveInv.run(line.qty, line.productId, pickupDate, line.qty);
    if (invRes.changes === 0) {
      if (!strictLeftMessage) {
        throw new HttpError(
          409,
          `${line.name} no longer has enough left to restore this order.`,
          { basket: `${line.name} is unavailable.` },
          "stock_conflict",
        );
      }
      const p = productsMap[line.productId];
      const inv = db
        .prepare("SELECT capacity, reserved_count, sold_out FROM daily_inventory WHERE product_id = ? AND pickup_date = ?")
        .get(line.productId, pickupDate);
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

export function reserveExistingOrderResources(db, order, settings, products, { slotConflictMessage } = {}) {
  ensureDailyRows(db, order.pickup_date, products, settings);
  reserveSlotAtomically(db, order.pickup_date, order.slot_minute, {
    conflictMessage: slotConflictMessage,
  });
  const items = db
    .prepare(
      `SELECT product_id, product_name_snapshot, qty
       FROM order_items WHERE order_id = ? ORDER BY product_id ASC`,
    )
    .all(order.id)
    .map((it) => ({
      productId: it.product_id,
      name: it.product_name_snapshot,
      qty: it.qty,
    }));
  reserveInventoryLines(db, order.pickup_date, items, {}, { strictLeftMessage: false });
  if (order.fulfillment_type === "dine_in" && order.table_id) {
    reserveTableAtomically(db, order.id, {
      fulfillmentType: "dine_in",
      tableId: order.table_id,
      partySize: order.party_size || 1,
      pickupDate: order.pickup_date,
      slotMinute: order.slot_minute,
    });
  }
}

export function transitionOrderStatus(db, order, nextStatus, settings, products) {
  if (!ORDER_STATUSES.includes(nextStatus)) {
    throw new HttpError(400, "Invalid order status.");
  }
  if (order.status === nextStatus) return order;

  if (order.status === "cancelled" && nextStatus === "picked_up") {
    throw new HttpError(409, "Restore a cancelled order before marking it picked up.");
  }

  if (nextStatus === "cancelled" && order.status !== "cancelled") {
    releaseResources(db, order);
  } else if (order.status === "cancelled" && nextStatus !== "cancelled") {
    reserveExistingOrderResources(db, order, settings, products, {
      slotConflictMessage: "That time slot is closed or full.",
    });
  }

  db.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").run(
    nextStatus,
    new Date().toISOString(),
    order.id,
  );
  return db.prepare("SELECT * FROM orders WHERE id = ?").get(order.id);
}
