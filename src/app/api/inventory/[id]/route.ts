import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS", "HR", "ADMISSION"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const { delta } = await req.json().catch(() => ({}));
  const db = await getDB();
  const item = db.inventory.find(i => i.id === id);
  if (!item) return json({ error: "Not found" }, 404);
  item.qty = Math.max(0, item.qty + Number(delta || 0));
  await saveDB(db);
  return json({ item });
}
