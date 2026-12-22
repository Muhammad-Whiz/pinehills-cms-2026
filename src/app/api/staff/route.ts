import { getDB, saveDB, id } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import type { StaffCategory } from "@/lib/types";

const CATEGORIES: StaffCategory[] = ["Lecturer", "Class Four", "Guard", "Administration", "Other"];

/** Sensible designation defaults when HR does not pick one explicitly */
const DEFAULT_DESIG: Record<StaffCategory, string> = {
  Lecturer: "Lecturer",
  "Class Four": "Class Four Staff",
  Guard: "Security Guard",
  Administration: "Admin Officer",
  Other: "Staff",
};

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const q = new URL(req.url).searchParams.get("q")?.toLowerCase() || "";
  const db = await getDB();
  let list = db.staff;
  if (q) list = list.filter(s => [s.name, s.empCode, s.designation, s.department].join(" ").toLowerCase().includes(q));
  return json({ staff: list.sort((a, b) => a.empCode.localeCompare(b.empCode)) });
}

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "HR", "ACCOUNTS"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const body = await req.json().catch(() => null);
  if (!body) return json({ error: "Invalid payload" }, 400);
  const db = await getDB();
  const maxNum = db.staff.reduce((mx, s) => Math.max(mx, Number(s.empCode.replace(/\D/g, "")) || 0), 0);
  const num = maxNum + 1;
  const rawName = typeof body.name === "string" ? body.name.trim() : "";
  // An empty name creates a numbered placeholder (auto-named, filled by HR later)
  const placeholder = rawName ? body.placeholder !== false : true;
  const category = (CATEGORIES.includes(body.category) ? body.category : "Other") as StaffCategory;
  const member = {
    id: id("stf"),
    empCode: `EMP-${String(num).padStart(3, "0")}`,
    name: rawName || `Employee ${String(num).padStart(3, "0")}`,
    designation: String(body.designation || DEFAULT_DESIG[category]),
    category,
    department: String(body.department || "Administration"),
    placeholder,
    phone: String(body.phone || ""),
    email: String(body.email || ""),
    salary: Number(body.salary) || 0,
    joinDate: body.joinDate || (rawName ? new Date().toISOString().slice(0, 10) : ""),
    status: (body.status === "On Leave" ? "On Leave" : body.status === "Resigned" ? "Resigned" : "Active") as "Active" | "On Leave" | "Resigned",
  };
  db.staff.push(member);
  await saveDB(db);
  return json({ staff: member }, 201);
}
