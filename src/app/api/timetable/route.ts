import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const program = new URL(req.url).searchParams.get("program") || "BSN Generic (Nursing)";
  const db = await getDB();
  return json({ slots: db.timetable.filter(s => s.program === program) });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "PRINCIPAL", "TEACHER", "ADMISSION", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body?.day || !body?.subject) return json({ error: "day and subject required" }, 400);
  const db = await getDB();
  const slot = {
    id: id("tt"), program: String(body.program || "BSN Generic (Nursing)"), semester: String(body.semester || "1st"),
    day: body.day, start: String(body.start || "09:00"), end: String(body.end || "10:00"),
    subject: String(body.subject), teacher: String(body.teacher || "TBA"), room: String(body.room || "R-101"),
  };
  db.timetable.push(slot);
  await saveDB(db);
  return json({ slot }, 201);
}
