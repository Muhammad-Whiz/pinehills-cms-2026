// ============================================================
// DELETE /api/expenses/[id] — remove a CMS-recorded expense
// (SUPREME_MD / ACCOUNTS / HR). ERP-synced expenses are the
// vault's property — they cannot be edited or deleted here.
// ============================================================
import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS", "HR"].includes(user.role)) {
    return json({ error: "Forbidden" }, 403);
  }
  const { id } = await params;
  const db = await getDB();
  const expense = (db.expenses || []).find(e => e.id === id);
  if (!expense) return json({ error: "Expense not found" }, 404);
  if (expense.source === "ERP") {
    return json({ error: "ERP-synced expense — manage in Phin-ERP" }, 403);
  }
  db.expenses = db.expenses.filter(e => e.id !== id);
  await saveDB(db);
  return json({ ok: true });
}
