// ============================================================
// PINE HILLS CMS 2026 — Single account API (SUPREME_MD only)
//   PATCH  /api/accounts/[id]  { name?, designation?, role?, active?,
//                               password?, permissions?: string[] }
//   DELETE /api/accounts/[id]
//
// Guards: you cannot deactivate/demote/delete yourself, and the
// institute must always keep at least one active SUPREME_MD.
// Every successful mutation stamps db.settings.accountsUpdatedAt.
// ============================================================
import crypto from "crypto";
import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json, hashPassword } from "@/lib/auth";
import { MODULE_KEYS } from "@/lib/types";
import type { Role, User } from "@/lib/types";

const VALID_ROLES: Role[] = [
  "SUPREME_MD", "HR", "ADMISSION", "ACCOUNTS", "PRINCIPAL", "TEACHER", "STUDENT", "PARENT",
];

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

function stamp(db: Awaited<ReturnType<typeof getDB>>) {
  if (!db.settings) db.settings = { theme: "light", moduleAccess: {} };
  db.settings.accountsUpdatedAt = new Date().toISOString();
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.role !== "SUPREME_MD") return json({ error: "Only the Supreme MD may manage accounts" }, 403);

  const { id } = await params;
  const db = await getDB();
  const target = db.users.find(u => u.id === id);
  if (!target) return json({ error: "Account not found" }, 404);

  const body = await req.json().catch(() => ({}));

  // Self-lockout guard — the MD can never deactivate or demote their own account
  if (id === user.id && (body.active === false || (body.role !== undefined && body.role !== "SUPREME_MD")))
    return json({ error: "You cannot lock yourself out" }, 400);

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return json({ error: "Name cannot be empty" }, 400);
    target.name = name;
  }

  if (body.designation !== undefined) {
    const d = String(body.designation).trim();
    target.designation = d || undefined;
  }

  if (body.role !== undefined) {
    if (!VALID_ROLES.includes(body.role)) return json({ error: "Invalid role" }, 400);
    if (target.role === "SUPREME_MD" && body.role !== "SUPREME_MD") {
      const otherMds = db.users.filter(u => u.id !== target.id && u.role === "SUPREME_MD" && u.active !== false);
      if (otherMds.length === 0) return json({ error: "The institute must keep at least one active Supreme MD" }, 400);
    }
    target.role = body.role;
  }

  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") return json({ error: "active must be true or false" }, 400);
    if (body.active === false && target.role === "SUPREME_MD") {
      const otherMds = db.users.filter(u => u.id !== target.id && u.role === "SUPREME_MD" && u.active !== false);
      if (otherMds.length === 0) return json({ error: "The institute must keep at least one active Supreme MD" }, 400);
    }
    target.active = body.active;
  }

  if (body.password !== undefined) {
    const pw = String(body.password);
    if (pw.length < 6) return json({ error: "Password must be at least 6 characters" }, 400);
    const salt = crypto.randomBytes(12).toString("hex");
    target.salt = salt;
    target.passwordHash = hashPassword(pw, salt);
  }

  if (body.permissions !== undefined) {
    if (!Array.isArray(body.permissions)) return json({ error: "permissions must be a list of head keys" }, 400);
    // User-level granted head keys (empty list = all heads, per the User type)
    target.permissions = Array.from(
      new Set(body.permissions.map(String).filter(k => (MODULE_KEYS as readonly string[]).includes(k))),
    );
  }

  stamp(db);
  await saveDB(db);
  return json({ user: scrub(target) });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.role !== "SUPREME_MD") return json({ error: "Only the Supreme MD may manage accounts" }, 403);

  const { id } = await params;
  const db = await getDB();
  const target = db.users.find(u => u.id === id);
  if (!target) return json({ error: "Account not found" }, 404);

  if (target.id === user.id) return json({ error: "You cannot delete your own account" }, 400);
  if (target.role === "SUPREME_MD" && db.users.filter(u => u.role === "SUPREME_MD" && u.id !== target.id).length === 0)
    return json({ error: "Cannot delete the last Supreme MD" }, 400);

  db.users = db.users.filter(u => u.id !== id);
  stamp(db);
  await saveDB(db);
  return json({ ok: true });
}
