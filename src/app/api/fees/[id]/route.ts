import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id: recordId } = await params;
  const db = await getDB();
  const fee = db.fees.find(f => f.id === recordId);
  if (!fee) return json({ error: "Not found" }, 404);
  const body = await req.json().catch(() => ({}));
  if (body.action === "pay") {
    const maxRcp = db.fees.reduce((mx, f) => Math.max(mx, Number((f.receiptNo || "").replace(/\D/g, "")) || 0), 2025);
    fee.status = "PAID";
    fee.method = ["Cash", "Bank Transfer", "JazzCash", "EasyPaisa"].includes(body.method) ? body.method : "Cash";
    fee.receiptNo = `RCP-2026-${String(maxRcp + 1).padStart(4, "0")}`;
    fee.paidAt = new Date().toISOString().slice(0, 10);
    db.notifications.unshift({
      id: id("ntf"), title: "Payment received",
      body: `PKR ${(fee.amount - fee.discount).toLocaleString()} received from ${fee.studentName} (${fee.rollNo}). Receipt ${fee.receiptNo}.`,
      type: "fee", read: false, createdAt: new Date().toISOString(),
    });
  } else if (body.action === "unpay") {
    fee.status = "PENDING";
    fee.method = undefined; fee.receiptNo = undefined; fee.paidAt = undefined;
  } else {
    for (const f of ["title", "type", "amount", "discount", "month", "dueDate", "status"] as const) {
      if (body[f] !== undefined) (fee as unknown as Record<string, unknown>)[f] = f === "amount" || f === "discount" ? Number(body[f]) || 0 : body[f];
    }
  }
  await saveDB(db);
  return json({ fee });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || user.role !== "SUPREME_MD") return json({ error: "Forbidden" }, 403);
  const { id: recordId } = await params;
  const db = await getDB();
  db.fees = db.fees.filter(f => f.id !== recordId);
  await saveDB(db);
  return json({ ok: true });
}
