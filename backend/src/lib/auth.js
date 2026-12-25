import crypto from "node:crypto";

const SESSION_COOKIE = "osgood_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hex] = parts;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function generateToken() {
  return crypto.randomBytes(24).toString("base64url");
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

export function tokensEqual(rawToken, storedHash) {
  if (!rawToken || !storedHash) return false;
  const a = Buffer.from(hashToken(rawToken), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

export async function createSession(db, userId) {
  const token = generateToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  await db.run(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES ($1, $2, $3, $4)",
    [hashToken(token), userId, expiresAt, now.toISOString()],
  );
  return { token, expiresAt };
}

export function getSessionCookie(token, maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000)) {
  const secure = process.env.COOKIE_SECURE === "true" || process.env.VERCEL === "1" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

export function getClearSessionCookie() {
  const secure = process.env.COOKIE_SECURE === "true" || process.env.VERCEL === "1" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`;
}

export async function getAuthenticatedAdmin(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const auth = req.headers.authorization;
  const bearer = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  const token = bearer || cookies[SESSION_COOKIE];
  if (!token) return null;

  const row = await db.get(
    `SELECT u.id, u.email, u.name, u.role, s.expires_at, s.token_hash
     FROM sessions s
     JOIN admin_users u ON u.id = s.user_id
     WHERE s.token_hash = $1`,
    [hashToken(token)],
  );

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.run("DELETE FROM sessions WHERE token_hash = $1", [row.token_hash]);
    return null;
  }
  return { id: row.id, email: row.email, name: row.name, role: row.role, tokenHash: row.token_hash };
}

export async function destroySession(db, tokenHash) {
  if (!tokenHash) return;
  await db.run("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
}
