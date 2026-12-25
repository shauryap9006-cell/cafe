import {
  describeDateKey,
  getEditableUntilIso,
  getNowInZone,
  getPickupDays,
  getShopStatus,
  getSlotMinutesList,
  formatTime,
  WEEKDAYS,
} from "./time.js";

export const BOOKING_WINDOW_DAYS = 6;

export function parseSettings(row) {
  return {
    name: row.name,
    tagline: row.tagline,
    street: row.street,
    phone: row.phone,
    email: row.email,
    timezone: row.timezone,
    currency: row.currency,
    open_min: row.open_min,
    close_min: row.close_min,
    slot_interval_min: row.slot_interval_min,
    default_slot_capacity: row.default_slot_capacity,
    closed_weekdays: JSON.parse(row.closed_weekdays_json),
    holiday_dates: JSON.parse(row.holiday_dates_json),
    cutoff_min: row.cutoff_min,
    max_per_item: row.max_per_item,
    kitchen_note: row.kitchen_note,
    updated_at: row.updated_at,
  };
}

export function parseProduct(row) {
  return {
    id: row.id,
    group: row.group_id,
    sortOrder: row.sort_order,
    name: row.name,
    plural: row.plural,
    a: row.singular_a,
    price: row.price_cents,
    days: JSON.parse(row.days_json),
    out: JSON.parse(row.out_times_json),
    tray: row.tray,
    cool: row.cool,
    notice: row.notice_days,
    size: row.size,
    keeps: row.keeps,
    about: row.about,
    contains: JSON.parse(row.contains_json),
    w: row.width_cm,
    h: row.height_cm,
    active: Boolean(row.active),
  };
}

export function parseTable(row) {
  return {
    id: row.id,
    label: row.label,
    zone: row.zone,
    seats: row.seats,
    note: row.note,
    sortOrder: row.sort_order,
    active: Boolean(row.active),
  };
}

export async function getSettings(db) {
  const row = await db.get("SELECT * FROM shop_settings WHERE id = 1");
  if (!row) throw new Error("shop_settings not seeded.");
  return parseSettings(row);
}

export async function getProducts(db, { activeOnly = true } = {}) {
  const rows = activeOnly
    ? await db.all("SELECT * FROM products WHERE active = 1 ORDER BY sort_order ASC, id ASC")
    : await db.all("SELECT * FROM products ORDER BY sort_order ASC, id ASC");
  return rows.map(parseProduct);
}

export async function getTables(db, { activeOnly = true } = {}) {
  const rows = activeOnly
    ? await db.all("SELECT * FROM cafe_tables WHERE active = 1 ORDER BY sort_order ASC, id ASC")
    : await db.all("SELECT * FROM cafe_tables ORDER BY sort_order ASC, id ASC");
  return rows.map(parseTable);
}

export async function ensureDailyRows(db, pickupDate, products, settings) {
  if (products.length) {
    const productIds = products.map((p) => p.id);
    const dates = products.map(() => pickupDate);
    const capacities = products.map((p) => p.tray);
    await db.run(
      `INSERT INTO daily_inventory (product_id, pickup_date, capacity, reserved_count, sold_out)
       SELECT product_id, pickup_date, capacity, 0, 0
       FROM UNNEST($1::text[], $2::text[], $3::int[]) AS t(product_id, pickup_date, capacity)
       ON CONFLICT (product_id, pickup_date) DO NOTHING`,
      [productIds, dates, capacities],
    );
  }
  const slotMinutes = getSlotMinutesList(settings);
  if (slotMinutes.length) {
    const dates = slotMinutes.map(() => pickupDate);
    const capacities = slotMinutes.map(() => settings.default_slot_capacity);
    await db.run(
      `INSERT INTO pickup_slots (pickup_date, slot_minute, capacity, reserved_count, is_closed)
       SELECT pickup_date, slot_minute, capacity, 0, 0
       FROM UNNEST($1::text[], $2::int[], $3::int[]) AS t(pickup_date, slot_minute, capacity)
       ON CONFLICT (pickup_date, slot_minute) DO NOTHING`,
      [dates, slotMinutes, capacities],
    );
  }
}

