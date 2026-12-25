import path from "node:path";
import { fileURLToPath } from "node:url";
import { initSchema, openDatabase, withTransaction } from "./db.js";
import { hashPassword } from "./lib/auth.js";
import { BOOKING_WINDOW_DAYS, ensureDailyRows, getProducts, getSettings } from "./lib/catalog.js";
import { getPickupDays } from "./lib/time.js";

const ALL_OPEN = [0, 1, 2, 3, 4, 5, 6];

export const SEED_PRODUCTS = [
  { id: "country", group: "bread", sort: 1, name: "Country loaf", plural: "country loaves", a: "a country loaf", price: 950, days: ALL_OPEN, out: [420, 660], tray: 8, cool: 55, notice: 0, size: "900 g", keeps: "Keeps four days", about: "A fifth rye, two days in the making, baked dark.", contains: ["wheat", "rye"], w: 23.99, h: 23.54 },
  { id: "rye", group: "bread", sort: 2, name: "Seeded rye", plural: "seeded ryes", a: "a seeded rye", price: 1100, days: [3, 5, 0], out: [540], tray: 6, cool: 65, notice: 0, size: "800 g", keeps: "Keeps a week", about: "Dense and damp. Better on the second day.", contains: ["rye", "wheat", "sesame"], w: 25.38, h: 12.92 },
  { id: "baguette", group: "bread", sort: 3, name: "Baguette", plural: "baguettes", a: "a baguette", price: 425, days: ALL_OPEN, out: [420, 540, 690], tray: 10, cool: 18, notice: 0, size: "280 g", keeps: "Eat it today", about: "Slow dough, thin crust.", contains: ["wheat"], w: 58.14, h: 7.64 },
  { id: "milk", group: "bread", sort: 4, name: "Milk bread", plural: "milk breads", a: "a milk bread", price: 850, days: [2, 4, 6], out: [480], tray: 6, cool: 45, notice: 0, size: "600 g", keeps: "Keeps three days", about: "Pulls apart by hand. Makes very good toast.", contains: ["wheat", "milk", "egg"], w: 20.72, h: 11.38 },
  { id: "focaccia", group: "bread", sort: 5, name: "Potato focaccia", plural: "potato focaccias", a: "a potato focaccia", price: 650, days: ALL_OPEN, out: [660], tray: 8, cool: 28, notice: 0, size: "350 g slab", keeps: "Eat it today", about: "Rosemary, olive oil, a lot of salt.", contains: ["wheat"], w: 15.85, h: 12.44 },
  { id: "challah", group: "bread", sort: 6, name: "Challah", plural: "challahs", a: "a challah", price: 1200, days: [5], out: [600], tray: 6, cool: 45, notice: 0, size: "650 g", keeps: "Keeps two days", about: "Six strands, plenty of egg.", contains: ["wheat", "egg", "sesame"], w: 26.66, h: 11.55 },
  { id: "croissant", group: "pastry", sort: 7, name: "Butter croissant", plural: "butter croissants", a: "a butter croissant", price: 450, days: ALL_OPEN, out: [420, 570], tray: 12, cool: 16, notice: 0, size: "80 g", keeps: "Eat it today", about: "Twenty-seven layers, three days from start to finish.", contains: ["wheat", "milk", "egg"], w: 14.42, h: 5.47 },
  { id: "cardamom", group: "pastry", sort: 8, name: "Cardamom knot", plural: "cardamom knots", a: "a cardamom knot", price: 475, days: ALL_OPEN, out: [450], tray: 12, cool: 18, notice: 0, size: "95 g", keeps: "Eat it today", about: "Cardamom ground the same morning, pearl sugar on top.", contains: ["wheat", "milk", "egg"], w: 10.2, h: 9.78 },
  { id: "pistachio", group: "pastry", sort: 9, name: "Pistachio swirl", plural: "pistachio swirls", a: "a pistachio swirl", price: 550, days: [4, 5, 6, 0], out: [510], tray: 9, cool: 18, notice: 0, size: "110 g", keeps: "Eat it today", about: "Pistachio cream rolled into croissant dough.", contains: ["wheat", "milk", "egg", "nuts"], w: 10.38, h: 9.72 },
  { id: "danish", group: "pastry", sort: 10, name: "Plum danish", plural: "plum danishes", a: "a plum danish", price: 575, days: ALL_OPEN, out: [480], tray: 9, cool: 14, notice: 0, size: "120 g", keeps: "Eat it today", about: "Plums roasted with bay, on custard.", contains: ["wheat", "milk", "egg"], w: 11.24, h: 11.26 },
  { id: "handpie", group: "pastry", sort: 11, name: "Leek & cheddar pasty", plural: "leek & cheddar pasties", a: "a leek & cheddar pasty", price: 700, days: ALL_OPEN, out: [630], tray: 9, cool: 35, notice: 0, size: "220 g", keeps: "Good cold, too", about: "Leeks, sharp cheddar, mustard. Lunch.", contains: ["wheat", "milk", "egg", "mustard"], w: 16.64, h: 9.85 },
  { id: "cookie", group: "pastry", sort: 12, name: "Rye chocolate cookie", plural: "rye chocolate cookies", a: "a rye chocolate cookie", price: 375, days: ALL_OPEN, out: [600], tray: 12, cool: 10, notice: 0, size: "90 g", keeps: "Keeps three days", about: "Crisp edge, soft middle, salt on top.", contains: ["rye", "wheat", "milk", "egg"], w: 9.91, h: 9.88 },
  { id: "lemon", group: "cake", sort: 13, name: "Lemon olive oil cake", plural: "lemon olive oil cakes", a: "a lemon olive oil cake", price: 3600, days: ALL_OPEN, out: [600], tray: 3, cool: 40, notice: 2, size: "Serves 8", keeps: "Keeps four days", about: "Plain, sharp and damp all the way through.", contains: ["wheat", "milk", "egg"], w: 21.22, h: 21.32 },
  { id: "tart", group: "cake", sort: 14, name: "Pear & almond tart", plural: "pear & almond tarts", a: "a pear & almond tart", price: 3800, days: ALL_OPEN, out: [600], tray: 3, cool: 40, notice: 2, size: "Serves 8", keeps: "Keeps two days", about: "Poached pears in dark-baked almond.", contains: ["wheat", "milk", "egg", "nuts"], w: 21.54, h: 21.61 },
  { id: "chocolate", group: "cake", sort: 15, name: "Burnt honey chocolate cake", plural: "burnt honey chocolate cakes", a: "a burnt honey chocolate cake", price: 4200, days: ALL_OPEN, out: [600], tray: 3, cool: 40, notice: 2, size: "Serves 10", keeps: "Keeps three days", about: "Take it out of the fridge an hour before.", contains: ["wheat", "milk", "egg"], w: 21.02, h: 21.12 },
];

