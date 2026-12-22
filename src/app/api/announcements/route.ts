import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  let list = db.announcements;
  if (user.role === "STUDENT" || user.role === "PARENT") list = list.filter(a => a.audience !== "STAFF");
  return json({ announcements: list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)) });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "PRINCIPAL", "HR", "ADMISSION", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.title || !body?.body) return json({ error: "title and body required" }, 400);
  const db = await getDB();
  const ann = {
    id: id("ann"), title: String(body.title), body: String(body.body),
    audience: (["ALL", "STUDENTS", "STAFF"].includes(body.audience) ? body.audience : "ALL"),
    pinned: !!body.pinned, author: user.name, createdAt: new Date().toISOString().slice(0, 10),
  };
  db.announcements.unshift(ann);
  await saveDB(db);
  return json({ announcement: ann }, 201);
}
