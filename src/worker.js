// celah.org Worker: serves the static site and the forum API.
//
// Static files come from public/ (env.ASSETS). Only /api/* reaches this code
// (see run_worker_first in wrangler.jsonc).
//
// Bindings and settings:
//   DB                  D1 database (migrations/)
//   TURNSTILE_SITE_KEY  public Turnstile site key (var)
//   TURNSTILE_SECRET    Turnstile secret key (secret)
//   ADMIN_TOKEN         password for the moderation page (secret, >= 24 chars)
//   IP_SALT             optional secret key for hashing IP addresses (default: TURNSTILE_SECRET)
//   ACCESS_TEAM_DOMAIN  Cloudflare Access team domain (var), e.g. celah-forum.cloudflareaccess.com
//   ACCESS_AUD          Audience tag of the Access application guarding /forum/admin and /api/admin (var)
//   NOTIFY_EMAIL        send_email binding (Cloudflare Email Routing) for moderation alerts
//   NOTIFY_FROM         sender address on celah.org (var), e.g. forum@celah.org
//   NOTIFY_TO           moderator inbox (secret); must be a verified Email Routing destination
// Every admin request must carry a valid Cloudflare Access login token (email
// one-time PIN) before the password is checked. Without the ACCESS_* vars, admin
// requests are refused everywhere except on localhost.

const CATEGORIES = ["pemakaian", "instalasi", "research-gap", "saran", "lainnya"];
const LIMITS = {
  title: [5, 150],
  body: [10, 5000],
  reply: [2, 3000],
  author: 40,
  reason: 300,
  links: 3,
  postsPerHour: 6,
  postsPerDay: 20,
  reportsPerHour: 10,
  openReportsPerTarget: 5,
  adminFailuresPerHour: 10,
  pageSize: 20,
};
const ALLOWED_ORIGINS = ["https://celah.org", "https://www.celah.org"];

import { EmailMessage } from "cloudflare:email";

const NOTIFY_COOLDOWN_MS = 15 * 60 * 1000;
// The longest rate-limit window is one day, so IP hashes are useless after that.
const IP_HASH_KEEP_MS = 2 * 86400e3;

export default {
  // Daily job (see triggers in wrangler.jsonc): mail the moderator when posts
  // are still waiting for review, and erase old IP hashes.
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(notifyModerator(env, { force: true }));
    ctx.waitUntil(eraseOldIpHashes(env));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await route(request, env, url, ctx);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.code }, err.status);
      console.error(err);
      return json({ error: "server" }, 500);
    }
  },
};

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
const fail = (status, code) => {
  throw new HttpError(status, code);
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}

async function route(request, env, url, ctx) {
  const parts = url.pathname.replace(/\/+$/, "").split("/").slice(2); // ["forum", ...] or ["admin", ...]
  const method = request.method;

  if (parts[0] === "forum") {
    if (!env.DB) fail(503, "unavailable");
    if (method === "GET" && parts[1] === "config") {
      const posting = Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET);
      const contact = posting && Boolean(env.NOTIFY_EMAIL && env.NOTIFY_TO && env.NOTIFY_FROM);
      return json({ siteKey: env.TURNSTILE_SITE_KEY || "", posting, contact, categories: CATEGORIES });
    }
    if (method === "GET" && parts[1] === "topics" && !parts[2]) return listTopics(env, url);
    if (method === "GET" && parts[1] === "topics" && parts[2] && !parts[3]) return getTopic(env, toId(parts[2]));
    if (method === "POST" && parts[1] === "topics" && !parts[2]) return createTopic(request, env, ctx);
    if (method === "POST" && parts[1] === "topics" && parts[3] === "replies") return createReply(request, env, toId(parts[2]), ctx);
    if (method === "POST" && parts[1] === "report") return createReport(request, env);
  }
  if (parts[0] === "contact" && method === "POST" && !parts[1]) {
    if (!env.DB) fail(503, "unavailable");
    return sendContact(request, env);
  }
  if (parts[0] === "admin") {
    if (!env.DB) fail(503, "unavailable");
    await requireAdmin(request, env);
    if (method === "GET" && parts[1] === "queue") return adminQueue(env);
    if (method === "POST" && parts[1] === "moderate") return adminModerate(request, env);
  }
  fail(404, "not_found");
}

// ---------- helpers ----------
function toId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) fail(404, "not_found");
  return id;
}

function isLocal(request) {
  const host = new URL(request.url).hostname;
  return host === "localhost" || host === "127.0.0.1";
}

