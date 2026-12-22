import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { Student } from "@/lib/types";

const STATUSES = ["Enrolled", "New Admission", "Graduated", "Suspended"];
const SOURCES = ["ERP", "Entry Test", "Manual"];

/** GET /api/students — returns ALL students (optionally filtered server-side too).
 *  Params: q, program, semester, status, subject, from, to (client filters primarily). */
export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").toLowerCase().trim();
  const program = url.searchParams.get("program") || "";
  const semester = url.searchParams.get("semester") || "";
  const status = url.searchParams.get("status") || "";
  const subject = url.searchParams.get("subject") || "";
  const from = url.searchParams.get("from") || "";
  const to = url.searchParams.get("to") || "";
  const db = await getDB();
  let list = [...db.students];
  if (user.role === "STUDENT") list = list.filter(s => s.rollNo === user.rollNo);
  if (program) list = list.filter(s => s.program === program);
  if (semester) list = list.filter(s => s.semester === semester);
  if (status) list = list.filter(s => s.status === status);
  if (subject) list = list.filter(s => (s.subjects || []).includes(subject));
  if (from) list = list.filter(s => s.admissionDate >= from);
  if (to) list = list.filter(s => s.admissionDate <= to);
  if (q) {
    list = list.filter(s =>
      [s.name, s.rollNo, s.fatherName, s.phone, s.guardianPhone, s.email, s.erpToken || ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }
  list.sort((a, b) => a.rollNo.localeCompare(b.rollNo));
  return json({ students: list });
}

/** POST /api/students — new admission entry.
 *  `status` defaults to "New Admission" unless explicitly "Enrolled".
 *  Manual entries get an auto rollNo like PH-26-MAN-001 (count of existing manual records). */
export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ADMISSION", "PRINCIPAL", "ACCOUNTS", "HR", "TEACHER"].includes(user.role))
    return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.name || !body?.program) return json({ error: "Name and program are required" }, 400);
  const db = await getDB();
  const manualCount = db.students.filter(s => s.source === "Manual" || /-MAN-\d+$/.test(s.rollNo)).length;
  const subjects: string[] = Array.isArray(body.subjects)
    ? Array.from(new Set(body.subjects.map((x: unknown) => String(x)).filter(Boolean)))
    : [];
  const status = STATUSES.includes(body.status) ? body.status : "New Admission";
  const admissionDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.admissionDate || ""))
    ? String(body.admissionDate)
    : new Date().toISOString().slice(0, 10);
  const student: Student = {
    id: id("stu"),
    rollNo: String(body.rollNo || "").trim() || `PH-26-MAN-${String(manualCount + 1).padStart(3, "0")}`,
    name: String(body.name).trim(),
    fatherName: String(body.fatherName || "—").trim() || "—",
    program: String(body.program),
    semester: String(body.semester || "1st"),
    gender: (body.gender === "Female" ? "Female" : "Male") as "Male" | "Female",
    phone: String(body.phone || "").trim(),
    guardianPhone: String(body.guardianPhone || "").trim(),
    email: String(body.email || "").trim(),
    address: String(body.address || "").trim(),
    status: status as Student["status"],
    admissionDate,
    source: (SOURCES.includes(body.source) ? body.source : "Manual") as Student["source"],
    erpToken: body.erpToken ? String(body.erpToken).trim() : undefined,
    subjects,
    resultNote: body.resultNote ? String(body.resultNote).trim() : undefined,
  };
  db.students.push(student);
  db.notifications.unshift({
    id: id("ntf"),
    title: student.status === "Enrolled" ? "New student enrolled" : "New admission recorded",
    body: `${student.name} (${student.rollNo}) joined ${student.program}.`,
    type: "success",
    read: false,
    createdAt: new Date().toISOString(),
  });
  await saveDB(db);
  return json({ student }, 201);
}
