// ============================================================
// PINE HILLS CMS 2026 — Auth helpers (stateless signed cookie)
// ============================================================
import crypto from "crypto";
import type { Role } from "./types";

const SECRET = process.env.SESSION_SECRET || "pinehills-cms-2026-secret-key-change-in-prod";
const COOKIE = "cms_session";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  designation?: string;
  rollNo?: string;
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
}

export function createToken(user: SessionUser): string {
  const body = Buffer.from(JSON.stringify({ ...user, iat: Date.now() })).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function verifyToken(token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionUser & { iat: number };
    if (Date.now() - data.iat > 1000 * 60 * 60 * 24 * 14) return null; // 14 days
    return { id: data.id, email: data.email, name: data.name, role: data.role, designation: data.designation, rollNo: data.rollNo };
  } catch {
    return null;
  }
}

export function cookieName(): string {
  return COOKIE;
}

export function cookieOpts(): string {
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 14}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}

/** Extract session from a NextRequest cookies or a raw cookie header */
export function sessionFrom(req: Request | string): SessionUser | null {
  const cookie = typeof req === "string" ? req : req.headers.get("cookie") || "";
  const match = cookie.split(";").map(c => c.trim()).find(c => c.startsWith(`${COOKIE}=`));
  return verifyToken(match ? decodeURIComponent(match.split("=")[1]) : null);
}

export function hashPassword(pw: string, salt: string): string {
  return crypto.scryptSync(pw, salt, 32).toString("hex");
}

export function json(data: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...(headers || {}) },
  });
}
