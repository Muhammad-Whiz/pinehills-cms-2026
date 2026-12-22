// ============================================================
// PINE HILLS CMS 2026 — Accounts API
//   GET  /api/accounts
//        • SUPREME_MD            → every user (never password hashes)
//        • HR / PRINCIPAL        → read-only list of the 5 management accounts
//        • everyone else         → 403
//   POST /api/accounts      (SUPREME_MD only) create a management/teacher
//        account { email, name, role, password (min 6), designation? }
//
// Passwords are hashed exactly like the seeder: scryptSync(pw, salt, 32)
// with a random 12-byte hex salt (hashPassword from @/lib/auth).
// ============================================================
import crypto from "crypto";
import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json, hashPassword } from "@/lib/auth";
import { MANAGEMENT_ROLES } from "@/lib/types";
import type { Role, User } from "@/lib/types";

/** Roles the Supreme MD may assign to a new account */
const ASSIGNABLE_ROLES: Role[] = [...MANAGEMENT_ROLES, "TEACHER"];
/** Roles allowed to read the register (HR & Principal get a read-only view) */
const READ_ROLES: Role[] = ["SUPREME_MD", "HR", "PRINCIPAL"];

/** Strip credential material — hashes never leave the server */
function scrub(u: User) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    designation: u.designation,
    rollNo: u.rollNo,
    avatar: u.avatar,
    active: u.active,
    permissions: u.permissions,
    createdAt: u.createdAt,
  };
}

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  if (!READ_ROLES.includes(user.role)) return json({ error: "Forbidden" }, 403);

  const list = user.role === "SUPREME_MD" ? db.users : db.users.filter(u => MANAGEMENT_ROLES.includes(u.role));
  return json({
    users: list.map(scrub),
    readOnly: user.role !== "SUPREME_MD",
    accountsUpdatedAt: db.settings?.accountsUpdatedAt,
  });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.role !== "SUPREME_MD") return json({ error: "Only the Supreme MD may create accounts" }, 403);

  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const name = String(body.name || "").trim();
  const role = body.role as Role;
  const password = String(body.password || "");
  const designation = body.designation !== undefined ? String(body.designation).trim() : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "A valid email address is required" }, 400);
  if (!name) return json({ error: "Name is required" }, 400);
  if (!ASSIGNABLE_ROLES.includes(role))
    return json({ error: "Role must be one of the five management roles or Teacher" }, 400);
  if (password.length < 6) return json({ error: "Password must be at least 6 characters" }, 400);

  const db = await getDB();
  if (db.users.some(u => u.email.toLowerCase() === email))
    return json({ error: "An account with this email already exists" }, 409);

  const salt = crypto.randomBytes(12).toString("hex");
  const nu: User = {
    id: id("usr"),
    email,
    name,
    role,
    designation: designation || undefined,
    passwordHash: hashPassword(password, salt),
    salt,
    active: true,
    createdAt: new Date().toISOString(),
  };
  db.users.push(nu);
  if (!db.settings) db.settings = { theme: "light", moduleAccess: {} };
  db.settings.accountsUpdatedAt = new Date().toISOString();
  await saveDB(db);

  return json({ user: scrub(nu) }, 201);
}
