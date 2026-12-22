import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  return json({ visitors: db.visitors.sort((a, b) => b.checkIn.localeCompare(a.checkIn)).slice(0, 60) });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const body = await req.json().catch(() => null);
  if (!body?.name) return json({ error: "name required" }, 400);
  const db = await getDB();
  const visitor = { id: id("vis"), name: String(body.name), phone: String(body.phone || ""), purpose: String(body.purpose || "Visit"), personToMeet: String(body.personToMeet || "Front Desk"), checkIn: new Date().toISOString(), checkOut: undefined };
  db.visitors.unshift(visitor);
  await saveDB(db);
  return json({ visitor }, 201);
}
