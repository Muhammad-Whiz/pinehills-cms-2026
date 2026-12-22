// ============================================================
// POST /api/entrytest/sync — pull REAL results from the Pine
// Hills Entry Test software (production). Every new candidate
// auto-appears in the AI & Exams hub and as a New Admission in
// the Students module.
// ============================================================
import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { EntryTestResult } from "@/lib/types";

const ET_BASE = process.env.ENTRYTEST_BASE_URL || "https://pine-hills-entry-test.vercel.app";
const ET_EMAIL = process.env.ENTRYTEST_EMAIL || "admin@pinehills.edu.pk";
const ET_PASS = process.env.ENTRYTEST_PASSWORD || "PineHills@BSN2026";

const titleCase = (s: string) =>
  String(s || "").toLowerCase().split(" ").map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");

interface EtRow {
  id: string; referenceNumber: string; fullName: string; fatherName?: string;
  rollNumber?: string; cnicMasked?: string; whatsapp?: string;
  score: number; percentage: number; totalMarks?: number; attempted?: number;
  createdAt?: string;
  sectionBreakdown?: { section: string; score: number; total: number; correct: number; attempted: number }[];
}

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  return json({ entryTestSync: db.entryTestSync, count: db.entryTests.length });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!["SUPREME_MD", "ADMISSION", "PRINCIPAL", "ACCOUNTS", "HR"].includes(user.role)) {
    return json({ error: "Forbidden" }, 403);
  }

  const db = await getDB();
  try {
    // 1 — login
    const login = await fetch(`${ET_BASE}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: ET_EMAIL, password: ET_PASS }),
      signal: AbortSignal.timeout(15000),
    });
    if (!login.ok) throw new Error(`entry-test login ${login.status}`);
    const setCookie = login.headers.get("set-cookie") || "";
    const cookie = setCookie.split(";")[0].trim();

    // 2 — fetch all results (paged)
    const rows: EtRow[] = [];
    for (let page = 1; page <= 10; page++) {
      const res = await fetch(`${ET_BASE}/api/admin/results?pageSize=100&page=${page}`, {
        headers: { cookie },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`results ${res.status}`);
      const d = await res.json() as { rows?: EtRow[]; total?: number };
      rows.push(...(d.rows || []));
      if (!d.rows || d.rows.length < 100) break;
    }

    // 3 — upsert
    const syncAt = new Date().toISOString();
    let added = 0;
    for (const r of rows) {
      const exist = db.entryTests.find(t => t.referenceNumber === r.referenceNumber);
      if (exist) {
        exist.percentage = r.percentage;
        exist.score = r.score;
        exist.totalMarks = r.totalMarks || exist.totalMarks;
        exist.sections = r.sectionBreakdown;
        continue;
      }
      const item: EntryTestResult = {
        id: id("et"),
        referenceNumber: r.referenceNumber,
        fullName: titleCase(r.fullName),
        fatherName: titleCase(r.fatherName || ""),
        rollNumber: r.rollNumber || "",
        cnicMasked: r.cnicMasked || "",
        whatsapp: r.whatsapp || "",
        score: r.score,
        percentage: r.percentage,
        totalMarks: r.totalMarks || 100,
        attempted: r.attempted || 100,
        submittedAt: r.createdAt,
        sections: r.sectionBreakdown,
        syncedAt: syncAt,
      };
      db.entryTests.push(item);
      added++;
    }

    db.entryTests.sort((a, b) => b.percentage - a.percentage);
    db.entryTestSync = { lastSyncAt: syncAt };
    await saveDB(db);
    return json({ ok: true, total: db.entryTests.length, added });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "entry-test sync failed";
    db.entryTestSync = { ...(db.entryTestSync || {}), lastError: msg };
    await saveDB(db);
    return json({ ok: false, error: msg }, 502);
  }
}
