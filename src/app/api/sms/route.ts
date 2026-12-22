import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  const sent = db.smsLogs.slice(0, 50);
  return json({
    logs: sent,
    stats: {
      total: db.smsLogs.length,
      sent: db.smsLogs.filter(s => s.status === "Sent").length,
      failed: db.smsLogs.filter(s => s.status === "Failed").length,
      whatsapp: db.smsLogs.filter(s => s.channel === "WHATSAPP").length,
    },
  });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "PRINCIPAL", "HR", "ADMISSION", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { channel, audience, message } = await req.json().catch(() => ({}));
  if (!message) return json({ error: "message required" }, 400);
  const db = await getDB();
  let recipients: string[] = [];
  if (audience === "all_guardians") recipients = [...new Set(db.students.filter(s => s.status === "Enrolled").map(s => s.guardianPhone))];
  else if (audience === "all_staff") recipients = db.staff.filter(s => s.status !== "Resigned").map(s => s.phone || s.email);
  else if (audience === "fees_pending") recipients = [...new Set(db.fees.filter(f => f.status !== "PAID").map(f => db.students.find(s => s.id === f.studentId)?.guardianPhone).filter(Boolean) as string[])];
  else if (audience === "absent_today") {
    const date = new Date().toISOString().slice(0, 10);
    const ids = db.attendance.filter(a => a.date === date && a.status === "ABSENT").map(a => a.studentId);
    recipients = [...new Set(db.students.filter(s => ids.includes(s.id)).map(s => s.guardianPhone))];
  }
  const sliced = recipients.slice(0, 200);
  const logs = sliced.map((r, i) => ({
    id: id("sms"), channel: (channel === "WHATSAPP" ? "WHATSAPP" : "SMS") as "SMS" | "WHATSAPP", recipient: r,
    message: `Pine Hills Institute: ${message}`,
    status: "Sent" as const,
    createdAt: new Date(Date.now() + i).toISOString(),
  }));
  db.smsLogs.unshift(...logs);
  db.notifications.unshift({
    id: id("ntf"), title: "Broadcast dispatched",
    body: `${logs.length} ${channel === "WHATSAPP" ? "WhatsApp" : "SMS"} messages queued to ${audience?.replace(/_/g, " ") || "recipients"}.`,
    type: "info", read: false, createdAt: new Date().toISOString(),
  });
  await saveDB(db);
  return json({ ok: true, count: logs.length }, 201);
}
