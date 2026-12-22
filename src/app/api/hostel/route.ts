import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  return json({ rooms: db.hostel.sort((a, b) => a.roomNo.localeCompare(b.roomNo)) });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS", "HR"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.roomNo) return json({ error: "roomNo required" }, 400);
  const db = await getDB();
  const room = { id: id("hos"), roomNo: String(body.roomNo), block: String(body.block || "Block A"), capacity: Number(body.capacity) || 2, occupied: Number(body.occupied) || 0, status: "Available" as "Available" | "Full" | "Maintenance" };
  room.status = room.occupied >= room.capacity ? "Full" : "Available";
  db.hostel.push(room);
  await saveDB(db);
  return json({ room }, 201);
}
