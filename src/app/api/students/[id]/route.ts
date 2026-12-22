import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { Student } from "@/lib/types";

const STATUSES = ["Enrolled", "New Admission", "Graduated", "Suspended"];
const SOURCES = ["ERP", "Entry Test", "Manual"];
const GENDERS = ["Male", "Female"];

/** PATCH /api/students/[id] — partial updates (status, subjects, phone, resultNote, …). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ADMISSION", "PRINCIPAL", "ACCOUNTS", "HR", "TEACHER"].includes(user.role))
    return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const db = await getDB();
  const st = db.students.find(s => s.id === id);
  if (!st) return json({ error: "Not found" }, 404);
  const body = await req.json().catch(() => ({}));
  const fields = [
    "name", "fatherName", "program", "semester", "phone", "guardianPhone",
    "email", "address", "status", "admissionDate", "resultNote", "erpToken", "rollNo",
  ] as const;
  for (const f of fields) {
    if (body[f] !== undefined) {
      if (f === "status" && !STATUSES.includes(body[f])) continue;
      (st as unknown as Record<string, unknown>)[f] = body[f];
    }
  }
  if (body.source !== undefined && SOURCES.includes(body.source)) st.source = body.source;
  if (body.gender !== undefined) st.gender = body.gender === "Female" ? "Female" : "Male";
  if (Array.isArray(body.subjects)) {
    st.subjects = Array.from(new Set(body.subjects.map((x: unknown) => String(x)).filter(Boolean)));
  }
  await saveDB(db);
  return json({ student: st });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ADMISSION"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const db = await getDB();
  db.students = db.students.filter(s => s.id !== id);
  db.attendance = db.attendance.filter(a => a.studentId !== id);
  await saveDB(db);
  return json({ ok: true });
}