export async function getMenuPayload(db, requestedDate = null, nowDate = new Date()) {
  const settings = await getSettings(db);
  const [products, tables] = await Promise.all([
    getProducts(db, { activeOnly: true }),
    getTables(db, { activeOnly: true }),
  ]);
  const status = getShopStatus(settings, nowDate);
  const days = getPickupDays(settings, nowDate, BOOKING_WINDOW_DAYS);
  const selectedDay =
    requestedDate && days.some((d) => d.key === requestedDate)
      ? requestedDate
      : days[0]?.key ?? status.todayKey;

  const dayKeys = days.map((d) => d.key);
  const slotMinutes = getSlotMinutesList(settings);

  // Read existing rows first; only insert missing daily inventory/slot records to avoid redundant DB writes on every GET /api/menu
  let [invRows, slotRows, bookingRows, blockRows] = dayKeys.length
    ? await Promise.all([
        db.all("SELECT * FROM daily_inventory WHERE pickup_date = ANY($1::text[])", [dayKeys]),
        db.all(
          `SELECT * FROM pickup_slots
           WHERE pickup_date = ANY($1::text[])
           ORDER BY pickup_date ASC, slot_minute ASC`,
          [dayKeys],
        ),
        db.all(
          "SELECT table_id, pickup_date, slot_minute FROM table_bookings WHERE pickup_date = ANY($1::text[])",
          [dayKeys],
        ),
        db.all(
          "SELECT table_id, pickup_date, slot_minute FROM table_blocks WHERE pickup_date = ANY($1::text[])",
          [dayKeys],
        ),
      ])
    : [[], [], [], []];

  if (dayKeys.length && products.length) {
    const haveInv = new Set(invRows.map((r) => `${r.product_id}|${r.pickup_date}`));
    const invP = [];
    const invD = [];
    const invC = [];
    for (const dayKey of dayKeys) {
      for (const p of products) {
        if (!haveInv.has(`${p.id}|${dayKey}`)) {
          invP.push(p.id);
          invD.push(dayKey);
          invC.push(p.tray);
        }
      }
    }
    if (invP.length) {
      await db.run(
        `INSERT INTO daily_inventory (product_id, pickup_date, capacity, reserved_count, sold_out)
         SELECT product_id, pickup_date, capacity, 0, 0
         FROM UNNEST($1::text[], $2::text[], $3::int[]) AS t(product_id, pickup_date, capacity)
         ON CONFLICT (product_id, pickup_date) DO NOTHING`,
        [invP, invD, invC],
      );
      invRows = await db.all("SELECT * FROM daily_inventory WHERE pickup_date = ANY($1::text[])", [dayKeys]);
    }
  }
  if (dayKeys.length && slotMinutes.length) {
    const haveSlot = new Set(slotRows.map((r) => `${r.pickup_date}|${r.slot_minute}`));
    const slD = [];
    const slM = [];
    const slC = [];
    for (const dayKey of dayKeys) {
      for (const m of slotMinutes) {
        if (!haveSlot.has(`${dayKey}|${m}`)) {
          slD.push(dayKey);
          slM.push(m);
          slC.push(settings.default_slot_capacity);
        }
      }
    }
    if (slD.length) {
      await db.run(
        `INSERT INTO pickup_slots (pickup_date, slot_minute, capacity, reserved_count, is_closed)
         SELECT pickup_date, slot_minute, capacity, 0, 0
         FROM UNNEST($1::text[], $2::int[], $3::int[]) AS t(pickup_date, slot_minute, capacity)
         ON CONFLICT (pickup_date, slot_minute) DO NOTHING`,
        [slD, slM, slC],
      );
      slotRows = await db.all(
        `SELECT * FROM pickup_slots
         WHERE pickup_date = ANY($1::text[])
         ORDER BY pickup_date ASC, slot_minute ASC`,
        [dayKeys],
      );
    }
  }

  const availabilityByDay = {};
  for (const day of days) {
    availabilityByDay[day.key] = { products: {}, slots: {}, bookedTables: {}, blockedTables: {} };
  }
  const productMap = Object.fromEntries(products.map((p) => [p.id, p]));
  for (const row of invRows) {
    const p = productMap[row.product_id];
    const day = days.find((d) => d.key === row.pickup_date);
    if (!p || !day) continue;
    const bakedToday = p.days.includes(day.dow);
    const noticeOk = !p.notice || day.ahead >= p.notice;
    const remaining =
      !bakedToday || !noticeOk || row.sold_out
        ? 0
        : Math.max(0, row.capacity - row.reserved_count);
    availabilityByDay[day.key].products[row.product_id] = {
      capacity: row.capacity,
      reserved: row.reserved_count,
      soldOut: Boolean(row.sold_out),
      remaining,
      bakedToday,
      noticeOk,
    };
  }
  for (const row of slotRows) {
    const remaining = row.is_closed ? 0 : Math.max(0, row.capacity - row.reserved_count);
    availabilityByDay[row.pickup_date].slots[row.slot_minute] = {
      minute: row.slot_minute,
      capacity: row.capacity,
      reserved: row.reserved_count,
      closed: Boolean(row.is_closed),
      full: remaining <= 0,
      remaining,
    };
  }
  for (const row of bookingRows) {
    const bucket = availabilityByDay[row.pickup_date]?.bookedTables;
    if (!bucket) continue;
    (bucket[row.slot_minute] ||= []).push(row.table_id);
  }
  for (const row of blockRows) {
    const bucket = availabilityByDay[row.pickup_date]?.blockedTables;
    if (!bucket) continue;
    (bucket[row.slot_minute] ||= []).push(row.table_id);
  }

  const now = getNowInZone(settings.timezone, nowDate);
  return {
    serverNow: nowDate.toISOString(),
    todayKey: now.dateKey,
    shop: {
      name: settings.name,
      tagline: settings.tagline,
      street: settings.street,
      phone: settings.phone,
      email: settings.email,
      timezone: settings.timezone,
      currency: settings.currency,
      open: settings.open_min,
      close: settings.close_min,
      slotInterval: settings.slot_interval_min,
      closed: settings.closed_weekdays,
      holidays: settings.holiday_dates,
      cutoff: settings.cutoff_min,
      maxPerItem: settings.max_per_item,
      kitchen: settings.kitchen_note,
    },
    status,
    days,
    selectedDay,
    slotMinutes,
    products,
    tables,
    availability: availabilityByDay,
  };
}

