import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  const list = db.leaves.sort((a, b) => (a.status === "Pending" ? -1 : 1) - (b.status === "Pending" ? -1 : 1) || b.appliedAt.localeCompare(a.appliedAt));
  return json({ leaves: list });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const body = await req.json().catch(() => null);
  if (!body?.applicantName || !body?.reason) return json({ error: "applicantName and reason required" }, 400);
  const db = await getDB();
  const leave = {
    id: id("lv"),
    applicantName: String(body.applicantName),
    applicantType: (body.applicantType === "Staff" ? "Staff" : "Student") as "Staff" | "Student",
    reason: String(body.reason),
    fromDate: String(body.fromDate),
    toDate: String(body.toDate || body.fromDate),
    status: "Pending" as const,
    appliedAt: new Date().toISOString().slice(0, 10),
  };
  db.leaves.unshift(leave);
  await saveDB(db);
  return json({ leave }, 201);
}
