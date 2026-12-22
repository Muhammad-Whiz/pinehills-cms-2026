// ============================================================
// GET /api/entrytest/results — the Pine Hills Entry Test
// leaderboard, straight from the CMS document store (seeded
// from — and kept in sync with — the production Entry Test
// software at pine-hills-entry-test.vercel.app).
// Role-gated exactly like the AI & Exams panel page.
// ============================================================
import { getDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

const VIEW_ROLES: string[] = ["SUPREME_MD", "ADMISSION", "PRINCIPAL", "TEACHER", "STUDENT"];

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!VIEW_ROLES.includes(user.role)) return json({ error: "Forbidden" }, 403);

  const db = await getDB();
  const results = [...db.entryTests].sort(
    (a, b) =>
      b.percentage - a.percentage ||
      b.score - a.score ||
      a.fullName.localeCompare(b.fullName)
  );
  return json({ results, sync: db.entryTestSync || {} });
}
