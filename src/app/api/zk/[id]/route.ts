// ============================================================
// /api/zk/[id] — manage one ZKTeco device
//
// PATCH  { status?, lastSync?, enrolledCount?, name?, serial?, ip?, location?, kind? }
//   • "Test connection" from the CMS sends { status: "Online", lastSync: now }.
//     In this build the handshake is SIMULATED (the request always succeeds
//     and flips the device Online). In production the campus ZK push-protocol
//     daemon (ADMS on the device LAN, port 4370) performs the real handshake
//     and calls this endpoint with the outcome — Online/Offline + lastSync —
//     and pushes enrolledCount whenever fingerprints/faces are re-enrolled.
//   • Role-gated to SUPREME_MD / HR / ACCOUNTS.
// DELETE — removes the device from the registry (SUPREME_MD / HR / ACCOUNTS).
// ============================================================
import { getDB, saveDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { ZkDevice } from "@/lib/types";

const KINDS: ZkDevice["kind"][] = ["Fingerprint", "Face", "Fingerprint + Face"];
const STATUSES: ZkDevice["status"][] = ["Online", "Offline", "Pending"];
const GATE = ["SUPREME_MD", "HR", "ACCOUNTS"];

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !GATE.includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body) return json({ error: "Bad request" }, 400);

  const db = await getDB();
  const device = (db.zkDevices || []).find(d => d.id === id);
  if (!device) return json({ error: "Device not found" }, 404);

  if (body.name !== undefined && String(body.name).trim()) device.name = String(body.name).trim();
  if (body.serial !== undefined && String(body.serial).trim()) device.serial = String(body.serial).trim();
  if (body.ip !== undefined && String(body.ip).trim()) device.ip = String(body.ip).trim();
  if (body.location !== undefined && String(body.location).trim()) device.location = String(body.location).trim();
  if (body.kind !== undefined && KINDS.includes(body.kind)) device.kind = body.kind;
  if (body.status !== undefined && STATUSES.includes(body.status)) device.status = body.status;
  if (body.lastSync !== undefined) device.lastSync = body.lastSync ? String(body.lastSync) : undefined;
  if (body.enrolledCount !== undefined) device.enrolledCount = Math.max(0, Math.round(Number(body.enrolledCount) || 0));

  await saveDB(db);
  return json({ device });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user || !GATE.includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { id } = await params;
  const db = await getDB();
  const before = (db.zkDevices || []).length;
  db.zkDevices = (db.zkDevices || []).filter(d => d.id !== id);
  if (db.zkDevices.length === before) return json({ error: "Device not found" }, 404);
  await saveDB(db);
  return json({ ok: true });
}