// One IPv6 customer normally controls a whole /64 network, so limits must count
// the network, not the single address. IPv4 addresses are returned unchanged.
function clientNetwork(ip) {
  if (!ip.includes(":")) return ip;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

// The visitor's IP is never stored. Only a keyed hash that changes every day is
// kept, so spam limits work within a day but a visitor can't be followed over
// time. The key must be secret: there are few enough IPv4 addresses to try them
// all, so a hash with a public salt could be reversed.
async function ipHash(request, env) {
  const secret = env.IP_SALT || env.TURNSTILE_SECRET || env.ADMIN_TOKEN;
  if (!secret) fail(503, "unavailable");
  const network = clientNetwork(request.headers.get("CF-Connecting-IP") || "local");
  const day = new Date().toISOString().slice(0, 10);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`celah-ip|${day}|${network}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

async function eraseOldIpHashes(env) {
  if (!env.DB) return;
  const before = Date.now() - IP_HASH_KEEP_MS;
  try {
    await env.DB.batch([
      ...["topics", "replies", "reports"].map((table) =>
        env.DB.prepare(`UPDATE ${table} SET ip_hash = '' WHERE created_at < ? AND ip_hash <> ''`).bind(before)
      ),
      ...["admin_failures", "contact_log"].map((table) => env.DB.prepare(`DELETE FROM ${table} WHERE created_at < ?`).bind(before)),
    ]);
  } catch (err) {
    console.error("ip hash cleanup failed", err && err.message);
  }
}

function checkOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) fail(403, "origin");
  if (ALLOWED_ORIGINS.includes(origin)) return;
  if (isLocal(request) && URL.parse(origin)?.hostname === new URL(request.url).hostname) return;
  fail(403, "origin");
}

async function readBody(request) {
  if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) fail(415, "content_type");
  const text = await request.text();
  if (text.length > 20000) fail(413, "too_large");
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== "object") throw new Error();
    return data;
  } catch {
    fail(400, "bad_json");
  }
}

// Normalise text: strip control characters, collapse excess blank lines, trim.
function clean(value, [min, max], code) {
  if (typeof value !== "string") fail(400, code);
  const text = value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length < min || text.length > max) fail(400, code);
  return text;
}

function cleanAuthor(value) {
  if (value == null || value === "") return null;
  if (typeof value !== "string") fail(400, "author");
  const name = value.replace(/[\u0000-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "").replace(/\s+/g, " ").trim();
  if (name.length > LIMITS.author) fail(400, "author");
  return name || null;
}

function countLinks(text) {
  return (text.match(/https?:\/\/|www\./gi) || []).length;
}

async function verifyTurnstile(token, request, env) {
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) fail(503, "posting_disabled");
  if (typeof token !== "string" || !token || token.length > 2048) fail(400, "captcha");
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token);
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) form.append("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
  const out = await res.json().catch(() => ({}));
  if (!out.success) fail(400, "captcha");
}

async function rateLimit(env, hash) {
  const now = Date.now();
  const [hour, day] = await env.DB.batch([
    env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM topics WHERE ip_hash = ?1 AND created_at > ?2) + (SELECT COUNT(*) FROM replies WHERE ip_hash = ?1 AND created_at > ?2) AS n"
    ).bind(hash, now - 3600e3),
    env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM topics WHERE ip_hash = ?1 AND created_at > ?2) + (SELECT COUNT(*) FROM replies WHERE ip_hash = ?1 AND created_at > ?2) AS n"
    ).bind(hash, now - 86400e3),
  ]);
  if (hour.results[0].n >= LIMITS.postsPerHour || day.results[0].n >= LIMITS.postsPerDay) fail(429, "rate_limited");
}

// ---------- public API ----------
async function listTopics(env, url) {
  const category = url.searchParams.get("category");
  const page = Math.max(1, Math.min(500, Math.trunc(Number(url.searchParams.get("page"))) || 1));
  const offset = (page - 1) * LIMITS.pageSize;
  const filter = CATEGORIES.includes(category) ? category : null;
  const sql = `SELECT id, category, title, author, reply_count, created_at, last_activity, substr(body, 1, 220) AS excerpt
    FROM topics WHERE status = 'approved' ${filter ? "AND category = ?1" : ""}
    ORDER BY last_activity DESC LIMIT ${LIMITS.pageSize + 1} OFFSET ${offset}`;
  const stmt = filter ? env.DB.prepare(sql).bind(filter) : env.DB.prepare(sql);
  const { results } = await stmt.all();
  return json({ topics: results.slice(0, LIMITS.pageSize), page, more: results.length > LIMITS.pageSize });
}

async function getTopic(env, id) {
  const topic = await env.DB.prepare(
    "SELECT id, category, title, body, author, reply_count, created_at, last_activity FROM topics WHERE id = ? AND status = 'approved'"
  )
    .bind(id)
    .first();
  if (!topic) fail(404, "not_found");
  const { results } = await env.DB.prepare(
    "SELECT id, body, author, created_at FROM replies WHERE topic_id = ? AND status = 'approved' ORDER BY created_at ASC LIMIT 500"
  )
    .bind(id)
    .all();
  return json({ topic, replies: results });
}

async function createTopic(request, env, ctx) {
  checkOrigin(request);
  const data = await readBody(request);
  if (data.website) fail(400, "spam"); // honeypot field, hidden from people
  const category = CATEGORIES.includes(data.category) ? data.category : fail(400, "category");
  const title = clean(data.title, LIMITS.title, "title");
  const body = clean(data.body, LIMITS.body, "body");
  const author = cleanAuthor(data.author);
  if (countLinks(title) > 0 || countLinks(body) > LIMITS.links) fail(400, "links");
  const lang = data.lang === "en" ? "en" : "id";
  await verifyTurnstile(data.turnstile, request, env);
  const hash = await ipHash(request, env);
  await rateLimit(env, hash);
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO topics (category, title, body, author, lang, created_at, last_activity, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(category, title, body, author, lang, now, now, hash)
    .run();
  ctx?.waitUntil(notifyModerator(env));
  return json({ ok: true, status: "pending" }, 201);
}

async function createReply(request, env, topicId, ctx) {
  checkOrigin(request);
  const data = await readBody(request);
  if (data.website) fail(400, "spam");
  const body = clean(data.body, LIMITS.reply, "body");
  const author = cleanAuthor(data.author);
  if (countLinks(body) > LIMITS.links) fail(400, "links");
  const topic = await env.DB.prepare("SELECT id FROM topics WHERE id = ? AND status = 'approved'").bind(topicId).first();
  if (!topic) fail(404, "not_found");
  await verifyTurnstile(data.turnstile, request, env);
  const hash = await ipHash(request, env);
  await rateLimit(env, hash);
  await env.DB.prepare("INSERT INTO replies (topic_id, body, author, created_at, ip_hash) VALUES (?, ?, ?, ?, ?)")
    .bind(topicId, body, author, Date.now(), hash)
    .run();
  ctx?.waitUntil(notifyModerator(env));
  return json({ ok: true, status: "pending" }, 201);
}

async function createReport(request, env) {
  checkOrigin(request);
  const data = await readBody(request);
  const kind = data.kind === "topic" || data.kind === "reply" ? data.kind : fail(400, "kind");
  const id = toId(data.id);
  const reason = typeof data.reason === "string" ? data.reason.slice(0, LIMITS.reason).trim() || null : null;
  await verifyTurnstile(data.turnstile, request, env);
  const hash = await ipHash(request, env);
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE ip_hash = ? AND created_at > ?")
    .bind(hash, Date.now() - 3600e3)
    .first();
  if (recent.n >= LIMITS.reportsPerHour) fail(429, "rate_limited");
  const table = kind === "topic" ? "topics" : "replies";
  const exists = await env.DB.prepare(`SELECT id FROM ${table} WHERE id = ? AND status = 'approved'`).bind(id).first();
  if (!exists) fail(404, "not_found");
  // A repeat report, or one more on content that already has several open ones,
  // adds nothing for the moderator and would only crowd the queue.
  const open = await env.DB.prepare(
    "SELECT COUNT(*) AS n, COALESCE(SUM(ip_hash = ?), 0) AS mine FROM reports WHERE kind = ? AND target_id = ? AND resolved = 0"
  )
    .bind(hash, kind, id)
    .first();
  if (open.mine > 0 || open.n >= LIMITS.openReportsPerTarget) return json({ ok: true }, 201);
  await env.DB.prepare("INSERT INTO reports (kind, target_id, reason, created_at, ip_hash) VALUES (?, ?, ?, ?, ?)")
    .bind(kind, id, reason, Date.now(), hash)
    .run();
  return json({ ok: true }, 201);
}

// ---------- admin ----------
function safeEqual(a, b) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i % x.length] || 0) ^ (y[i % y.length] || 0);
  return diff === 0;
}

// ---------- Cloudflare Access (second factor: email one-time PIN) ----------
let jwksCache = { at: 0, keys: null };

function b64urlBytes(str) {
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function accessKeys(team) {
  if (jwksCache.keys && Date.now() - jwksCache.at < 3600e3) return jwksCache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) fail(503, "access_unavailable");
  const { keys } = await res.json();
  jwksCache = { at: Date.now(), keys };
  return keys;
}

async function requireAccess(request, env) {
  const team = env.ACCESS_TEAM_DOMAIN;
  const aud = env.ACCESS_AUD;
  if (!team || !aud) {
    if (isLocal(request)) return; // Access does not exist in local development
    fail(503, "access_unconfigured");
  }
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) fail(401, "access_required");
  const parts = token.split(".");
  if (parts.length !== 3) fail(401, "access_required");
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[1])));
  } catch {
    fail(401, "access_required");
  }
  if (header.alg !== "RS256") fail(401, "access_required");
  const jwk = (await accessKeys(team)).find((k) => k.kid === header.kid);
  if (!jwk) {
    jwksCache = { at: 0, keys: null }; // keys may have rotated; refetch next time
    fail(401, "access_required");
  }
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  const now = Math.floor(Date.now() / 1000);
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!ok || payload.iss !== `https://${team}` || !audiences.includes(aud) || !(payload.exp > now) || (payload.nbf && payload.nbf > now + 60)) {
    fail(401, "access_required");
  }
}

