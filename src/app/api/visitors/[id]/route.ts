import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const db = await getDB();
  const visitor = db.visitors.find(v => v.id === id);
  if (!visitor) return json({ error: "Not found" }, 404);
  visitor.checkOut = new Date().toISOString();
  await saveDB(db);
  return json({ visitor });
}
