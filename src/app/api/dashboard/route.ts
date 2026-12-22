import { getDB } from "@/lib/store";
import { sessionFrom, json } from "@/lib/auth";
import { PROGRAM_COLORS } from "@/lib/format";
import { PROGRAMS } from "@/lib/types";

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const db = await getDB();
  const active = db.students.filter(s => s.status === "Enrolled");
  const activeStaff = db.staff.filter(s => s.status !== "Resigned");

  // attendance stats for today & last 14 days chart
  const dates = [...new Set(db.attendance.map(a => a.date))].sort();
  const last14 = dates.slice(-14);
  const trend = last14.map(d => {
    const recs = db.attendance.filter(a => a.date === d);
    const present = recs.filter(a => a.status === "PRESENT" || a.status === "LATE").length;
    return { date: d.slice(5), rate: recs.length ? Math.round((present / recs.length) * 100) : 0 };
  });

  const latestDate = dates[dates.length - 1];
  const todayRecs = latestDate ? db.attendance.filter(a => a.date === latestDate) : [];
  const todayPresent = todayRecs.filter(a => a.status === "PRESENT" || a.status === "LATE").length;
  const attendanceToday = todayRecs.length ? Math.round((todayPresent / todayRecs.length) * 100) : 0;

  // students by program
  const byProgram = [...new Set(db.students.map(s => s.program))].map(p => ({
    name: p, value: db.students.filter(s => s.program === p).length,
    color: PROGRAM_COLORS[p] || "#777",
  }));

  // finance (ERP-synced ledger is the single source of truth)
  const collected = db.fees.filter(f => f.status === "PAID").reduce((a, f) => a + f.amount - f.discount, 0);
  const pending = db.fees.filter(f => f.status === "PENDING").reduce((a, f) => a + f.amount - f.discount, 0);
  const overdue = db.fees.filter(f => f.status === "OVERDUE").reduce((a, f) => a + f.amount - f.discount, 0);
  const payroll = activeStaff.reduce((a, s) => a + s.salary, 0);
  const spent = db.expenses.reduce((a, e) => a + e.amount, 0);

  // entry-test pipeline (real candidates from the Pine Hills Entry Test software)
  const topCandidates = [...db.entryTests].sort((a, b) => b.percentage - a.percentage).slice(0, 3)
    .map(t => ({ name: t.fullName, percentage: t.percentage, ref: t.referenceNumber }));
  const newAdmissions = db.students.filter(s => s.status === "New Admission").length;

  // role-specific portal data
  let portal: Record<string, unknown> | undefined;
  if (user.role === "STUDENT" && user.rollNo) {
    const me = db.students.find(s => s.rollNo === user.rollNo);
    if (me) {
      const myAtt = db.attendance.filter(a => a.studentId === me.id);
      const present = myAtt.filter(a => a.status === "PRESENT" || a.status === "LATE").length;
      const myFees = db.fees.filter(f => f.studentId === me.id);
      const myResults = db.testResults.filter(r => r.studentId === me.id);
      portal = {
        program: me.program, semester: me.semester,
        attendanceRate: myAtt.length ? Math.round((present / myAtt.length) * 100) : 0,
        feesDue: myFees.filter(f => f.status !== "PAID").reduce((a, f) => a + f.amount - f.discount, 0),
        recentResults: myResults.slice(-5).reverse(),
        myAnnouncements: db.announcements.filter(a => a.audience !== "STAFF").slice(0, 3),
      };
    }
  }
  if (user.role === "PARENT") {
    const me = db.students.find(s => s.rollNo === "PH-261030-9939");
    if (me) {
      const myAtt = db.attendance.filter(a => a.studentId === me.id);
      const present = myAtt.filter(a => a.status === "PRESENT" || a.status === "LATE").length;
      portal = {
        child: me.name, program: me.program, semester: me.semester,
        attendanceRate: myAtt.length ? Math.round((present / myAtt.length) * 100) : 0,
        feesDue: db.fees.filter(f => f.studentId === me.id && f.status !== "PAID").reduce((a, f) => a + f.amount - f.discount, 0),
      };
    }
  }

  return json({
    stats: {
      students: active.length,
      totalStudents: db.students.length,
      staff: activeStaff.length,
      attendanceToday,
      attendanceDate: latestDate,
      collected, pending, overdue, payroll,
      spent,
      net: collected - spent,
      entryTests: db.entryTests.length,
      newAdmissions,
      erpSyncedAt: db.erpSync?.lastSyncAt || null,
      programs: PROGRAMS.length,
      tests: db.tests.length,
      pendingLeaves: db.leaves.filter(l => l.status === "Pending").length,
      visitorsToday: db.visitors.filter(v => v.checkIn.slice(0, 10) === new Date().toISOString().slice(0, 10)).length,
    },
    trend,
    byProgram,
    lowStock: db.inventory.filter(i => i.qty < i.minQty),
    announcements: db.announcements.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)).slice(0, 4),
    recentFees: db.fees.filter(f => f.status === "PAID").sort((a, b) => (b.paidAt || "").localeCompare(a.paidAt || "")).slice(0, 6),
    topCandidates,
    notifications: db.notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6),
    portal,
  });
}
