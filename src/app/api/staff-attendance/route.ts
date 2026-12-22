// ============================================================
// PINE HILLS CMS 2026 — Staff attendance API
//  GET  /api/staff-attendance?date=YYYY-MM-DD      → that day's log
//  GET  /api/staff-attendance?from=&to=            → date range
//  GET  /api/staff-attendance?month=YYYY-MM        → whole month
//  GET  /api/staff-attendance?staffId=...          → per-employee filter
//  POST { staffId, date, status, inTime?, outTime?, method? }
//       → upsert by (staffId, date)
// ============================================================
import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

const WRITE_GATE = ["SUPREME_MD", "HR", "ACCOUNTS", "PRINCIPAL"];
const STATUSES = ["PRESENT", "ABSENT", "LEAVE", "LATE"];

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const sp = new URL(req.url).searchParams;
  const db = await getDB();
  let list = db.staffAttendance;
  const staffId = sp.get("staffId");
  const date = sp.get("date");
  const from = sp.get("from");
  const to = sp.get("to");
  const month = sp.get("month");
  if (staffId) list = list.filter(r => r.staffId === staffId);
  if (date) list = list.filter(r => r.date === date);
  if (from) list = list.filter(r => r.date >= from);
  if (to) list = list.filter(r => r.date <= to);
  if (month) list = list.filter(r => r.date.startsWith(month));
  return json({ records: [...list].sort((a, b) => a.date.localeCompare(b.date) || a.staffId.localeCompare(b.staffId)) });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!WRITE_GATE.includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.staffId || !body?.date || !STATUSES.includes(body.status)) {
    return json({ error: "staffId, date and a valid status (PRESENT/ABSENT/LEAVE/LATE) are required" }, 400);
  }
  const db = await getDB();
  if (!db.staff.some(s => s.id === body.staffId)) return json({ error: "Staff member not found" }, 404);
  const date = String(body.date).slice(0, 10);
  const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
  const method: "Manual" | "ZKTeco" = body.method === "ZKTeco" ? "ZKTeco" : "Manual";

  // upsert by (staffId, date)
  const existing = db.staffAttendance.find(r => r.staffId === body.staffId && r.date === date);
  if (existing) {
    existing.status = body.status;
    existing.inTime = clean(body.inTime);
    existing.outTime = clean(body.outTime);
    existing.method = method;
    await saveDB(db);
    return json({ record: existing });
  }
  const record = {
    id: id("sat"),
    staffId: String(body.staffId),
    date,
    status: body.status,
    inTime: clean(body.inTime),
    outTime: clean(body.outTime),
    method,
  };
  db.staffAttendance.push(record);
  await saveDB(db);
  return json({ record }, 201);
}
