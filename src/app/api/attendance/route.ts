// ============================================================
// /api/attendance — daily roll + monthly summary + biometric intake
//
// GET ?date=YYYY-MM-DD (default today)
//      → { date, records, students, rows, summary }
//        records  : AttendanceRecord[] for that date
//        students : enrolled students (so the UI needs a single call)
//        rows     : legacy { student, status } pairs (kept compatible)
// GET ?month=YYYY-MM
//      → { month, summary: [{ studentId, present, absent, leave, late, marked, pct }] }
// POST { date, entries: [{ studentId, status, method?, deviceId? }] }
//      → bulk upsert (one record per studentId+date). A null / unknown
//        status clears the record (unmark). Single-record shape
//        { date, studentId, status } still works.
//
// BIOMETRIC INTAKE: the campus ZKTeco push daemon authenticates with the
//   X-ZK-Key header (ZK_INTEGRATION_KEY) and posts punches as entries with
//   method "ZKTeco" + deviceId — no browser session required.
// ============================================================
import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { AttendanceRecord } from "@/lib/types";

const VALID: AttendanceRecord["status"][] = ["PRESENT", "ABSENT", "LEAVE", "LATE"];
const METHODS: NonNullable<AttendanceRecord["method"]>[] = ["Manual", "ZKTeco"];
const CAN_MARK = ["SUPREME_MD", "PRINCIPAL", "TEACHER", "HR", "ADMISSION"];

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const url = new URL(req.url);
  const month = url.searchParams.get("month");
  const program = url.searchParams.get("program") || "";
  const db = await getDB();

  let roster = db.students.filter(s => s.status === "Enrolled");
  if (user.role === "STUDENT") roster = roster.filter(s => s.rollNo === user.rollNo);
  if (program) roster = roster.filter(s => s.program === program);
  roster = [...roster].sort((a, b) => a.rollNo.localeCompare(b.rollNo));

  // ---- Monthly per-student summary (absence-risk table) --------------------
  if (month) {
    const inMonth = db.attendance.filter(a => typeof a.date === "string" && a.date.startsWith(month));
    const summary = roster.map(s => {
      const recs = inMonth.filter(a => a.studentId === s.id);
      const present = recs.filter(a => a.status === "PRESENT").length;
      const late = recs.filter(a => a.status === "LATE").length;
      const absent = recs.filter(a => a.status === "ABSENT").length;
      const leave = recs.filter(a => a.status === "LEAVE").length;
      const marked = recs.length;
      const pct = marked ? Math.round(((present + late) / marked) * 100) : null;
      return { studentId: s.id, present, absent, leave, late, marked, pct };
    });
    return json({ month, summary });
  }

  // ---- Single day ----------------------------------------------------------
  const date = url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const records = db.attendance.filter(a => a.date === date);
  const rows = roster.map(s => ({
    student: s,
    status: records.find(a => a.studentId === s.id)?.status || null,
  }));
  const summary = { total: rows.length, present: 0, absent: 0, leave: 0, late: 0, unmarked: 0 };
  rows.forEach(r => {
    if (!r.status) summary.unmarked++;
    else if (r.status === "PRESENT") summary.present++;
    else if (r.status === "ABSENT") summary.absent++;
    else if (r.status === "LEAVE") summary.leave++;
    else summary.late++;
  });
  return json({ date, records, students: roster, rows, summary });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  const zkKey = req.headers.get("x-zk-key");
  // ZKTeco push daemon (server-to-server) authenticates with X-ZK-Key.
  const isDevice = !!zkKey && zkKey === (process.env.ZK_INTEGRATION_KEY || "pinehills-zk-2026");
  if (!isDevice && (!user || !CAN_MARK.includes(user.role))) return json({ error: "Forbidden" }, 403);

  const body = await req.json().catch(() => ({}));
  const date = body?.date;
  if (!date) return json({ error: "date required" }, 400);
  // Backward-compatible single-record shape → normalize to bulk entries.
  const entries = Array.isArray(body?.entries)
    ? body.entries
    : body?.studentId
      ? [{ studentId: body.studentId, status: body.status, method: body.method, deviceId: body.deviceId }]
      : null;
  if (!entries) return json({ error: "entries required" }, 400);

  const db = await getDB();
  let saved = 0;
  let cleared = 0;
  const freshAbsents: { studentId: string }[] = [];

  for (const e of entries) {
    if (!e?.studentId) continue;
    const existing = db.attendance.find(a => a.studentId === e.studentId && a.date === date);
    const status = VALID.includes(e.status) ? (e.status as AttendanceRecord["status"]) : null;
    if (!status) {
      // null / unknown status = unmark (clears the existing record, if any)
      if (existing) {
        db.attendance = db.attendance.filter(a => a !== existing);
        cleared++;
      }
      continue;
    }
    const method = METHODS.includes(e.method) ? e.method : "Manual";
    const deviceId = e.deviceId ? String(e.deviceId) : undefined;
    if (existing) {
      const wasAbsent = existing.status === "ABSENT";
      existing.status = status;
      existing.method = method;
      existing.deviceId = deviceId;
      if (status === "ABSENT" && !wasAbsent && method === "Manual") freshAbsents.push({ studentId: e.studentId });
    } else {
      db.attendance.push({ id: id("att"), studentId: e.studentId, date, status, method, deviceId });
      if (status === "ABSENT" && method === "Manual") freshAbsents.push({ studentId: e.studentId });
    }
    saved++;
  }

  // Guardian WhatsApp alerts — only for NEWLY marked absentees (max 20/save)
  for (const a of freshAbsents.slice(0, 20)) {
    const st = db.students.find(s => s.id === a.studentId);
    if (st) {
      db.smsLogs.unshift({
        id: id("sms"), channel: "WHATSAPP", recipient: st.guardianPhone,
        message: `Pine Hills Institute: Attendance alert — ${st.name} (${st.rollNo}) marked ABSENT on ${date}. Contact office: 0992-382210`,
        status: "Sent", createdAt: new Date().toISOString(),
      });
    }
  }

  await saveDB(db);
  return json({ ok: true, saved, cleared });
}
