import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "PRINCIPAL", "HR", "ADMISSION", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const db = await getDB();
  db.announcements = db.announcements.filter(a => a.id !== id);
  await saveDB(db);
  return json({ ok: true });
}
