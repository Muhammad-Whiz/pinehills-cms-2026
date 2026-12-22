// ============================================================
// PINE HILLS CMS 2026 — Recruitment pipeline API
//  GET  /api/recruitment              → openings (Open first, newest first)
//  POST /api/recruitment              → post an opening { title, category,
//                                       department, openings, note }
// PATCH /api/recruitment/[id]          → { status, applicants, openings, note }
// ============================================================
import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { StaffCategory } from "@/lib/types";

const WRITE_GATE = ["SUPREME_MD", "HR", "ACCOUNTS"];
const CATEGORIES: StaffCategory[] = ["Lecturer", "Class Four", "Guard", "Administration", "Other"];

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  const rank = (s: string) => (s === "Open" ? 0 : s === "Interviewing" ? 1 : 2);
  const jobs = [...db.recruitment].sort(
    (a, b) => rank(a.status) - rank(b.status) || b.postedAt.localeCompare(a.postedAt),
  );
  return json({ jobs });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!WRITE_GATE.includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.title || !String(body.title).trim()) return json({ error: "Job title is required" }, 400);
  const db = await getDB();
  const job = {
    id: id("job"),
    title: String(body.title).trim(),
    category: (CATEGORIES.includes(body.category) ? body.category : "Other") as StaffCategory,
    department: String(body.department || "Administration"),
    openings: Math.max(1, Math.floor(Number(body.openings)) || 1),
    applicants: 0,
    status: "Open" as const,
    postedAt: new Date().toISOString().slice(0, 10),
    note: typeof body.note === "string" && body.note.trim() ? body.note.trim() : undefined,
  };
  db.recruitment.push(job);
  await saveDB(db);
  return json({ job }, 201);
}