export async function formatOrdersBatch(db, orderRows) {
  if (!orderRows.length) return [];
  const orderIds = orderRows.map((r) => r.id);
  const tableIds = [...new Set(orderRows.map((r) => r.table_id).filter(Boolean))];

  const [itemRows, tableRows] = await Promise.all([
    db.all(
      `SELECT order_id, product_id, product_name_snapshot, qty, unit_price_cents, line_total_cents
       FROM order_items WHERE order_id = ANY($1::int[]) ORDER BY order_id ASC, product_id ASC`,
      [orderIds],
    ),
    tableIds.length
      ? db.all("SELECT id, label, zone, seats FROM cafe_tables WHERE id = ANY($1::text[])", [tableIds])
      : Promise.resolve([]),
  ]);

  const itemsByOrder = new Map();
  for (const it of itemRows) {
    let list = itemsByOrder.get(it.order_id);
    if (!list) {
      list = [];
      itemsByOrder.set(it.order_id, list);
    }
    list.push(it);
  }

  const tablesById = new Map();
  for (const t of tableRows) tablesById.set(t.id, t);

  return orderRows.map((orderRow) => {
    const items = itemsByOrder.get(orderRow.id) || [];
    const tableRow = orderRow.table_id ? tablesById.get(orderRow.table_id) || null : null;
    const basket = {};
    for (const it of items) {
      basket[it.product_id] = it.qty;
    }
    return {
      no: orderRow.public_code,
      status: orderRow.status,
      cancelled: orderRow.status === "cancelled",
      fulfillmentType: orderRow.fulfillment_type || "takeaway",
      tableId: orderRow.table_id || null,
      tableLabel: tableRow?.label || orderRow.table_id || null,
      tableZone: tableRow?.zone || null,
      partySize: orderRow.party_size || null,
      day: orderRow.pickup_date,
      slot: orderRow.slot_minute,
      name: orderRow.customer_name,
      phone: orderRow.customer_phone,
      email: orderRow.customer_email,
      notes: orderRow.notes,
      totalCents: orderRow.total_cents,
      paymentStatus: orderRow.payment_status,
      editableUntil: orderRow.editable_until,
      createdAt: orderRow.created_at,
      updatedAt: orderRow.updated_at,
      basket,
      items: items.map((it) => ({
        productId: it.product_id,
        name: it.product_name_snapshot,
        qty: it.qty,
        unitPriceCents: it.unit_price_cents,
        lineTotalCents: it.line_total_cents,
      })),
    };
  });
}

