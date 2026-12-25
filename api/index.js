import { initSchema, openDatabase } from "../backend/src/db.js";
import { seedDatabase } from "../backend/src/seed.js";
import { createRequestHandler } from "../backend/src/server.js";

let readyPromise = null;

async function getReadyHandler() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const db = openDatabase();
      await initSchema(db);
      const seeded = await db.get("SELECT 1 AS ok FROM shop_settings WHERE id = 1");
      if (!seeded) {
        await seedDatabase(db, { quiet: true });
      }
      return createRequestHandler({ db, quiet: false });
    })().catch((err) => {
      // Allow subsequent requests to retry initialization if a transient error occurred
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

function restoreApiUrl(req) {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const rewrittenPath = url.searchParams.get("__path");
  if (rewrittenPath !== null) {
    url.searchParams.delete("__path");
    const cleanPath = rewrittenPath.replace(/^\/+/, "");
    const search = url.searchParams.toString();
    req.url = `/api/${cleanPath}${search ? `?${search}` : ""}`;
  }
}

export default async function handler(req, res) {
  if (!process.env.DATABASE_URL_POOLED && !process.env.DATABASE_URL) {
    res.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ error: "Database is not configured. Connect Neon Postgres (or set DATABASE_URL) in Vercel project settings." }));
    return;
  }
  try {
    restoreApiUrl(req);
    const handle = await getReadyHandler();
    await handle(req, res);
  } catch (err) {
    console.error("API handler error:", err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ error: "Internal server error." }));
    }
  }
}