async function requireAdmin(request, env) {
  await requireAccess(request, env);
  if (!env.ADMIN_TOKEN || env.ADMIN_TOKEN.length < 24) fail(503, "admin_disabled");
  const hash = await ipHash(request, env);
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_failures WHERE ip_hash = ? AND created_at > ?")
    .bind(hash, Date.now() - 3600e3)
    .first();
  if (recent.n >= LIMITS.adminFailuresPerHour) fail(429, "rate_limited");
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !safeEqual(token, env.ADMIN_TOKEN)) {
    await env.DB.prepare("INSERT INTO admin_failures (ip_hash, created_at) VALUES (?, ?)").bind(hash, Date.now()).run();
    fail(401, "unauthorized");
  }
  if (request.method !== "GET") checkOrigin(request);
}

async function adminQueue(env) {
  const [topics, replies, reports, recent] = await env.DB.batch([
    env.DB.prepare(
      "SELECT id, category, title, body, author, lang, created_at FROM topics WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100"
    ),
    env.DB.prepare(
      `SELECT r.id, r.topic_id, r.body, r.author, r.created_at, t.title AS topic_title
       FROM replies r JOIN topics t ON t.id = r.topic_id WHERE r.status = 'pending' ORDER BY r.created_at ASC LIMIT 100`
    ),
    env.DB.prepare(
      `SELECT rp.id, rp.kind, rp.target_id, rp.reason, rp.created_at,
         CASE rp.kind WHEN 'topic' THEN (SELECT title || char(10) || body FROM topics WHERE id = rp.target_id)
                      ELSE (SELECT body FROM replies WHERE id = rp.target_id) END AS content,
         CASE rp.kind WHEN 'topic' THEN rp.target_id ELSE (SELECT topic_id FROM replies WHERE id = rp.target_id) END AS topic_id
       FROM reports rp WHERE rp.resolved = 0 ORDER BY rp.created_at ASC LIMIT 100`
    ),
    env.DB.prepare(
      "SELECT id, category, title, author, reply_count, created_at FROM topics WHERE status = 'approved' ORDER BY created_at DESC LIMIT 30"
    ),
  ]);
  return json({ topics: topics.results, replies: replies.results, reports: reports.results, recent: recent.results });
}

