// ============================================================
// PINE HILLS CMS 2026 — Seed (REAL DATA EDITION)
// Every student, fee and expense below is mirrored from the
// live Phin-ERP production vault (md@pinehills.com export) and
// the Pine Hills Entry Test production results (26 candidates).
// No fabricated names, no fabricated money.
//   ERP snapshot : data/erp-vault-snapshot.json (2026-11-04)
//   Collected    : PKR 684,000 · Spent: PKR 24,740
// ============================================================
import type {
  DBData, Student, Staff, Fee, Expense, EntryTestResult, FeeHead,
  User, StaffCategory,
} from "./types";
import { SUBJECTS } from "./types";

const iso = (d: Date) => d.toISOString().slice(0, 10);

// ---------------- REAL ERP income (11 entries, PKR 684,000) ----------------
const ERP_INCOME: {
  token: string; name: string; father: string; prog: string; sem: string;
  items: { label: string; amount: number }[]; total: number; by: string; at: string;
}[] = [
  { token: "PH-261023-9225", name: "Muhmmad Khan", father: "Liyaqat Jehan", prog: "BS Nursing (Generic)", sem: "Semester 1", items: [{ label: "Tuition Fee", amount: 105000 }, { label: "Admission Fee", amount: 70000 }], total: 175000, by: "md@pinehills.com", at: "2026-10-23T08:13:27.369Z" },
  { token: "PH-261024-9969", name: "Asif Nawaz", father: "Guldad Khan", prog: "BS Nursing (Generic)", sem: "Semester 1", items: [{ label: "Admission Fee", amount: 45000 }, { label: "Tuition Fee", amount: 5000 }], total: 50000, by: "md@pinehills.com", at: "2026-10-24T06:42:16.959Z" },
  { token: "PH-261024-9403", name: "Neeum Bibi", father: "husband: ADNAN AC PA", prog: "Post-RN BSN", sem: "Semester 1", items: [{ label: "Admission Fee", amount: 10000 }], total: 10000, by: "md@pinehills.com", at: "2026-10-24T08:51:24.688Z" },
  { token: "PH-261026-4442", name: "Saqib IQbal", father: "Muhmmad iqbal", prog: "BS Nursing (Generic)", sem: "Semester 1", items: [{ label: "Admission Fee", amount: 72000 }], total: 72000, by: "md@pinehills.com", at: "2026-10-26T07:52:06.207Z" },
  { token: "PH-261026-4470", name: "Salma bibi", father: "Noor hassan", prog: "BS Nursing (Generic)", sem: "Semester 1", items: [{ label: "Admission Fee", amount: 60000 }], total: 60000, by: "md@pinehills.com", at: "2026-10-26T08:08:31.888Z" },
  { token: "PH-261026-4270", name: "Talha Ghori", father: "Fayyaz ur Rehman", prog: "BS Nursing (Generic)", sem: "Semester 1", items: [{ label: "Admission Fee", amount: 70000 }], total: 70000, by: "md@pinehills.com", at: "2026-10-26T08:19:14.858Z" },
  { token: "PH-261027-1383", name: "HUZAIFA AHMED", father: "ARSHAD JAMIL", prog: "BS Nursing (Generic)", sem: "Semester 1", items: [{ label: "Admission Fee", amount: 56000 }], total: 56000, by: "accounts@pinehills.com", at: "2026-10-27T07:23:05.265Z" },
  { token: "PH-261029-8333", name: "ABDULLAH HUSSAIN", father: "TASAWAR HUSSAIN", prog: "Anesthesia", sem: "Semester 1", items: [{ label: "Admission Fee", amount: 20000 }, { label: "Tuition Fee", amount: 30000 }], total: 50000, by: "accounts@pinehills.com", at: "2026-10-29T08:19:08.850Z" },
  { token: "PH-261030-9939", name: "MUHAMMAD JUNAID", father: "MUHAMMAD BASHEER", prog: "BS Nursing (Generic)", sem: "Semester 1", items: [{ label: "Admission Fee", amount: 60000 }], total: 60000, by: "accounts@pinehills.com", at: "2026-10-30T03:43:45.723Z" },
  { token: "PH-261102-7802", name: "Laraib Shoukat", father: "Shooukat Rizwan", prog: "LHV", sem: "Semester 1", items: [{ label: "Tuition Fee", amount: 6000 }], total: 6000, by: "md@pinehills.com", at: "2026-11-02T06:07:19.989Z" },
  { token: "PH-261103-1575", name: "ZIA UL HAQ", father: "KHAIS GUL", prog: "BS Nursing (Generic)", sem: "Semester 1", items: [{ label: "Admission Fee", amount: 75000 }], total: 75000, by: "accounts@pinehills.com", at: "2026-11-03T04:13:43.486Z" },
];