export async function formatOrderRecord(db, orderRow) {
  const rows = await formatOrdersBatch(db, [orderRow]);
  return rows[0];
}

export async function validateBasketIssues(basket, pickupDate, slotMinute, productsMap, settings, db, existingOrderItemsMap = null) {
  const now = getNowInZone(settings.timezone);
  const dayInfo = describeDateKey(pickupDate, now.dateKey);
  const issues = [];

  for (const [id, qty] of Object.entries(basket)) {
    const p = productsMap[id];
    if (!p || !p.active) {
      issues.push({ id, code: "missing", text: "One of those items is no longer on the menu." });
      continue;
    }
    if (p.notice && dayInfo.ahead < p.notice) {
      issues.push({ id, code: "notice", text: `${p.name} needs ${p.notice} days\u2019 notice.` });
      continue;
    }
    if (!p.days.includes(dayInfo.dow)) {
      const dayText =
        p.days.length === 1
          ? `on ${WEEKDAYS[p.days[0]]}s only.`
          : p.days.map((d) => WEEKDAYS[d]).join(", ") + ".";
      issues.push({ id, code: "day", text: `${p.name} is baked ${dayText}` });
      continue;
    }
    const inv = await db.get(
      "SELECT capacity, reserved_count, sold_out FROM daily_inventory WHERE product_id = $1 AND pickup_date = $2",
      [id, pickupDate],
    );
    const heldBySelf = existingOrderItemsMap?.[id] ?? 0;
    const available = !inv || inv.sold_out ? 0 : Math.max(0, inv.capacity - inv.reserved_count + heldBySelf);
    if (available === 0) {
      issues.push({ id, code: "gone", text: `${p.name} has sold out for ${dayInfo.name}.` });
      continue;
    }
    if (qty > available) {
      issues.push({
        id,
        code: "few",
        left: available,
        text:
          available === 1
            ? `There is 1 ${p.name.toLowerCase()} left for ${dayInfo.name}.`
            : `There are ${available} ${p.plural} left for ${dayInfo.name}.`,
      });
      continue;
    }
    if (slotMinute != null && p.out.length && slotMinute < p.out[0]) {
      issues.push({
        id,
        code: "early",
        text: `${p.name} comes out of the oven at ${formatTime(p.out[0])}.`,
      });
    }
  }
  return issues;
}

export function buildEditableUntil(pickupDate, settings) {
  return getEditableUntilIso(pickupDate, settings);
}
