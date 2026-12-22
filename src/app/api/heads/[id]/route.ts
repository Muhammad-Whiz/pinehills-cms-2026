// PATCH /api/heads/[id] — update a fee head (ADMIN / ACCOUNTS)
// DELETE /api/heads/[id] — remove a fee head (ADMIN / ACCOUNTS)
import { getDB, saveDB } from "@/lib/store";
import { sessionFrom } from "@/lib/auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || (user.role !== "SUPREME_MD" && user.role !== "ACCOUNTS")) {
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ error: "Bad request" }, { status: 400 });

  const db = await getDB();
  const head = (db.feeHeads || []).find(h => h.id === id);
  if (!head) return Response.json({ error: "Head not found" }, { status: 404 });

  if (body.name !== undefined) head.name = String(body.name).trim() || head.name;
  if (body.description !== undefined) head.description = String(body.description).trim();
  if (body.defaultAmount !== undefined) head.defaultAmount = Math.max(0, Math.round(Number(body.defaultAmount) || 0));
  if (body.active !== undefined) head.active = !!body.active;
  await saveDB(db);
  return Response.json({ head });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || user.role !== "SUPREME_MD") {
    return Response.json({ error: "Only the Director can remove fee heads" }, { status: 403 });
  }
  const { id } = await params;
  const db = await getDB();
  const inUse = db.fees.some(f => f.headId === id);
  if (inUse) return Response.json({ error: "Head is used by fee entries — deactivate it instead" }, { status: 409 });
  const before = (db.feeHeads || []).length;
  db.feeHeads = (db.feeHeads || []).filter(h => h.id !== id);
  if (db.feeHeads.length === before) return Response.json({ error: "Head not found" }, { status: 404 });
  await saveDB(db);
  return Response.json({ ok: true });
}