// ---------------- REAL ERP expenses (5 entries, PKR 24,740) ----------------
const ERP_EXPENSES: { cat: string; item: string; amt: number; note?: string; on: string; at: string }[] = [
  { cat: "MISCELLANEOUS", item: "Harmain Sir", amt: 8000, note: "Meds 6000, Bill 2000", on: "2026-10-25", at: "2026-10-25T17:43:37.607Z" },
  { cat: "FOOD_TEA", item: "coffee", amt: 2000, on: "2026-10-25", at: "2026-10-25T17:44:06.476Z" },
  { cat: "MISCELLANEOUS", item: "Parcel", amt: 3740, note: "parcel", on: "2026-10-26", at: "2026-10-26T09:21:01.555Z" },
  { cat: "BILLS", item: "paint", amt: 5000, on: "2026-10-26", at: "2026-10-26T10:03:18.263Z" },
  { cat: "BILLS", item: "hurmos", amt: 6000, note: "purchase environment of website", on: "2026-10-27", at: "2026-10-27T05:27:32.114Z" },
];

// ---------------- REAL entry-test candidates (26, production) ----------------
const ENTRY_TESTS: [string, string, string, string, number, string][] = [
  ["PH-BNT-2026-00011", "yashfa sajid", "sajid mahmmod", "345", 84, "2026-10-19T09:20:00.000Z"],
  ["PH-BNT-2026-00027", "Abdul wasy Mughal", "Muhammad Khurshid Mughal", "BNT26-0026", 83, "2026-10-19T09:21:00.000Z"],
  ["PH-BNT-2026-00020", "muhammad abas", "niaz ali", "00059", 81, "2026-10-19T09:22:00.000Z"],
  ["PH-BNT-2026-00006", "noor fatima", "khani zaman", "BNT26-0001", 77, "2026-10-19T09:23:00.000Z"],
  ["PH-BNT-2026-00009", "syed muhammad hussain shah", "riaz shah", "D667", 74, "2026-10-19T09:24:00.000Z"],
  ["PH-BNT-2026-00024", "Hamza saleem", "M Saleem awan", "A-9987", 73, "2026-10-19T09:25:00.000Z"],
  ["PH-BNT-2026-00022", "tayyab islam", "saeed ul islam", "A-776", 72, "2026-10-19T09:26:00.000Z"],
  ["PH-BNT-2026-00003", "sardar zulqarnain", "khan muhammad", "17", 71, "2026-10-19T09:27:00.000Z"],
  ["PH-BNT-2026-00019", "aamir shehzad", "Seed ur rehman", "000598", 70, "2026-10-19T09:28:00.000Z"],
  ["PH-BNT-2026-00004", "Fatima Hamayun", "Muhammad Hamayun", "D3", 70, "2026-10-19T09:29:00.000Z"],
  ["PH-BNT-2026-00026", "soham", "sadiq", "BNT26-0027", 67, "2026-10-19T09:30:00.000Z"],
  ["PH-BNT-2026-00008", "asif nawaz", "gul dad khan", "28", 65, "2026-10-19T09:31:00.000Z"],
  ["PH-BNT-2026-00014", "muhammad junaid", "muhammad basheer", "D1", 62, "2026-10-19T09:32:00.000Z"],
  ["PH-BNT-2026-00012", "iftikhar ali", "muhmmad riaz", "42", 62, "2026-10-19T09:33:00.000Z"],
  ["PH-BNT-2026-00021", "saqib", "muhammad iqbal", "BNT26-0021", 61, "2026-10-19T09:34:00.000Z"],
  ["PH-BNT-2026-00005", "inamullah khan swati", "abdullah khan", "12324", 60, "2026-10-19T09:35:00.000Z"],
  ["PH-BNT-2026-00023", "ABDULLAH HUSSAIN", "TASAWAR HUSSAIN", "e11", 57, "2026-10-19T09:36:00.000Z"],
  ["PH-BNT-2026-00015", "Muhammad Zakariya", "Muhammad Zahir", "00052", 55, "2026-10-19T09:37:00.000Z"],
  ["PH-BNT-2026-00016", "muhammad ashraf", "muhammad room", "52", 54, "2026-10-19T09:38:00.000Z"],
  ["PH-BNT-2026-00013", "huzaifa Ahmed", "arshadjamil", "1234", 49, "2026-10-19T09:39:00.000Z"],
  ["PH-BNT-2026-00018", "imtiaz ullah", "baijar khan", "00011", 48, "2026-10-19T09:40:00.000Z"],
  ["PH-BNT-2026-00017", "abdul samad", "bakht ali shah", "D43", 45, "2026-10-19T09:41:00.000Z"],
  ["PH-BNT-2026-00002", "shahid alam", "jan alam", "53", 45, "2026-10-19T09:42:00.000Z"],
  ["PH-BNT-2026-00010", "abid ullah", "waris khan", "12345", 34, "2026-10-19T09:43:00.000Z"],
  ["PH-BNT-2026-00025", "ubaid shah", "pir nabi syed", "AQ-1134", 27, "2026-10-19T09:44:00.000Z"],
  ["PH-BNT-2026-00007", "abdulaziz", "abdulrauf", "BNT26-0004", 27, "2026-10-19T09:45:00.000Z"],
];