export const SEED_TABLES = [
  // Espresso & Bread Bar (1 seat each)
  { id: "B1", label: "Bar 1", zone: "bar", seats: 1, sort: 1, note: "Corner stool right beside the espresso steam wand." },
  { id: "B2", label: "Bar 2", zone: "bar", seats: 1, sort: 2, note: "Counter seat facing the pastry display case." },
  { id: "B3", label: "Bar 3", zone: "bar", seats: 1, sort: 3, note: "Front-row view of the pour-over bar." },
  { id: "B4", label: "Bar 4", zone: "bar", seats: 1, sort: 4, note: "End bar stool near the warm bread rack." },
  // Sunlit Window Nook (2 seats each)
  { id: "W1", label: "Window 1", zone: "window", seats: 2, sort: 5, note: "Sunlit street-side bistro table for two." },
  { id: "W2", label: "Window 2", zone: "window", seats: 2, sort: 6, note: "Two-top tucked beside the trailing pothos planter." },
  { id: "W3", label: "Window 3", zone: "window", seats: 2, sort: 7, note: "Quiet corner window table with extra legroom." },
  // Main Dining Room (4 seats each)
  { id: "T1", label: "Table 1", zone: "main", seats: 4, sort: 8, note: "Round oak table centered on the woven rug." },
  { id: "T2", label: "Table 2", zone: "main", seats: 4, sort: 9, note: "Square booth-side table under warm pendant light." },
  { id: "T3", label: "Table 3", zone: "main", seats: 4, sort: 10, note: "Cozy four-top close to the bookshelf divider." },
  // Large Group & Communal Area (6 & 8 seats)
  { id: "G1", label: "Harvest 6", zone: "group", seats: 6, sort: 11, note: "Long communal timber table for six friends." },
  { id: "G2", label: "Library 8", zone: "group", seats: 8, sort: 12, note: "Big farmhouse gathering table for groups up to eight." },
  // Garden Patio (outdoor)
  { id: "P1", label: "Patio 1", zone: "patio", seats: 2, sort: 13, note: "Outdoor cedar bistro table under string lights." },
  { id: "P2", label: "Patio 2", zone: "patio", seats: 4, sort: 14, note: "Shaded garden umbrella table surrounded by olive pots." },
];

