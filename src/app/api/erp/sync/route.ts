// ============================================================
// POST /api/erp/sync — live-sync the CMS with the Phin-ERP
// production vault (md clearance). Logs in server-side, pulls
// every income + expense entry, and upserts them as REAL CMS
// records (fees, expenses, students). New ERP entries appear
// here automatically — the ledger is always the single truth.
// GET returns the current sync state.
// ============================================================
import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { Fee } from "@/lib/types";

const ERP_BASE = process.env.ERP_BASE_URL || "https://phine-erp.vercel.app";
const ERP_EMAIL = process.env.ERP_MD_EMAIL || "md@pinehills.com";
const ERP_PASS = process.env.ERP_MD_PASSWORD || "md12345";

const PROGRAM_MAP: Record<string, string> = {
  "BS Nursing (Generic)": "BS Nursing (Generic)",
  "Post-RN BSN": "Post RN BSN",
  "Post RN BSN": "Post RN BSN",
  "Anesthesia": "BS Anesthesia Technology",
  "LHV": "Lady Health Visitor (LHV)",
};

const titleCase = (s: string) =>
  String(s || "").toLowerCase().split(" ").map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");

function feeItemToType(label: string): Fee["type"] {
  if (/admission/i.test(label)) return "Admission";
  if (/tuition/i.test(label)) return "Tuition";
  if (/exam/i.test(label)) return "Exam";
  if (/hostel/i.test(label)) return "Hostel";
  if (/transport/i.test(label)) return "Transport";
  return "Other";
}

async function erpLogin(): Promise<string | null> {
  try {
    const res = await fetch(`${ERP_BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: ERP_EMAIL, password: ERP_PASS }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const setCookie = res.headers.get("set-cookie") || "";
    const first = setCookie.split(";")[0];
    if (!first.includes("=")) return null;
    return first.trim();
  } catch {
    return null;
  }
}

interface ErpIncome {
  tokenNo: string; studentName: string; fatherName?: string | null; program: string;
  semester?: string; feeItemsJson?: { label: string; amount: number }[] | string;
  totalAmount: number; stampedAt: string; createdByEmail?: string;
}
interface ErpExpense {
  id: string; category: string; itemName: string; amount: number;
  note?: string | null; spentOn?: string; stampedAt: string;
}

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  return json({ erpSync: db.erpSync });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!["SUPREME_MD", "ACCOUNTS", "HR", "ADMISSION", "PRINCIPAL"].includes(user.role)) {
    return json({ error: "Forbidden" }, 403);
  }

  const db = await getDB();
  const cookie = await erpLogin();
  if (!cookie) {
    db.erpSync = { ...db.erpSync, lastError: "Could not reach Phin-ERP vault" };
    await saveDB(db);
    return json({ ok: false, error: "ERP unreachable" }, 502);
  }

  try {
    const res = await fetch(`${ERP_BASE}/api/backup`, {
      headers: { cookie },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`vault ${res.status}`);
    const vault = await res.json() as { income?: ErpIncome[]; expenses?: ErpExpense[] };
    const income = Array.isArray(vault.income) ? vault.income : [];
    const expenses = Array.isArray(vault.expenses) ? vault.expenses : [];

    // ---------- income → students + fees ----------
    let newFees = 0, newStudents = 0;
    for (const inc of income) {
      if (db.fees.some(f => f.source === "ERP" && f.receiptNo?.startsWith(inc.tokenNo))) continue;
      const prog = PROGRAM_MAP[inc.program] || inc.program;
      let stu = db.students.find(s => s.erpToken === inc.tokenNo);
      if (!stu) {
        stu = {
          id: id("stu"),
          rollNo: inc.tokenNo,
          name: titleCase(inc.studentName),
          fatherName: titleCase(String(inc.fatherName || "").replace(/^husband:\s*/i, "")),
          program: prog,
          semester: "1st",
          gender: /bibi|fatima|neum|salma|laraib/i.test(inc.studentName) ? "Female" : "Male",
          phone: "", guardianPhone: "", email: "", address: "",
          status: "Enrolled",
          admissionDate: new Date(inc.stampedAt).toISOString().slice(0, 10),
          source: "ERP",
          erpToken: inc.tokenNo,
          subjects: [],
          resultNote: `Registered via Phin-ERP · token ${inc.tokenNo} · PKR ${Number(inc.totalAmount).toLocaleString("en-PK")}`,
        };
        db.students.push(stu);
        newStudents++;
      }
      const items = Array.isArray(inc.feeItemsJson) ? inc.feeItemsJson : [];
      const src = items.length ? items : [{ label: "Fee Payment", amount: Number(inc.totalAmount) }];
      src.forEach((item, k) => {
        db.fees.push({
          id: id("fee"),
          studentId: stu!.id,
          studentName: stu!.name,
          rollNo: inc.tokenNo,
          program: prog,
          title: item.label || "Fee Payment",
          type: feeItemToType(item.label || ""),
          amount: Number(item.amount) || 0,
          discount: 0,
          month: new Date(inc.stampedAt).toISOString().slice(0, 7),
          dueDate: new Date(inc.stampedAt).toISOString().slice(0, 10),
          status: "PAID",
          method: "Cash",
          receiptNo: k === 0 ? inc.tokenNo : `${inc.tokenNo}-${k + 1}`,
          paidAt: new Date(inc.stampedAt).toISOString(),
          createdAt: new Date(inc.stampedAt).toISOString(),
          source: "ERP",
        });
        newFees++;
      });
    }

    // ---------- expenses ----------
    let newExp = 0;
    for (const e of expenses) {
      const spentOn = new Date(e.spentOn || e.stampedAt).toISOString().slice(0, 10);
      const amount = Number(e.amount) || 0;
      if (db.expenses.some(x => x.erpId === e.id)) continue;
      // vault may re-key expense ids (timestamp → cuid) — never duplicate on
      // content: same ERP category + item + amount + date is the same entry.
      if (db.expenses.some(x =>
        x.source === "ERP" && x.category === e.category &&
        x.itemName === e.itemName && x.amount === amount && x.spentOn === spentOn,
      )) continue;
      db.expenses.push({
        id: id("exp"),
        category: e.category,
        itemName: e.itemName,
        amount,
        note: e.note || undefined,
        spentOn,
        createdAt: new Date(e.stampedAt).toISOString(),
        source: "ERP",
        erpId: e.id,
      });
      newExp++;
    }

    db.erpSync = {
      lastSyncAt: new Date().toISOString(),
      autoSync: db.erpSync?.autoSync ?? true,
      incomeTotal: income.reduce((a, i) => a + (Number(i.totalAmount) || 0), 0),
      expenseTotal: expenses.reduce((a, e) => a + (Number(e.amount) || 0), 0),
      entriesSynced: income.length,
    };
    await saveDB(db);
    return json({ ok: true, newStudents, newFees, newExpenses: newExp, totals: db.erpSync });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "sync failed";
    db.erpSync = { ...db.erpSync, lastError: msg };
    await saveDB(db);
    return json({ ok: false, error: msg }, 502);
  }
}
