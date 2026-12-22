import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "PRINCIPAL", "HR", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const { status } = await req.json().catch(() => ({}));
  if (!["Approved", "Rejected", "Pending"].includes(status)) return json({ error: "invalid status" }, 400);
  const db = await getDB();
  const lv = db.leaves.find(l => l.id === id);
  if (!lv) return json({ error: "Not found" }, 404);
  lv.status = status;
  await saveDB(db);
  return json({ leave: lv });
}
