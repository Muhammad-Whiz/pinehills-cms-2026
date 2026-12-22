import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  const list = db.notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30);
  return json({ notifications: list, unread: list.filter(n => !n.read).length });
}

export async function PATCH(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id, all } = await req.json().catch(() => ({}));
  const db = await getDB();
  if (all) db.notifications.forEach(n => { n.read = true; });
  else {
    const n = db.notifications.find(x => x.id === id);
    if (n) n.read = true;
  }
  await saveDB(db);
  return json({ ok: true });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const body = await req.json().catch(() => null);
  if (!body?.title) return json({ error: "title required" }, 400);
  const db = await getDB();
  db.notifications.unshift({
    id: id("ntf"), title: String(body.title), body: String(body.body || ""),
    type: (["info", "success", "warning", "fee", "exam"].includes(body.type) ? body.type : "info"),
    read: false, createdAt: new Date().toISOString(),
  });
  await saveDB(db);
  return json({ ok: true }, 201);
}
