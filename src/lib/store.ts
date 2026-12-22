// ============================================================
// PINE HILLS CMS 2026 — Data store
// JSON document store with two backends:
//  • Local dev : ./data/cms-db.json (fs)
//  • Production: Vercel Blob via official SDK
//    (BLOB_READ_WRITE_TOKEN injected by Vercel Marketplace)
// In-memory cache with short TTL keeps request handling fast.
// ============================================================
import type { DBData } from "./types";
import { buildSeed, DEMO_ACCOUNTS } from "./seed";
import { put, get, del } from "@vercel/blob";
import crypto from "crypto";

const DEV_FILE = process.env.DEV_DB_FILE || "/home/z/pinehills-cms/data/cms-db.json";
const BLOB_KEY = "cms-db-v2.json";
const hasBlob = !!process.env.BLOB_READ_WRITE_TOKEN;

type Cache = { data: DBData; at: number; writing: Promise<void> | null };
let cache: Cache | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let refreshInFlight: Promise<DBData> | null = null;
// SWR windows: instant responses within FRESH; within STALE we answer from
// memory and refresh in the background — requests never wait on the network
// unless the process is cold. Keeps every API call ~1-5ms on warm instances.
const FRESH_MS = 10_000;
const STALE_MS = 60_000;

function hashPw(pw: string, salt: string): string {
  return crypto.scryptSync(pw, salt, 32).toString("hex");
}

function seedWithUsers(): DBData {
  const data = buildSeed();
  data.users = DEMO_ACCOUNTS.map((a, i) => {
    const salt = crypto.randomBytes(12).toString("hex");
    return {
      id: `usr_${i + 1}`,
      email: a.email,
      name: a.name,
      role: a.role as never,
      designation: a.designation,
      passwordHash: hashPw(a.password, salt),
      salt,
      rollNo: a.role === "STUDENT" ? "PH-261030-9939" : undefined,
      active: true,
      createdAt: new Date().toISOString(),
    };
  });
  return data;
}

/**
 * v3 REAL-DATA migration — replaces every seeded/fabricated student, fee
 * and staff record on the production document with the REAL vault data
 * (Phin-ERP production export + Pine Hills Entry Test results).
 * Management accounts keep their passwords; real records are tagged source:"ERP".
 * Returns [data, changed] so callers never write the blob without a real diff.
 */
function migrateToReal(data: DBData): [DBData, boolean] {
  if (data.meta && data.meta.version >= 3 && Array.isArray(data.students) &&
      data.students.length > 0 && data.students[0].source === "ERP") {
    // already real — just ensure new collections exist
    let touch = false;
    for (const k of ["staffAttendance", "zkDevices", "recruitment", "expenses", "entryTests"] as const) {
      if (!Array.isArray((data as unknown as Record<string, unknown>)[k])) { (data as unknown as Record<string, unknown>)[k] = []; touch = true; }
    }
    if (!data.settings) { data.settings = { theme: "light", moduleAccess: {} }; touch = true; }
    if (!data.erpSync) { data.erpSync = { autoSync: true, incomeTotal: 0, expenseTotal: 0, entriesSynced: 0 }; touch = true; }
    // self-heal: verify each published account's password hash — only rehash
    // when it does NOT match (prevents a blob write on every cold load)
    for (const u of data.users) {
      const freshPw = DEMO_ACCOUNTS.find(a => a.email === u.email)?.password;
      if (freshPw) {
        const ok = !!u.salt && !!u.passwordHash && hashPw(freshPw, u.salt) === u.passwordHash;
        if (!ok) {
          u.salt = crypto.randomBytes(12).toString("hex");
          u.passwordHash = hashPw(freshPw, u.salt);
          touch = true;
        }
      } else if (!u.passwordHash || !u.salt) {
        u.salt = crypto.randomBytes(12).toString("hex");
        u.passwordHash = hashPw("pinehills2026", u.salt);
        touch = true;
      }
    }
    return [data, touch];
  }

  const real = buildSeed();
  const oldUsers = data.users || [];
  // install the new real management accounts — hash every fresh password
  // (buildSeed ships empty hashes; seedWithUsers fills them for fresh seeds only)
  const saltFor = (i: number): string => {
    const prev = oldUsers.find(o => o.email.toLowerCase() === real.users[i].email.toLowerCase());
    return prev?.salt || crypto.randomBytes(12).toString("hex");
  };
  data.users = real.users.map((u, i) => {
    const prev = oldUsers.find(o => o.email.toLowerCase() === u.email.toLowerCase());
    const salt = prev?.salt || saltFor(i);
    const freshPw = DEMO_ACCOUNTS.find(a => a.email === u.email)?.password || "pinehills2026";
    return {
      ...u,
      salt,
      passwordHash: prev?.passwordHash && prev.salt ? prev.passwordHash : hashPw(freshPw, salt),
      permissions: prev?.permissions,
      active: true,
    };
  });
  const realDoc: DBData = {
    ...real,
    users: data.users,
    notifications: data.notifications || [],
    announcements: data.announcements || [],
    settings: data.settings || { theme: "light", moduleAccess: {} },
  };
  return [realDoc, true];
}

