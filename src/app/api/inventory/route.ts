import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  return json({ inventory: db.inventory });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS", "HR", "ADMISSION"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.item) return json({ error: "item required" }, 400);
  const db = await getDB();
  const item = { id: id("inv"), item: String(body.item), category: String(body.category || "General"), qty: Number(body.qty) || 0, unit: String(body.unit || "pcs"), minQty: Number(body.minQty) || 0, location: String(body.location || "Store") };
  db.inventory.push(item);
  if (item.qty < item.minQty) {
    db.notifications.unshift({ id: id("ntf"), title: "Low stock recorded", body: `${item.item} added below minimum (${item.qty}/${item.minQty} ${item.unit}).`, type: "warning", read: false, createdAt: new Date().toISOString() });
  }
  await saveDB(db);
  return json({ item }, 201);
}