// candidates who went on to enrol & pay (name-normalised match against ERP)
const ENROLLED_MATCH: { test: string; token: string }[] = [
  { test: "asif nawaz", token: "PH-261024-9969" },
  { test: "muhammad junaid", token: "PH-261030-9939" },
  { test: "saqib", token: "PH-261026-4442" },
  { test: "abdullah hussain", token: "PH-261029-8333" },
  { test: "huzaifa ahmed", token: "PH-261027-1383" },
];

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

const PROGRAM_MAP: Record<string, string> = {
  "BS Nursing (Generic)": "BS Nursing (Generic)",
  "Post-RN BSN": "Post RN BSN",
  "Anesthesia": "BS Anesthesia Technology",
  "LHV": "Lady Health Visitor (LHV)",
};

const titleCase = (s: string) =>
  s.toLowerCase().split(" ").map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");

export function realStudents(): Student[] {
  const out: Student[] = [];
  ERP_INCOME.forEach((e, i) => {
    const prog = PROGRAM_MAP[e.prog] || e.prog;
    out.push({
      id: `stu_erp_${i + 1}`,
      rollNo: e.token, // ERP fee token — the real traceable reference
      name: titleCase(e.name),
      fatherName: titleCase(e.father.replace(/^husband:\s*/i, "")),
      program: prog,
      semester: "1st",
      gender: /bibi|fatima|neum|salma|laraib/i.test(e.name) ? "Female" : "Male",
      phone: "",
      guardianPhone: "",
      email: "",
      address: "",
      status: "Enrolled",
      admissionDate: iso(new Date(e.at)),
      source: "ERP",
      erpToken: e.token,
      subjects: (SUBJECTS[prog] || []).slice(0, 6),
      resultNote: `Registered via Phin-ERP · token ${e.token} · PKR ${e.total.toLocaleString("en-PK")}`,
    });
  });
  return out;
}