async function adminModerate(request, env) {
  const data = await readBody(request);
  const action = data.action;
  const id = toId(data.id);
  const now = Date.now();

  if (data.kind === "report" && action === "dismiss") {
    await env.DB.prepare("UPDATE reports SET resolved = 1 WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }
  if (data.kind === "topic") {
    if (action === "approve") {
      await env.DB.prepare("UPDATE topics SET status = 'approved', last_activity = ? WHERE id = ? AND status <> 'approved'").bind(now, id).run();
    } else if (action === "reject") {
      await env.DB.prepare("UPDATE topics SET status = 'rejected' WHERE id = ?").bind(id).run();
      await env.DB.prepare("UPDATE reports SET resolved = 1 WHERE kind = 'topic' AND target_id = ?").bind(id).run();
    } else if (action === "delete") {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM reports WHERE kind = 'reply' AND target_id IN (SELECT id FROM replies WHERE topic_id = ?)").bind(id),
        env.DB.prepare("DELETE FROM replies WHERE topic_id = ?").bind(id),
        env.DB.prepare("DELETE FROM reports WHERE kind = 'topic' AND target_id = ?").bind(id),
        env.DB.prepare("DELETE FROM topics WHERE id = ?").bind(id),
      ]);
    } else fail(400, "action");
    return json({ ok: true });
  }
  if (data.kind === "reply") {
    const reply = await env.DB.prepare("SELECT topic_id, status FROM replies WHERE id = ?").bind(id).first();
    if (!reply) fail(404, "not_found");
    const recount = env.DB.prepare(
      "UPDATE topics SET reply_count = (SELECT COUNT(*) FROM replies WHERE topic_id = ?1 AND status = 'approved') WHERE id = ?1"
    ).bind(reply.topic_id);
    if (action === "approve") {
      await env.DB.batch([
        env.DB.prepare("UPDATE replies SET status = 'approved' WHERE id = ?").bind(id),
        recount,
        env.DB.prepare("UPDATE topics SET last_activity = ? WHERE id = ?").bind(now, reply.topic_id),
      ]);
    } else if (action === "reject" || action === "delete") {
      await env.DB.batch([
        action === "reject"
          ? env.DB.prepare("UPDATE replies SET status = 'rejected' WHERE id = ?").bind(id)
          : env.DB.prepare("DELETE FROM replies WHERE id = ?").bind(id),
        env.DB.prepare("UPDATE reports SET resolved = 1 WHERE kind = 'reply' AND target_id = ?").bind(id),
        recount,
      ]);
    } else fail(400, "action");
    return json({ ok: true });
  }
  fail(400, "kind");
}

