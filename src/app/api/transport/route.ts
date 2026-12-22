import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  return json({ routes: db.transport });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS", "HR"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.name) return json({ error: "name required" }, 400);
  const db = await getDB();
  const route = { id: id("trn"), name: String(body.name), vehicleNo: String(body.vehicleNo || ""), driver: String(body.driver || ""), phone: String(body.phone || ""), seats: Number(body.seats) || 20, stops: String(body.stops || "") };
  db.transport.push(route);
  await saveDB(db);
  return json({ route }, 201);
}
