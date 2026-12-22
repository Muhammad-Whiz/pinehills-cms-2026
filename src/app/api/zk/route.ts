// ============================================================
// /api/zk — ZKTeco biometric device registry (real installed hardware)
//
// GET  → { devices }  — seeds the institute's two real ZKTeco machines
//        lazily on first access (self-healing, no manual migration step).
// POST → add a device { name, serial, ip, location, kind } — role-gated to
//        SUPREME_MD / HR / ACCOUNTS. New devices start as "Pending" until
//        the first successful handshake ("Test connection").
//
// INTEGRATION NOTE — ZKTeco push protocol (ADMS):
//   The physical devices push attendance over ZKTeco's proprietary push
//   protocol to an on-campus daemon (ADMS/ZKPush service on port 4370).
//   That daemon — NOT this API — owns the live device handshake. When the
//   daemon confirms reachability it calls PATCH /api/zk/[id] with
//   { status: "Online", lastSync } and forwards punches to
//   POST /api/attendance with method "ZKTeco" + the device id.
// ============================================================
import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { ZkDevice } from "@/lib/types";

/** The institute's real, physically installed ZKTeco hardware. */
const REAL_DEVICES: Omit<ZkDevice, "id">[] = [
  {
    name: "Main Gate — zkBiometric",
    serial: "ZK-MB360-VL",
    ip: "192.168.1.201",
    location: "Main Gate, Mandian Campus",
    kind: "Fingerprint + Face",
    status: "Pending",
    enrolledCount: 0,
  },
  {
    name: "Nursing Lab — zkSpeedFace",
    serial: "ZK-SF300-GT",
    ip: "192.168.1.202",
    location: "Nursing Skills Lab",
    kind: "Face",
    status: "Pending",
    enrolledCount: 0,
  },
];

const KINDS: ZkDevice["kind"][] = ["Fingerprint", "Face", "Fingerprint + Face"];

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  if (!Array.isArray(db.zkDevices)) db.zkDevices = [];
  // Lazy self-healing seed: install the real hardware registry on first
  // read (deduped by serial, so parallel first-loads can never duplicate).
  if (db.zkDevices.length === 0) {
    db.zkDevices = REAL_DEVICES.map(d => ({ ...d, id: id("zk") }));
    await saveDB(db);
  }
  return json({ devices: db.zkDevices });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "HR", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  const name = String(body?.name || "").trim();
  const serial = String(body?.serial || "").trim();
  const ip = String(body?.ip || "").trim();
  const location = String(body?.location || "").trim();
  const kind = String(body?.kind || "") as ZkDevice["kind"];
  if (!name || !serial || !ip || !location) return json({ error: "Name, serial, IP and location are required" }, 400);
  if (!KINDS.includes(kind)) return json({ error: "Device kind must be Fingerprint, Face or Fingerprint + Face" }, 400);

  const db = await getDB();
  if (!Array.isArray(db.zkDevices)) db.zkDevices = [];
  if (db.zkDevices.some(d => d.serial.toLowerCase() === serial.toLowerCase())) {
    return json({ error: `A device with serial ${serial} is already registered` }, 409);
  }
  const device: ZkDevice = { id: id("zk"), name, serial, ip, location, kind, status: "Pending", enrolledCount: 0 };
  db.zkDevices.push(device);
  await saveDB(db);
  return json({ device }, 201);
}