export async function seedDatabase(db, { adminEmail, adminPassword, quiet = false } = {}) {
  const nowIso = new Date().toISOString();
  const tz = process.env.SHOP_TIMEZONE || "America/New_York";
  const email = (adminEmail || process.env.ADMIN_EMAIL || "baker@osgood.local").toLowerCase();
  if (!adminPassword && !process.env.ADMIN_PASSWORD && process.env.NODE_ENV === "production") {
    throw new Error("ADMIN_PASSWORD environment variable must be set when NODE_ENV=production.");
  }
  const password = adminPassword || process.env.ADMIN_PASSWORD || "osgood-bake-123";

  await withTransaction(db, async (tx) => {
    await tx.run(
      `INSERT INTO shop_settings
       (id, name, tagline, street, phone, email, timezone, currency, open_min, close_min,
        slot_interval_min, default_slot_capacity, closed_weekdays_json, holiday_dates_json,
        cutoff_min, max_per_item, kitchen_note, updated_at)
       VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       ON CONFLICT (id) DO NOTHING`,
      [
        "Osgood Bakery",
        "Small-batch sourdough, laminated pastry, and whole cakes baked daily.",
        "",
        "",
        "",
        tz,
        "USD",
        600,
        1320,
        30,
        6,
        JSON.stringify([]),
        JSON.stringify([]),
        960,
        12,
        "It\u2019s all one kitchen, so traces of everything travel.",
        nowIso,
      ],
    );

    for (const p of SEED_PRODUCTS) {
      await tx.run(
        `INSERT INTO products
         (id, group_id, sort_order, name, plural, singular_a, price_cents, days_json, out_times_json,
          tray, cool, notice_days, size, keeps, about, contains_json, width_cm, height_cm, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, 1)
         ON CONFLICT (id) DO NOTHING`,
        [
          p.id, p.group, p.sort, p.name, p.plural, p.a, p.price,
          JSON.stringify(p.days), JSON.stringify(p.out), p.tray, p.cool,
          p.notice, p.size, p.keeps, p.about, JSON.stringify(p.contains), p.w, p.h,
        ],
      );
    }

    for (const t of SEED_TABLES) {
      await tx.run(
        `INSERT INTO cafe_tables
         (id, label, zone, seats, note, sort_order, active)
         VALUES ($1, $2, $3, $4, $5, $6, 1)
         ON CONFLICT (id) DO NOTHING`,
        [t.id, t.label, t.zone, t.seats, t.note, t.sort],
      );
    }

    const existingAdmin = await tx.get("SELECT id FROM admin_users WHERE email = $1", [email]);
    if (!existingAdmin) {
      await tx.run(
        `INSERT INTO admin_users (email, name, password_hash, role, created_at)
         VALUES ($1, $2, $3, 'owner', $4)
         ON CONFLICT (email) DO NOTHING`,
        [email, "Head Baker", hashPassword(password), nowIso],
      );
      if (!quiet) {
        console.log(`Seeded admin account: ${email} (password from ${process.env.ADMIN_PASSWORD ? "ADMIN_PASSWORD env" : "default 'osgood-bake-123' — change in production!"})`);
      }
    }

    const settings = await getSettings(tx);
    const products = await getProducts(tx, { activeOnly: true });
    for (const day of getPickupDays(settings, new Date(), BOOKING_WINDOW_DAYS)) {
      await ensureDailyRows(tx, day.key, products, settings);
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const db = openDatabase();
  try {
    await initSchema(db);
    await seedDatabase(db);
    console.log("Database seeded successfully.");
  } finally {
    await db.close();
  }
}