// ---------- moderation email ----------
// At most one email per cooldown; the daily digest (force) covers anything
// that arrived during a cooldown. Only categories and titles are included,
// never post bodies, so the email itself can't carry links from posters.
async function notifyModerator(env, { force = false } = {}) {
  try {
    if (!env.NOTIFY_EMAIL || !env.NOTIFY_TO || !env.NOTIFY_FROM || !env.DB) return;
    const now = Date.now();
    const claim = force
      ? await env.DB.prepare("UPDATE notify_state SET last_sent = ? WHERE id = 1").bind(now).run()
      : await env.DB.prepare("UPDATE notify_state SET last_sent = ?1 WHERE id = 1 AND last_sent < ?2").bind(now, now - NOTIFY_COOLDOWN_MS).run();
    if (!claim.meta.changes) return;

    const [topics, replies, reports] = await env.DB.batch([
      env.DB.prepare("SELECT category, title FROM topics WHERE status = 'pending' ORDER BY created_at DESC LIMIT 10"),
      env.DB.prepare(
        `SELECT t.title AS topic_title FROM replies r JOIN topics t ON t.id = r.topic_id
         WHERE r.status = 'pending' ORDER BY r.created_at DESC LIMIT 10`
      ),
      env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE resolved = 0"),
    ]);
    const counts = await env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM topics WHERE status = 'pending') AS t, (SELECT COUNT(*) FROM replies WHERE status = 'pending') AS r"
    ).first();
    const openReports = reports.results[0].n;
    if (!counts.t && !counts.r && !openReports) return;

    const oneLine = (text) => String(text).replace(/[\r\n\t]+/g, " ").slice(0, 120);
    const lines = [
      "Ada kiriman forum yang menunggu ditinjau di celah.org.",
      "",
      `Topik baru menunggu: ${counts.t}`,
      `Balasan menunggu: ${counts.r}`,
      `Laporan pengguna terbuka: ${openReports}`,
      "",
    ];
    if (topics.results.length) {
      lines.push("Topik terbaru:");
      topics.results.forEach((t) => lines.push(`- [${t.category}] ${oneLine(t.title)}`));
      lines.push("");
    }
    if (replies.results.length) {
      lines.push("Balasan terbaru, untuk topik:");
      replies.results.forEach((r) => lines.push(`- ${oneLine(r.topic_title)}`));
      lines.push("");
    }
    lines.push("Buka halaman moderator:", "https://celah.org/forum/admin/", "");
    lines.push(force ? "Email ringkasan harian." : "Email berikutnya paling cepat 15 menit lagi; sisanya masuk ringkasan harian pukul 07.00 WIB.");

    const total = counts.t + counts.r;
    const subject = total ? `[Forum Celah] ${total} kiriman menunggu ditinjau` : `[Forum Celah] ${openReports} laporan pengguna terbuka`;
    const raw = buildMime({ from: env.NOTIFY_FROM, to: env.NOTIFY_TO, subject, text: lines.join("\n") });
    await env.NOTIFY_EMAIL.send(new EmailMessage(env.NOTIFY_FROM, env.NOTIFY_TO, raw));
  } catch (err) {
    console.error("notify failed", err && err.message);
  }
}

