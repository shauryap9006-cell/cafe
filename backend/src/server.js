import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initSchema, openDatabase } from "./db.js";
import { seedDatabase } from "./seed.js";
import { handleGetMenu } from "./routes/menu.js";
import {
  handleCancelOrder,
  handleCreateOrder,
  handleGetOrder,
  handleLookupOrder,
  handleRestoreOrder,
  handleUpdateOrder,
} from "./routes/orders.js";
import {
  handleAdminInventoryUpdate,
  handleAdminLogin,
  handleAdminLogout,
  handleAdminMe,
  handleAdminOrderStatus,
  handleAdminOverview,
  handleAdminProductUpdate,
  handleAdminSettingsUpdate,
  handleAdminSlotUpdate,
  handleAdminTableBlock,
} from "./routes/admin.js";
import { HttpError } from "./lib/validate.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, "../../frontend/dist");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

const BASE_SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
};

function createRateLimiter(limit, windowMs) {
  const buckets = new Map();
  let lastPrune = Date.now();
  return (key) => {
    const now = Date.now();
    if (now - lastPrune > windowMs || buckets.size > 256) {
      for (const [k, v] of buckets) {
        if (v.resetAt <= now) buckets.delete(k);
      }
      lastPrune = now;
    }
    const entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    entry.count++;
    return entry.count <= limit;
  };
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...BASE_SECURITY_HEADERS,
    "X-Frame-Options": "DENY",
    ...extraHeaders,
  });
  res.end(body);
}

function serveStatic(res, reqPath) {
  if (!fs.existsSync(DIST_DIR)) return false;
  const decoded = decodeURIComponent(reqPath.split("?")[0]);
  const safePath = path.normalize(decoded).replace(/^(\.\.[/\\])+/, "");
  let filePath = path.join(DIST_DIR, safePath);
  if (!filePath.startsWith(DIST_DIR)) return false;
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, "index.html");
  }
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    // SPA fallback for client routes (skip missing static assets with extensions)
    if (path.extname(decoded)) return false;
    filePath = path.join(DIST_DIR, "index.html");
    if (!fs.existsSync(filePath)) return false;
  }
  const ext = path.extname(filePath).toLowerCase();
  const isVendor = decoded.startsWith("/vendor/");
  const isAsset = decoded.startsWith("/assets/") || decoded.startsWith("/img/");
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    ...BASE_SECURITY_HEADERS,
    "Cache-Control": isVendor
      ? "public, max-age=31536000, immutable"
      : isAsset
        ? "public, max-age=86400"
        : "no-cache",
  });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