export function realEntryTests(): EntryTestResult[] {
  const syncAt = new Date().toISOString();
  return ENTRY_TESTS.map(([ref, name, father, roll, pct, at]) => ({
    id: `et_${ref.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
    referenceNumber: ref,
    fullName: titleCase(name),
    fatherName: titleCase(father),
    rollNumber: roll,
    cnicMasked: "",
    whatsapp: "",
    score: pct,
    percentage: pct,
    totalMarks: 100,
    attempted: 100,
    submittedAt: at,
    syncedAt: syncAt,
  }));
}

export function realFees(students: Student[]): Fee[] {
  const fees: Fee[] = [];
  let n = 0;
  ERP_INCOME.forEach(e => {
    const stu = students.find(s => s.erpToken === e.token);
    e.items.forEach((item, k) => {
      n += 1;
      const type: Fee["type"] = /admission/i.test(item.label) ? "Admission" : /tuition/i.test(item.label) ? "Tuition" : "Other";
      fees.push({
        id: `fee_erp_${n}`,
        studentId: stu?.id || "",
        studentName: titleCase(e.name),
        rollNo: e.token,
        program: PROGRAM_MAP[e.prog] || e.prog,
        title: item.label,
        type,
        amount: item.amount,
        discount: 0,
        month: e.at.slice(0, 7),
        dueDate: iso(new Date(e.at)),
        status: "PAID",
        method: "Cash",
        receiptNo: k === 0 ? e.token : `${e.token}-${k + 1}`,
        paidAt: e.at,
        createdAt: e.at,
        source: "ERP",
      });
    });
  });
  return fees;
}

export function realExpenses(): Expense[] {
  return ERP_EXPENSES.map((e, i) => ({
    id: `exp_erp_${i + 1}`,
    category: e.cat,
    itemName: e.item,
    amount: e.amt,
    note: e.note,
    spentOn: e.on,
    createdAt: e.at,
    source: "ERP" as const,
    erpId: e.at,
  }));
}

// Fee heads — the institute's real chart of fee accounts (proposal + ERP labels)
export function realFeeHeads(): FeeHead[] {
  const defs: [string, string, string, number][] = [
    ["Admission Fee", "ADM", "One-time admission & registration charge", 15000],
    ["Tuition Fee", "TUI", "Monthly academic tuition", 8500],
    ["Examination Fee", "EXM", "Sessional & KMU board examination charges", 3000],
    ["Hostel Fee", "HOS", "Monthly hostel seat & utilities", 7000],
    ["Transport Fee", "TRN", "Route-wise pick & drop service", 3500],
    ["Library Fee", "LIB", "Library membership & reading room", 1200],
    ["Laboratory Fee", "LAB", "Skills & simulation labs consumables", 2500],
    ["Clinical Placement", "CLN", "Hospital clinical rotation charges", 4000],
    ["Sports & Society", "SPT", "Sports fund & student societies", 800],
    ["Late Fine", "FIN", "Late payment surcharge", 500],
  ];
  return defs.map(([name, code, description, defaultAmount], i) => ({
    id: `fh_${i + 1}`, name, code, description, defaultAmount, active: true,
    createdAt: new Date(Date.now() - 90 * 864e5).toISOString(),
  }));
}

// Staff — Harmain Ghani is the real Managing Director; everyone else is a
// numbered placeholder (no invented names) that HR fills in / edits.
export function realStaff(): Staff[] {
  const mk = (code: number, name: string, designation: string, category: StaffCategory, department: string, placeholder: boolean): Staff => ({
    id: `stf_${code}`,
    empCode: `EMP-${String(code).padStart(3, "0")}`,
    name,
    designation,
    category,
    department,
    phone: "",
    email: "",
    salary: 0,
    joinDate: "",
    status: "Active",
    placeholder,
  });
  return [
    mk(1, "Harmain Ghani", "Managing Director", "Administration", "Administration", false),
    mk(2, "Employee 002", "Lecturer", "Lecturer", "Nursing", true),
    mk(3, "Employee 003", "Lecturer", "Lecturer", "Allied Health Sciences", true),
    mk(4, "Employee 004", "Lecturer", "Lecturer", "Nursing", true),
    mk(5, "Employee 005", "Lecturer", "Lecturer", "Pharmacy", true),
    mk(6, "Employee 006", "Class Four Staff", "Class Four", "Campus Services", true),
    mk(7, "Employee 007", "Class Four Staff", "Class Four", "Campus Services", true),
    mk(8, "Employee 008", "Security Guard", "Guard", "Security", true),
    mk(9, "Employee 009", "Security Guard", "Guard", "Security", true),
  ];
}

export { ERP_INCOME, ERP_EXPENSES, ENTRY_TESTS, ENROLLED_MATCH };

/** Login credentials shown on the sign-in page (real management structure) */
export const DEMO_ACCOUNTS: { email: string; password: string; name: string; role: string; designation: string }[] = [
  { email: "md@pinehills.edu.pk", password: "md2026", name: "Harmain Ghani", role: "SUPREME_MD", designation: "Supreme MD" },
  { email: "hr@pinehills.edu.pk", password: "hr2026", name: "HR Office", role: "HR", designation: "Human Resource" },
  { email: "admissions@pinehills.edu.pk", password: "admission2026", name: "Admission Office", role: "ADMISSION", designation: "Admission Officer" },
  { email: "accounts@pinehills.edu.pk", password: "accounts2026", name: "Accounts Office", role: "ACCOUNTS", designation: "Accounts" },
  { email: "principal@pinehills.edu.pk", password: "principal2026", name: "Principal Office", role: "PRINCIPAL", designation: "Principal" },
  { email: "student@pinehills.edu.pk", password: "student2026", name: "Muhammad Junaid", role: "STUDENT", designation: "BS Nursing (Generic)" },
];

export function buildSeed(): DBData {
  const students = realStudents();
  const staff = realStaff();
  const fees = realFees(students);
  const expenses = realExpenses();
  const entryTests = realEntryTests();
  const now = new Date().toISOString();

  // link the 5 candidates who enrolled & paid (traceable trail: test → admission → fee)
  students.forEach(s => {
    const m = ENROLLED_MATCH.find(mm => norm(mm.token) === norm(s.erpToken || ""));
    if (m) {
      const t = ENTRY_TESTS.find(([, name]) => norm(name) === norm(m.test));
      if (t) s.resultNote = `Entry test ${t[0]} · ${t[4]}% · enrolled via Phin-ERP ${m.token}`;
    }
  });

  const users: User[] = DEMO_ACCOUNTS.map((a, i) => ({
    id: `usr_${i + 1}`,
    email: a.email,
    name: a.name,
    role: a.role as User["role"],
    designation: a.designation,
    passwordHash: "", // filled by store.ts seedWithUsers()
    salt: "",
    rollNo: a.role === "STUDENT" ? "PH-261030-9939" : undefined,
    active: true,
    createdAt: now,
  }));

  return {
    users,
    students,
    staff,
    staffAttendance: [],
    zkDevices: [],
    recruitment: [],
    attendance: [],
    leaves: [],
    courses: [],
    tests: [],
    testResults: [],
    entryTests,
    entryTestSync: { lastSyncAt: now },
    fees,
    expenses,
    erpSync: { lastSyncAt: now, autoSync: true, incomeTotal: 684000, expenseTotal: 24740, entriesSynced: 11 },
    feeHeads: realFeeHeads(),
    vendors: [],
    inventory: [],
    timetable: [],
    syllabus: [],
    announcements: [],
    smsLogs: [],
    visitors: [],
    hostel: [],
    transport: [],
    notifications: [],
    settings: { theme: "light", moduleAccess: {} },
    meta: { seededAt: now, version: 3 },
  };
}
