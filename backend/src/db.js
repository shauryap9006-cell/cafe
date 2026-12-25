import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";

const INIT_ADVISORY_LOCK_ID = 72839104;

function wrapClient(client) {
  return {
    async query(sql, params = []) {
      return client.query(sql, params);
    },
    async get(sql, params = []) {
      const res = await client.query(sql, params);
      return res.rows[0] ?? null;
    },
    async all(sql, params = []) {
      const res = await client.query(sql, params);
      return res.rows;
    },
    async run(sql, params = []) {
      const res = await client.query(sql, params);
      return { rowCount: res.rowCount ?? 0, rows: res.rows };
    },
    async exec(sql) {
      return client.query(sql);
    },
  };
}

export function openDatabase(connectionString = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required.");
  }
  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 15000,
    query_timeout: 15000,
  });
  // Safe no-op outside Vercel; closes idle connections before serverless instance suspension
  attachDatabasePool(pool);

  return {
    pool,
    ...wrapClient(pool),
    async close() {
      await pool.end();
    },
  };
}

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS shop_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL,
    tagline TEXT NOT NULL DEFAULT '',
    street TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    timezone TEXT NOT NULL DEFAULT 'UTC',
    currency TEXT NOT NULL DEFAULT 'USD',
    open_min INTEGER NOT NULL DEFAULT 600,
    close_min INTEGER NOT NULL DEFAULT 1320,
    slot_interval_min INTEGER NOT NULL DEFAULT 30,
    default_slot_capacity INTEGER NOT NULL DEFAULT 6,
    closed_weekdays_json TEXT NOT NULL DEFAULT '[]',
    holiday_dates_json TEXT NOT NULL DEFAULT '[]',
    cutoff_min INTEGER NOT NULL DEFAULT 960,
    max_per_item INTEGER NOT NULL DEFAULT 12,
    kitchen_note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL CHECK (group_id IN ('bread', 'pastry', 'cake')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL,
    plural TEXT NOT NULL,
    singular_a TEXT NOT NULL,
    price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
    days_json TEXT NOT NULL,
    out_times_json TEXT NOT NULL,
    tray INTEGER NOT NULL CHECK (tray >= 0),
    cool INTEGER NOT NULL DEFAULT 20,
    notice_days INTEGER NOT NULL DEFAULT 0,
    size TEXT NOT NULL,
    keeps TEXT NOT NULL,
    about TEXT NOT NULL,
    contains_json TEXT NOT NULL,
    width_cm REAL NOT NULL,
    height_cm REAL NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS cafe_tables (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    zone TEXT NOT NULL CHECK (zone IN ('bar', 'window', 'main', 'group', 'patio')),
    seats INTEGER NOT NULL CHECK (seats >= 1),
    note TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS daily_inventory (
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    pickup_date TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity >= 0),
    reserved_count INTEGER NOT NULL DEFAULT 0 CHECK (reserved_count >= 0),
    sold_out INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (product_id, pickup_date)
  );

  CREATE TABLE IF NOT EXISTS pickup_slots (
    pickup_date TEXT NOT NULL,
    slot_minute INTEGER NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity >= 0),
    reserved_count INTEGER NOT NULL DEFAULT 0 CHECK (reserved_count >= 0),
    is_closed INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (pickup_date, slot_minute)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    public_code TEXT NOT NULL UNIQUE,
    lookup_token_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed'
      CHECK (status IN ('confirmed', 'baking', 'ready', 'picked_up', 'cancelled')),
    fulfillment_type TEXT NOT NULL DEFAULT 'takeaway'
      CHECK (fulfillment_type IN ('takeaway', 'dine_in')),
    table_id TEXT REFERENCES cafe_tables(id),
    party_size INTEGER,
    pickup_date TEXT NOT NULL,
    slot_minute INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
    payment_status TEXT NOT NULL DEFAULT 'pay_at_counter'
      CHECK (payment_status IN ('pay_at_counter', 'paid', 'refunded')),
    editable_until TEXT NOT NULL,
    idempotency_key TEXT UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS table_bookings (
    table_id TEXT NOT NULL REFERENCES cafe_tables(id) ON DELETE CASCADE,
    pickup_date TEXT NOT NULL,
    slot_minute INTEGER NOT NULL,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    PRIMARY KEY (table_id, pickup_date, slot_minute)
  );

  CREATE TABLE IF NOT EXISTS table_blocks (
    table_id TEXT NOT NULL REFERENCES cafe_tables(id) ON DELETE CASCADE,
    pickup_date TEXT NOT NULL,
    slot_minute INTEGER NOT NULL,
    reason TEXT NOT NULL DEFAULT 'Held by baker',
    PRIMARY KEY (table_id, pickup_date, slot_minute)
  );

  CREATE INDEX IF NOT EXISTS idx_orders_pickup ON orders(pickup_date, slot_minute);
  CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
  CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(customer_phone);
  CREATE INDEX IF NOT EXISTS idx_bookings_lookup ON table_bookings(pickup_date, slot_minute);

  CREATE TABLE IF NOT EXISTS order_items (
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    product_name_snapshot TEXT NOT NULL,
    qty INTEGER NOT NULL CHECK (qty > 0),
    unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
    line_total_cents INTEGER NOT NULL CHECK (line_total_cents >= 0),
    PRIMARY KEY (order_id, product_id)
  );

  CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items(product_id);

  CREATE TABLE IF NOT EXISTS admin_users (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'baker',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  ALTER TABLE orders ADD COLUMN IF NOT EXISTS fulfillment_type TEXT NOT NULL DEFAULT 'takeaway';
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS table_id TEXT REFERENCES cafe_tables(id);
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS party_size INTEGER;
`;

export async function initSchema(db) {
  // Fast read-only check avoids DDL and locks on warm/existing databases (safe with Neon PgBouncer)
  const existing = await db.get("SELECT to_regclass('public.shop_settings') AS tbl");
  if (existing?.tbl) {
    // One-time upgrade from the original default Tue–Sun 7–2 schedule to daily 10 AM–10 PM
    const migrated = await db.run(
      `UPDATE shop_settings
       SET open_min = 600, close_min = 1320, closed_weekdays_json = '[]', updated_at = $1
       WHERE id = 1 AND open_min = 420 AND close_min = 840 AND closed_weekdays_json = '[1]'`,
      [new Date().toISOString()],
    );
    if (migrated.rowCount > 0) {
      await db.run(
        `UPDATE products
         SET days_json = '[0,1,2,3,4,5,6]'
         WHERE days_json = '[2,3,4,5,6,0]'`,
      );
    }
    return;
  }

  const client = await db.pool.connect();
  try {
    await client.query("BEGIN");
    // Transaction-scoped advisory lock is automatically released on COMMIT/ROLLBACK (PgBouncer-safe)
    await client.query("SELECT pg_advisory_xact_lock($1)", [INIT_ADVISORY_LOCK_ID]);
    await client.query(SCHEMA_SQL);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function withTransaction(db, fn) {
  const client = await db.pool.connect();
  const tx = wrapClient(client);
  try {
    await client.query("BEGIN");
    const result = await fn(tx);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback errors if connection already rolled back
    }
    throw err;
  } finally {
    client.release();
  }
}
