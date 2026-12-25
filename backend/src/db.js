import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = path.resolve(__dirname, "../data/osgood.db");

function ensureColumn(db, table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function openDatabase(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS shop_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      street TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'UTC',
      currency TEXT NOT NULL DEFAULT 'USD',
      open_min INTEGER NOT NULL DEFAULT 420,
      close_min INTEGER NOT NULL DEFAULT 840,
      slot_interval_min INTEGER NOT NULL DEFAULT 30,
      default_slot_capacity INTEGER NOT NULL DEFAULT 6,
      closed_weekdays_json TEXT NOT NULL DEFAULT '[1]',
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
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
  `);

  // Safe migration for existing databases created before seating support
  ensureColumn(db, "orders", "fulfillment_type", "TEXT NOT NULL DEFAULT 'takeaway'");
  ensureColumn(db, "orders", "table_id", "TEXT REFERENCES cafe_tables(id)");
  ensureColumn(db, "orders", "party_size", "INTEGER");

  return db;
}

export function withTransaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback errors if connection already rolled back
    }
    throw err;
  }
}