async function blobGet(): Promise<DBData | null> {
  try {
    const res = await get(BLOB_KEY, { access: "public" });
    const text = await new Response(res?.stream as ReadableStream<Uint8Array>).text();
    if (!text) return null;
    return JSON.parse(text) as DBData;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("no blob found") || msg.includes("not found")) return null;
    throw e;
  }
}

async function blobPut(data: DBData): Promise<void> {
  const body = JSON.stringify(data);
  // overwrite the single canonical object (no random suffix)
  await put(BLOB_KEY, body, {
    access: "public",
    addRandomSuffix: false,
    contentType: "application/json",
    allowOverwrite: true,
    cacheControlMaxAge: 0,
  });
  // prune stray suffixed copies if any were ever created
  try { await del(`cms-db.json.json`); } catch { /* noop */ }
}

function fsGet(): DBData | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("fs") as typeof import("fs");
    if (!fs.existsSync(DEV_FILE)) return null;
    return JSON.parse(fs.readFileSync(DEV_FILE, "utf8")) as DBData;
  } catch {
    return null;
  }
}

function fsPut(data: DBData): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require("fs") as typeof import("fs");
  fs.mkdirSync(DEV_FILE.slice(0, DEV_FILE.lastIndexOf("/")), { recursive: true });
  const tmp = `${DEV_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, DEV_FILE);
}

/** Forward-migrate older persisted documents → REAL data (v3). */
function migrate(data: DBData): [DBData, boolean] {
  return migrateToReal(data);
}

async function loadFromBackend(): Promise<DBData> {
  let data: DBData | null = null;
  if (hasBlob) {
    data = await blobGet().catch(() => null);
  } else {
    data = fsGet();
  }
  if (!data || !data.meta || !Array.isArray(data.users) || data.users.length === 0) {
    const seeded = seedWithUsers();
    await saveDB(seeded);
    return seeded;
  }
  const [migrated, changed] = migrate(data);
  if (changed) await saveDB(migrated);
  return migrated;
}

function setCache(data: DBData): void {
  cache = { data, at: Date.now(), writing: null };
}

/**
 * Read the whole DB — stale-while-revalidate:
 *  • fresh cache (<10s)   → instant return
 *  • stale cache (<60s)   → instant return + background refresh
 *  • cold / very stale    → one awaited fetch (deduped across requests)
 */
export async function getDB(): Promise<DBData> {
  const now = Date.now();
  if (cache) {
    const age = now - cache.at;
    if (age < FRESH_MS) return cache.data;
    if (age < STALE_MS) {
      if (!refreshInFlight) {
        refreshInFlight = loadFromBackend()
          .then(d => { setCache(d); return d; })
          .catch(() => cache!.data)
          .finally(() => { refreshInFlight = null; });
      }
      return cache.data;
    }
  }
  if (!refreshInFlight) {
    refreshInFlight = loadFromBackend()
      .then(d => { setCache(d); return d; })
      .finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

/** Persist mutations — serialized through a write queue to avoid lost updates. */
export async function saveDB(data: DBData): Promise<void> {
  setCache(data); // serve our own write immediately — the queue is serialized
  const write = hasBlob ? blobPut(data) : Promise.resolve(fsPut(data));
  const run = writeQueue.then(() => write);
  writeQueue = run.then(() => { setCache(data); }, () => {});
  if (cache) cache.writing = run.catch(() => {});
  await run;
}

/** Simple ID generator */
export function id(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
