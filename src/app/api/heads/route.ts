// ============================================================
// PINE HILLS CMS 2026 — Fee heads (chart of fee accounts)
// GET  /api/heads        → heads + per-head collection stats
// POST /api/heads        → create head (ADMIN / ACCOUNTS)
// ============================================================
import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom } from "@/lib/auth";
import type { FeeHead } from "@/lib/types";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const db = await getDB();
  const heads = [...(db.feeHeads || [])].sort((a, b) => a.code.localeCompare(b.code));

  // per-head stats from fee ledger (name-normalised + type fallback matching)
  const norm = (s: string) => s.toLowerCase().replace(/—.*$/, "").replace(/\(.*?\)/g, "").replace(/[^a-z ]/g, "").trim();
  const TYPE_TO_CODE: Record<string, string> = { Admission: "ADM", Tuition: "TUI", Exam: "EXM", Hostel: "HOS", Transport: "TRN" };
  const stats = new Map<string, { entries: number; billed: number; collected: number; pending: number }>();
  for (const f of db.fees) {
    const byId = f.headId && heads.some(h => h.id === f.headId) ? f.headId : "";
    const byName = heads.find(h => norm(h.name) === norm(f.title))?.id;
    const byPrefix = heads.find(h => norm(f.title).startsWith(norm(h.name)))?.id;
    const byType = TYPE_TO_CODE[f.type] ? heads.find(h => h.code === TYPE_TO_CODE[f.type])?.id : undefined;
    const key = byId || byName || byPrefix || byType || "";
    if (!key) continue;
    const s = stats.get(key) || { entries: 0, billed: 0, collected: 0, pending: 0 };
    s.entries += 1;
    s.billed += f.amount - f.discount;
    if (f.status === "PAID") s.collected += f.amount - f.discount;
    else s.pending += f.amount - f.discount;
    stats.set(key, s);
  }

  return Response.json({
    heads: heads.map(h => ({ ...h, stats: stats.get(h.id) || { entries: 0, billed: 0, collected: 0, pending: 0 } })),
  });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || (user.role !== "SUPREME_MD" && user.role !== "ACCOUNTS")) {
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const name = String(body?.name || "").trim();
  const code = String(body?.code || "").trim().toUpperCase();
  if (!name || !code) return Response.json({ error: "Name and code are required" }, { status: 400 });
  if (code.length > 6) return Response.json({ error: "Code must be 6 characters or fewer" }, { status: 400 });

  const db = await getDB();
  db.feeHeads = db.feeHeads || [];
  if (db.feeHeads.some(h => h.code === code)) {
    return Response.json({ error: `Code "${code}" already exists` }, { status: 409 });
  }
  const head: FeeHead = {
    id: id("fh"),
    name,
    code,
    description: String(body?.description || "").trim(),
    defaultAmount: Math.max(0, Math.round(Number(body?.defaultAmount) || 0)),
    active: body?.active === false ? false : true,
    createdAt: new Date().toISOString(),
  };
  db.feeHeads.push(head);
  await saveDB(db);
  return Response.json({ head }, { status: 201 });
}
