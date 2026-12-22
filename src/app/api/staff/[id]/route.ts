import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { StaffCategory } from "@/lib/types";

const CATEGORIES: StaffCategory[] = ["Lecturer", "Class Four", "Guard", "Administration", "Other"];

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "HR", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const db = await getDB();
  const st = db.staff.find(s => s.id === id);
  if (!st) return json({ error: "Not found" }, 404);
  const body = await req.json().catch(() => ({}));
  const fields = ["name", "designation", "department", "phone", "email", "joinDate", "status"] as const;
  for (const f of fields) if (body[f] !== undefined) (st as unknown as Record<string, unknown>)[f] = body[f];
  if (body.salary !== undefined) st.salary = Number(body.salary) || 0;
  if (body.category !== undefined && CATEGORIES.includes(body.category)) st.category = body.category as StaffCategory;
  // Filling a real name on a numbered placeholder sends placeholder:false
  if (body.placeholder !== undefined) st.placeholder = !!body.placeholder;
  await saveDB(db);
  return json({ staff: st });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || user.role !== "SUPREME_MD") return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const db = await getDB();
  db.staff = db.staff.filter(s => s.id !== id);
  await saveDB(db);
  return json({ ok: true });
}
