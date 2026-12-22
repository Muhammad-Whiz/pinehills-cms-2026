import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  return json({ vendors: db.vendors });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS", "HR"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.name) return json({ error: "name required" }, 400);
  const db = await getDB();
  const vendor = { id: id("vnd"), name: String(body.name), category: String(body.category || "General"), phone: String(body.phone || ""), email: String(body.email || ""), note: String(body.note || "") };
  db.vendors.push(vendor);
  await saveDB(db);
  return json({ vendor }, 201);
}
