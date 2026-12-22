// ============================================================
// PINE HILLS CMS 2026 — Recruitment pipeline (single opening)
//  PATCH  /api/recruitment/[id] → { status?, applicants?, openings?, note?, … }
//  DELETE /api/recruitment/[id] → remove a posted opening (MD / HR only)
// ============================================================
import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { StaffCategory } from "@/lib/types";

const WRITE_GATE = ["SUPREME_MD", "HR", "ACCOUNTS"];
const DELETE_GATE = ["SUPREME_MD", "HR"];
const STATUSES = ["Open", "Interviewing", "Closed"];
const CATEGORIES: StaffCategory[] = ["Lecturer", "Class Four", "Guard", "Administration", "Other"];

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !WRITE_GATE.includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const db = await getDB();
  const job = db.recruitment.find(j => j.id === id);
  if (!job) return json({ error: "Not found" }, 404);
  const body = await req.json().catch(() => ({}));

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return json({ error: "invalid status" }, 400);
    job.status = body.status;
  }
  if (body.applicants !== undefined) {
    const n = Number(body.applicants);
    if (!Number.isFinite(n) || n < 0) return json({ error: "invalid applicants" }, 400);
    job.applicants = Math.floor(n);
  }
  if (body.openings !== undefined) {
    const n = Number(body.openings);
    if (!Number.isFinite(n) || n < 1) return json({ error: "invalid openings" }, 400);
    job.openings = Math.floor(n);
  }
  if (body.note !== undefined) job.note = String(body.note).trim() || undefined;
  if (body.title !== undefined && String(body.title).trim()) job.title = String(body.title).trim();
  if (body.department !== undefined && String(body.department).trim()) job.department = String(body.department).trim();
  if (body.category !== undefined && CATEGORIES.includes(body.category)) job.category = body.category;

  await saveDB(db);
  return json({ job });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !DELETE_GATE.includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const db = await getDB();
  const before = db.recruitment.length;
  db.recruitment = db.recruitment.filter(j => j.id !== id);
  if (db.recruitment.length === before) return json({ error: "Not found" }, 404);
  await saveDB(db);
  return json({ ok: true });
}
