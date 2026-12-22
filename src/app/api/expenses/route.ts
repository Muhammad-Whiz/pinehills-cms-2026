// ============================================================
// PINE HILLS CMS 2026 — Expenses ledger
// GET  /api/expenses  → expenses + quick stats (any management role;
//                        STUDENT / PARENT → 403 — financials are internal)
// POST /api/expenses  → record a CMS expense (SUPREME_MD / ACCOUNTS / HR)
// Categories mirror the Phin-ERP vault so ERP-synced rows land
// under the same six ledgers (plus OTHER for ad-hoc CMS spends).
// ============================================================
import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { Expense } from "@/lib/types";

const EXPENSE_CATEGORIES = [
  "MISCELLANEOUS",
  "FOOD_TEA",
  "BILLS",
  "FUEL",
  "MAINTENANCE",
  "SALARY",
  "OTHER",
] as const;

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.role === "STUDENT" || user.role === "PARENT") {
    return json({ error: "Forbidden" }, 403);
  }
  const db = await getDB();
  const expenses = [...(db.expenses || [])].sort((a, b) =>
    b.spentOn.localeCompare(a.spentOn) || b.createdAt.localeCompare(a.createdAt),
  );

  const ym = new Date().toISOString().slice(0, 7);
  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const thisMonth = expenses.filter(e => e.spentOn.startsWith(ym)).reduce((a, e) => a + e.amount, 0);
  const byCategory = EXPENSE_CATEGORIES.map(cat => ({
    category: cat,
    amount: expenses.filter(e => e.category === cat).reduce((a, e) => a + e.amount, 0),
  })).filter(c => c.amount > 0).sort((a, b) => b.amount - a.amount);

  return json({
    expenses,
    stats: { total, thisMonth, count: expenses.length, byCategory },
  });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS", "HR"].includes(user.role)) {
    return json({ error: "Forbidden" }, 403);
  }
  const body = await req.json().catch(() => null);
  if (!body) return json({ error: "Bad request" }, 400);

  const category = String(body.category || "").toUpperCase();
  if (!EXPENSE_CATEGORIES.includes(category as (typeof EXPENSE_CATEGORIES)[number])) {
    return json({ error: `Category must be one of: ${EXPENSE_CATEGORIES.join(", ")}` }, 400);
  }
  const itemName = String(body.itemName || "").trim();
  if (!itemName) return json({ error: "Item name is required" }, 400);
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return json({ error: "Amount must be greater than 0" }, 400);
  }
  const spentOn = /^\d{4}-\d{2}-\d{2}$/.test(String(body.spentOn || ""))
    ? String(body.spentOn)
    : new Date().toISOString().slice(0, 10);

  const db = await getDB();
  db.expenses = db.expenses || [];
  const expense: Expense = {
    id: id("exp"),
    category,
    itemName,
    amount: Math.round(amount),
    note: String(body.note || "").trim() || undefined,
    spentOn,
    createdAt: new Date().toISOString(),
    source: "CMS",
  };
  db.expenses.push(expense);
  await saveDB(db);
  return json({ expense }, 201);
}