function base64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function buildMime({ from, to, subject, text, replyTo = null, fromName = "Forum Celah" }) {
  const body = base64Utf8(text).replace(/.{1,76}/g, "$&\r\n");
  // Every header value is either fixed, validated (replyTo matches EMAIL_RE),
  // or base64-encoded (subject), so posted text can never inject headers.
  return [
    `From: ${fromName} <${from}>`,
    `To: <${to}>`,
    ...(replyTo ? [`Reply-To: <${replyTo}>`] : []),
    `Subject: =?UTF-8?B?${base64Utf8(subject)}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@celah.org>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    body,
  ].join("\r\n");
}

// ---------- contact form (floating button on every public page) ----------
// The message is emailed to the moderator with Reply-To set to the sender, so
// a reply from the inbox goes straight to them. Nothing but a timestamp and a
// daily IP hash is stored.
const CONTACT = { message: [10, 4000], name: 60, email: 254, perHour: 3, perDay: 10 };
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

async function sendContact(request, env) {
  checkOrigin(request);
  if (!env.NOTIFY_EMAIL || !env.NOTIFY_TO || !env.NOTIFY_FROM) fail(503, "contact_disabled");
  const data = await readBody(request);
  if (data.website) fail(400, "spam");
  const message = clean(data.message, CONTACT.message, "message");
  if (countLinks(message) > LIMITS.links) fail(400, "links");
  const email = typeof data.email === "string" ? data.email.trim() : "";
  if (email.length > CONTACT.email || !EMAIL_RE.test(email)) fail(400, "email");
  const name = cleanAuthor(typeof data.name === "string" ? data.name.slice(0, CONTACT.name) : null);
  const lang = data.lang === "en" ? "en" : "id";
  let page = typeof data.page === "string" ? data.page : "";
  page = /^\/[A-Za-z0-9/_\-.?=&#%]{0,200}$/.test(page) ? page : "/";

  await verifyTurnstile(data.turnstile, request, env);
  const hash = await ipHash(request, env);
  const now = Date.now();
  const [hour, day] = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS n FROM contact_log WHERE ip_hash = ? AND created_at > ?").bind(hash, now - 3600e3),
    env.DB.prepare("SELECT COUNT(*) AS n FROM contact_log WHERE ip_hash = ? AND created_at > ?").bind(hash, now - 86400e3),
  ]);
  if (hour.results[0].n >= CONTACT.perHour || day.results[0].n >= CONTACT.perDay) fail(429, "rate_limited");

  const who = name ? `${name} <${email}>` : email;
  const text = [
    `Pesan baru dari formulir kontak celah.org.`,
    ``,
    `Dari    : ${who}`,
    `Halaman : https://celah.org${page}`,
    `Bahasa  : ${lang === "en" ? "English" : "Indonesia"}`,
    ``,
    `----- Pesan -----`,
    message,
    `-----------------`,
    ``,
    `Klik Balas untuk menjawab langsung ke ${email}.`,
    `Pesan ini tidak disimpan di situs. Periksa tautan di dalam pesan sebelum membukanya.`,
  ].join("\n");
  const raw = buildMime({
    from: env.NOTIFY_FROM,
    to: env.NOTIFY_TO,
    replyTo: email,
    fromName: "Kontak Celah",
    subject: `[Kontak Celah] Pesan dari ${name || email}`,
    text,
  });
  try {
    await env.NOTIFY_EMAIL.send(new EmailMessage(env.NOTIFY_FROM, env.NOTIFY_TO, raw));
  } catch (err) {
    console.error("contact send failed", err && err.message);
    fail(502, "send_failed");
  }
  await env.DB.batch([
    env.DB.prepare("INSERT INTO contact_log (ip_hash, created_at) VALUES (?, ?)").bind(hash, now),
    env.DB.prepare("DELETE FROM contact_log WHERE created_at < ?").bind(now - IP_HASH_KEEP_MS),
  ]);
  return json({ ok: true }, 201);
}
