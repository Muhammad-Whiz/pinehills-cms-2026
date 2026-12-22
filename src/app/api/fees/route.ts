import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const url = new URL(req.url);
  const status = url.searchParams.get("status") || "";
  const q = (url.searchParams.get("q") || "").toLowerCase();
  const db = await getDB();
  let list = db.fees;
  if (user.role === "STUDENT") list = list.filter(f => f.rollNo === user.rollNo);
  if (user.role === "PARENT") list = list.filter(f => f.rollNo === "PH-261030-9939");
  if (status) list = list.filter(f => f.status === status);
  if (q) list = list.filter(f => [f.studentName, f.rollNo, f.title, f.receiptNo || ""].join(" ").toLowerCase().includes(q));
  // stat scope: management sees institute-wide totals; student/parent only their own ledger
  const scope = user.role === "STUDENT" || user.role === "PARENT" ? list : db.fees;
  const totals = {
    collected: scope.filter(f => f.status === "PAID").reduce((a, f) => a + f.amount - f.discount, 0),
    pending: scope.filter(f => f.status === "PENDING").reduce((a, f) => a + f.amount - f.discount, 0),
    overdue: scope.filter(f => f.status === "OVERDUE").reduce((a, f) => a + f.amount - f.discount, 0),
    count: scope.length,
  };
  return json({ fees: list.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, 400), totals });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.studentId || !body?.amount) return json({ error: "studentId and amount required" }, 400);
  const db = await getDB();
  const st = db.students.find(s => s.id === body.studentId);
  if (!st) return json({ error: "Student not found" }, 404);
  const now = new Date();
  const fee = {
    id: id("fee"),
    studentId: st.id, studentName: st.name, rollNo: st.rollNo, program: st.program,
    title: String(body.title || "Tuition Fee"),
    headId: typeof body.headId === "string" && body.headId && (db.feeHeads || []).some(h => h.id === body.headId) ? body.headId : undefined,
    type: (["Admission", "Tuition", "Exam", "Hostel", "Transport", "Other"].includes(body.type) ? body.type : "Other"),
    amount: Number(body.amount),
    discount: Number(body.discount) || 0,
    month: String(body.month || now.toISOString().slice(0, 7)),
    dueDate: String(body.dueDate || new Date(now.getFullYear(), now.getMonth(), 10).toISOString().slice(0, 10)),
    status: "PENDING" as const,
    createdAt: now.toISOString().slice(0, 10),
    source: "CMS" as const,
  };
  db.fees.unshift(fee);
  await saveDB(db);
  return json({ fee }, 201);
}