export function createRequestHandler({ db, quiet = false } = {}) {
  const loginLimiter = createRateLimiter(15, 15 * 60 * 1000);
  const orderLimiter = createRateLimiter(60, 10 * 60 * 1000);

  return async function handleRequest(req, res) {
    const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
    const pathname = url.pathname;
    const method = req.method || "GET";
    const forwarded = req.headers["x-forwarded-for"];
    const ip = (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : null) || req.socket?.remoteAddress || "local";

    try {
      // API routes
      if (pathname.startsWith("/api/")) {
        if (method === "GET" && pathname === "/api/health") {
          return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
        }
        if (method === "GET" && pathname === "/api/menu") {
          const out = await handleGetMenu(db, url);
          return sendJson(res, out.status, out.body);
        }
        if (method === "POST" && pathname === "/api/orders") {
          if (!orderLimiter(ip)) throw new HttpError(429, "Too many order attempts. Try again shortly.");
          const out = await handleCreateOrder(db, req);
          return sendJson(res, out.status, out.body);
        }
        if (method === "POST" && pathname === "/api/orders/lookup") {
          if (!orderLimiter(ip)) throw new HttpError(429, "Too many lookup attempts. Try again shortly.");
          const out = await handleLookupOrder(db, req);
          return sendJson(res, out.status, out.body);
        }

        const orderMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
        if (orderMatch) {
          if (method === "GET") {
            const out = await handleGetOrder(db, orderMatch[1], url);
            return sendJson(res, out.status, out.body);
          }
          if (method === "PATCH") {
            const out = await handleUpdateOrder(db, orderMatch[1], req);
            return sendJson(res, out.status, out.body);
          }
        }
        const cancelMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)\/cancel$/);
        if (cancelMatch && method === "POST") {
          const out = await handleCancelOrder(db, cancelMatch[1], req);
          return sendJson(res, out.status, out.body);
        }
        const restoreMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)\/restore$/);
        if (restoreMatch && method === "POST") {
          const out = await handleRestoreOrder(db, restoreMatch[1], req);
          return sendJson(res, out.status, out.body);
        }

        // Admin routes
        if (method === "POST" && pathname === "/api/admin/login") {
          if (!loginLimiter(ip)) throw new HttpError(429, "Too many sign-in attempts. Wait a few minutes.");
          const out = await handleAdminLogin(db, req);
          return sendJson(res, out.status, out.body, out.headers);
        }
        if (method === "POST" && pathname === "/api/admin/logout") {
          const out = await handleAdminLogout(db, req);
          return sendJson(res, out.status, out.body, out.headers);
        }
        if (method === "GET" && pathname === "/api/admin/me") {
          const out = await handleAdminMe(db, req);
          return sendJson(res, out.status, out.body);
        }
        if (method === "GET" && pathname === "/api/admin/overview") {
          const out = await handleAdminOverview(db, req, url);
          return sendJson(res, out.status, out.body);
        }
        const adminOrderMatch = pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9-]+)\/status$/);
        if (adminOrderMatch && method === "PATCH") {
          const out = await handleAdminOrderStatus(db, req, adminOrderMatch[1]);
          return sendJson(res, out.status, out.body);
        }
        if (method === "PATCH" && pathname === "/api/admin/inventory") {
          const out = await handleAdminInventoryUpdate(db, req);
          return sendJson(res, out.status, out.body);
        }
        if (method === "PATCH" && pathname === "/api/admin/slots") {
          const out = await handleAdminSlotUpdate(db, req);
          return sendJson(res, out.status, out.body);
        }
        if (method === "PATCH" && pathname === "/api/admin/tables/block") {
          const out = await handleAdminTableBlock(db, req);
          return sendJson(res, out.status, out.body);
        }
        const adminProdMatch = pathname.match(/^\/api\/admin\/products\/([a-z0-9-]+)$/);
        if (adminProdMatch && method === "PATCH") {
          const out = await handleAdminProductUpdate(db, req, adminProdMatch[1]);
          return sendJson(res, out.status, out.body);
        }
        if (method === "PATCH" && pathname === "/api/admin/settings") {
          const out = await handleAdminSettingsUpdate(db, req);
          return sendJson(res, out.status, out.body);
        }

        return sendJson(res, 404, { error: "API route not found." });
      }

      // Production static serving when frontend/dist exists
      if (method === "GET" && serveStatic(res, pathname)) {
        return;
      }

      return sendJson(res, 404, { error: "Not found. Run the frontend dev server or build frontend/dist." });
    } catch (err) {
      if (err instanceof HttpError) {
        return sendJson(res, err.status, {
          error: err.message,
          fieldErrors: err.fieldErrors || undefined,
          code: err.code || undefined,
        });
      }
      if (!quiet) console.error("Unhandled error:", err);
      return sendJson(res, 500, { error: "Internal server error." });
    }
  };
}

export function createAppServer({ db, quiet = false } = {}) {
  return http.createServer(createRequestHandler({ db, quiet }));
}

// Start standalone when executed directly
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4000);
  const host = process.env.HOST || "127.0.0.1";
  const db = openDatabase();
  await initSchema(db);
  await seedDatabase(db);
  const server = createAppServer({ db });
  server.listen(port, host, () => {
    console.log(`Osgood Bakery API listening at http://${host}:${port}`);
    if (fs.existsSync(DIST_DIR)) {
      console.log(`Also serving built frontend from ${DIST_DIR}`);
    }
  });
}
