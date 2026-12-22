import ZAI from "z-ai-web-dev-sdk";
import { getDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

// The AI insight is a nicety, not live ops data — cache it for 10 minutes
// keyed by the snapshot it was computed from. Repeat dashboard visits never
// wait on the LLM (was: a fresh multi-second completion on every load).
const INSIGHT_TTL = 10 * 60_000;
let insightCache: { key: string; at: number; insight: string | null } | null = null;

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 401);
  const db = await getDB();
  const active = db.students.filter(s => s.status === "Enrolled").length;
  const dates = [...new Set(db.attendance.map(a => a.date))].sort();
  const last7 = dates.slice(-7).map(d => db.attendance.filter(a => a.date === d));
  const attRate = last7.length ? Math.round((last7.reduce((a, recs) => a + recs.filter(r => r.status === "PRESENT" || r.status === "LATE").length, 0) / last7.reduce((a, recs) => a + recs.length, 0)) * 100) : 0;
  const collected = db.fees.filter(f => f.status === "PAID").reduce((a, f) => a + f.amount - f.discount, 0);
  const pending = db.fees.filter(f => f.status !== "PAID").reduce((a, f) => a + f.amount - f.discount, 0);
  const pendingLeaves = db.leaves.filter(l => l.status === "Pending").length;
  const lowStock = db.inventory.filter(i => i.qty < i.minQty).map(i => i.item).slice(0, 3);

  const key = `${active}|${attRate}|${collected}|${pending}|${pendingLeaves}|${lowStock.join(",")}`;
  if (insightCache && insightCache.key === key && Date.now() - insightCache.at < INSIGHT_TTL) {
    return json({ insight: insightCache.insight });
  }

  try {
    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      messages: [
        { role: "system", content: "You are the analytical voice of a campus management dashboard for Pine Hills Institute of Nursing and Allied Health Sciences, Abbottabad. Write ONE crisp executive insight paragraph (max 60 words), direct and specific, no greeting, no markdown, mention concrete numbers." },
        { role: "user", content: `Campus snapshot: ${active} active students across 7 programs; attendance last 7 sessions: ${attRate}%; fees collected PKR ${collected.toLocaleString()}; outstanding PKR ${pending.toLocaleString()}; ${pendingLeaves} pending leave approvals; low stock items: ${lowStock.join(", ") || "none"}. Give one actionable priority for the administration.` },
      ],
      temperature: 0.6,
      max_tokens: 220,
    });
    const insight = completion.choices[0]?.message?.content?.trim() || "";
    insightCache = { key, at: Date.now(), insight };
    return json({ insight });
  } catch {
    return json({ insight: null });
  }
}
