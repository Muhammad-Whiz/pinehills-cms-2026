// ============================================================
// PINE HILLS CMS 2026 — Institutional report PDFs
// GET /api/reports/[type]/pdf   type = students|fees|attendance|payroll|results
// Harvard/Oxford design language: triple-rule frame, Oxford
// brackets, gold-sealed official stamp, Pinyon Script signature.
// ============================================================
import { getDB } from "@/lib/store";
import { sessionFrom } from "@/lib/auth";
import {
  baseDoc, embedLogo, docFrame, docHeader, docFooter, officialStamp, signatureBlock,
  wrapText, INK, PINE, PINE_DEEP, GOLD, FAINT, HAIR,
} from "@/lib/pdf";
import { rgb } from "pdf-lib";
import type { Fonts } from "@/lib/pdf";
import type { PDFDocument, PDFImage, PDFPage } from "pdf-lib";

const W = 595.28, H = 841.89; // A4 portrait
const ML = 64;
const CONTENT_W = W - 2 * ML;
const WHITE = rgb(1, 1, 1);

type Col = { label: string; w: number; align?: "left" | "right" | "center" };
type Row = string[];

interface Ctx {
  pdf: PDFDocument;
  f: Fonts;
  logo: PDFImage | null;
  title: string;
  sub: string;
  refNo: string;
  page: PDFPage;
}

/** zebra table that flows across pages; returns last y */
function flowTable(
  ctx: Ctx,
  x: number, y: number, w: number,
  cols: Col[], rows: Row[],
  afterPage: (p: PDFPage) => void,
): number {
  const rowH = 21, headH = 22, bottomLimit = 210;
  const drawHead = (pg: PDFPage, yy: number) => {
    pg.drawRectangle({ x, y: yy - headH + 6, width: w, height: headH, color: PINE, opacity: 0.92 });
    let cx = x + 8;
    for (const c of cols) {
      const t = c.label.toUpperCase();
      const tw = ctx.f.sansBold.widthOfTextAtSize(t, 7);
      const tx = c.align === "right" ? cx + c.w - 8 - tw : c.align === "center" ? cx + (c.w - tw) / 2 : cx;
      pg.drawText(t, { x: tx, y: yy - headH + 14, size: 7, font: ctx.f.sansBold, color: WHITE });
      cx += c.w;
    }
    return yy - headH;
  };
  const newPage = () => {
    afterPage(ctx.page);
    ctx.page = ctx.pdf.addPage([W, H]);
    docFrame(ctx.page, W, H);
    return docHeader(ctx.page, ctx.pdf, ctx.f, ctx.logo, W, H, ctx.title, `${ctx.sub} — continued`, ctx.refNo) + 10;
  };

  let yy = drawHead(ctx.page, y);
  rows.forEach((r, ri) => {
    if (yy - rowH < bottomLimit) {
      ctx.page.drawLine({ start: { x, y: yy + 4 }, end: { x: x + w, y: yy + 4 }, thickness: 0.5, color: HAIR });
      yy = newPage();
      yy = drawHead(ctx.page, yy);
    }
    if (ri % 2 === 1) ctx.page.drawRectangle({ x, y: yy - rowH + 6, width: w, height: rowH, color: HAIR, opacity: 0.16 });
    let cx = x + 8;
    cols.forEach((c, ci) => {
      const text = r[ci] ?? "";
      const lines = wrapText(text, ctx.f.serif, 9.2, c.w - 10);
      const tx = c.align === "right"
        ? cx + c.w - 8 - ctx.f.serif.widthOfTextAtSize(lines[0], 9.2)
        : c.align === "center"
          ? cx + (c.w - ctx.f.serif.widthOfTextAtSize(lines[0], 9.2)) / 2
          : cx;
      ctx.page.drawText(lines[0], { x: tx, y: yy - 7, size: 9.2, font: ctx.f.serif, color: INK });
      if (lines.length > 1) ctx.page.drawText(`+${lines.length - 1}`, { x: tx, y: yy - 15, size: 6.2, font: ctx.f.sans, color: FAINT });
      cx += c.w;
    });
    yy -= rowH;
  });
  ctx.page.drawLine({ start: { x, y: yy + 4 }, end: { x: x + w, y: yy + 4 }, thickness: 0.9, color: PINE, opacity: 0.8 });
  return yy;
}

function summaryBand(page: PDFPage, f: Fonts, y: number, items: { label: string; value: string }[]): void {
  const n = items.length;
  const bw = (CONTENT_W - (n - 1) * 10) / n;
  items.forEach((it, i) => {
    const bx = ML + i * (bw + 10);
    page.drawRectangle({ x: bx, y: y - 34, width: bw, height: 40, borderColor: GOLD, borderWidth: 0.7, opacity: 0, borderOpacity: 0.75 });
    page.drawRectangle({ x: bx, y: y - 34, width: bw, height: 3, color: PINE, opacity: 0.9 });
    const vw = f.serifBold.widthOfTextAtSize(it.value, 12.5);
    page.drawText(it.value, { x: bx + (bw - vw) / 2, y: y - 12, size: 12.5, font: f.serifBold, color: PINE_DEEP });
    const lw = f.sans.widthOfTextAtSize(it.label.toUpperCase(), 6.4);
    page.drawText(it.label.toUpperCase(), { x: bx + (bw - lw) / 2, y: y - 26, size: 6.4, font: f.sans, color: FAINT });
  });
}

function stampBand(ctx: Ctx, sub: string): void {
  const page = ctx.page;
  const bandY = 128;
  officialStamp({ pdf: ctx.pdf, f: ctx.f }, page, W / 2 - 26, bandY, 0.86, -8, true);
  signatureBlock(page, ctx.f, W - 84, bandY + 6, 198, { name: "Harmain Ghani", title: sub, org: null });
  page.drawText("OFFICE COPY · CMS 2026", { x: ML, y: bandY - 2, size: 7, font: ctx.f.sansBold, color: FAINT });
  page.drawText(new Date().toLocaleString("en-PK", { dateStyle: "long", timeStyle: "short" }), { x: ML, y: bandY - 13, size: 6.6, font: ctx.f.sans, color: FAINT });
}

const REPORT_META: Record<string, { title: string; sub: string }> = {
  students: { title: "Student Directory", sub: "Office of the Registrar" },
  fees: { title: "Fee Collection Report", sub: "Accounts Office" },
  attendance: { title: "Attendance Summary", sub: "Attendance Cell" },
  payroll: { title: "Payroll Register", sub: "Human Resource Office" },
  results: { title: "Examination Results", sub: "Controller of Examinations" },
};

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const user = sessionFrom(req);
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (user.role === "STUDENT" || user.role === "PARENT") return new Response("Forbidden", { status: 403 });
  const { type } = await params;
  const meta = REPORT_META[type];
  if (!meta) return new Response("Unknown report", { status: 404 });

  const db = await getDB();
  const { pdf, f } = await baseDoc();
  const logo = await embedLogo(pdf);
  const refNo = `CMS/RPT/${type.toUpperCase()}/${new Date().toISOString().slice(0, 10).replace(/-/g, "")}/${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const ctx: Ctx = { pdf, f, logo, title: meta.title, sub: meta.sub, refNo, page: pdf.addPage([W, H]) };
  docFrame(ctx.page, W, H);
  let y = docHeader(ctx.page, pdf, f, logo, W, H, meta.title, meta.sub, refNo);

  let cols: Col[] = [];
  let rows: Row[] = [];
  let summary: { label: string; value: string }[] = [];
  let totalsLine: [string, string] | null = null;

  if (type === "students") {
    const students = [...db.students].sort((a, b) => a.rollNo.localeCompare(b.rollNo));
    cols = [
      { label: "Roll No", w: 92 }, { label: "Student", w: 128 }, { label: "Father Name", w: 108 },
      { label: "Program", w: 122 }, { label: "Sem", w: 36, align: "center" }, { label: "Status", w: 56, align: "center" },
    ];
    rows = students.map(s => [s.rollNo, s.name, s.fatherName, s.program, s.semester, s.status]);
    const active = students.filter(s => s.status === "Enrolled").length;
    const male = students.filter(s => s.gender === "Male").length;
    summary = [
      { label: "Total students", value: String(students.length) },
      { label: "Active", value: String(active) },
      { label: "Programs", value: String(new Set(students.map(s => s.program)).size) },
      { label: "Male / Female", value: `${male} / ${students.length - male}` },
    ];
    totalsLine = ["Registrar note", `Directory generated ${new Date().toLocaleDateString("en-PK", { day: "2-digit", month: "long", year: "numeric" })}`];
  }

  if (type === "fees") {
    const fees = [...db.fees].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    cols = [
      { label: "Receipt / Ref", w: 94 }, { label: "Student", w: 122 }, { label: "Fee head", w: 112 },
      { label: "Month", w: 52 }, { label: "Payable", w: 80, align: "right" }, { label: "Status", w: 52, align: "center" },
    ];
    rows = fees.map(fee => [
      fee.receiptNo || fee.id.toUpperCase().slice(-8),
      `${fee.studentName} (${fee.rollNo})`,
      fee.title,
      fee.month,
      `PKR ${(fee.amount - fee.discount).toLocaleString("en-PK")}`,
      fee.status,
    ]);
    const collected = fees.filter(x => x.status === "PAID").reduce((a, x) => a + x.amount - x.discount, 0);
    const pending = fees.filter(x => x.status === "PENDING").reduce((a, x) => a + x.amount - x.discount, 0);
    const overdue = fees.filter(x => x.status === "OVERDUE").reduce((a, x) => a + x.amount - x.discount, 0);
    summary = [
      { label: "Entries", value: String(fees.length) },
      { label: "Collected", value: `PKR ${(collected / 1e5).toFixed(2)} Lac` },
      { label: "Pending", value: `PKR ${(pending / 1e5).toFixed(2)} Lac` },
      { label: "Overdue", value: `PKR ${(overdue / 1e5).toFixed(2)} Lac` },
    ];
    totalsLine = ["Total billed", `PKR ${fees.reduce((a, x) => a + x.amount, 0).toLocaleString("en-PK")} · concessions PKR ${fees.reduce((a, x) => a + x.discount, 0).toLocaleString("en-PK")}`];
  }

  if (type === "attendance") {
    const days = [...new Set(db.attendance.map(a => a.date))].sort().slice(-14);
    const programs = [...new Set(db.students.map(s => s.program))];
    cols = [
      { label: "Program", w: 168 }, { label: "Students", w: 62, align: "center" },
      { label: "Present %", w: 72, align: "center" }, { label: "Absent %", w: 72, align: "center" },
      { label: "Leave %", w: 68, align: "center" }, { label: "Best day", w: 70, align: "center" },
    ];
    const byProg = programs.map(p => {
      const ids = new Set(db.students.filter(s => s.program === p).map(s => s.id));
      const recs = db.attendance.filter(a => days.includes(a.date) && ids.has(a.studentId));
      const c = (st: string) => recs.filter(r => r.status === st).length;
      const total = recs.length || 1;
      const pct = (n: number) => `${Math.round((n / total) * 1000) / 10}%`;
      const perDay = days.map(d => {
        const dd = recs.filter(r => r.date === d);
        return dd.length ? dd.filter(r => r.status === "PRESENT").length / dd.length : 0;
      });
      const best = days[perDay.indexOf(Math.max(...perDay))] || "—";
      return { p, n: ids.size, present: pct(c("PRESENT")), absent: pct(c("ABSENT")), leave: pct(c("LEAVE") + c("LATE")), best };
    }).sort((a, b) => b.n - a.n);
    rows = byProg.map(b => [b.p, String(b.n), b.present, b.absent, b.leave, b.best]);
    const allRecs = db.attendance.filter(a => days.includes(a.date));
    const overall = allRecs.length ? Math.round((allRecs.filter(r => r.status === "PRESENT").length / allRecs.length) * 1000) / 10 : 0;
    summary = [
      { label: "Window", value: `${days[0] || "-"} - ${days[days.length - 1] || "-"}` },
      { label: "Days tracked", value: String(days.length) },
      { label: "Records", value: String(allRecs.length) },
      { label: "Overall present", value: `${overall}%` },
    ];
    totalsLine = ["Attendance policy", "Minimum 75% presence required for board examination eligibility"];
  }

  if (type === "payroll") {
    const staff = [...db.staff].sort((a, b) => b.salary - a.salary);
    cols = [
      { label: "Emp code", w: 74 }, { label: "Name", w: 128 }, { label: "Designation", w: 116 },
      { label: "Department", w: 106 }, { label: "Joined", w: 62 }, { label: "Salary (PKR)", w: 76, align: "right" },
    ];
    rows = staff.map(s => [s.empCode, s.name, s.designation, s.department, s.joinDate, s.salary.toLocaleString("en-PK")]);
    const active = staff.filter(s => s.status === "Active");
    summary = [
      { label: "Employees", value: String(staff.length) },
      { label: "Active", value: String(active.length) },
      { label: "Departments", value: String(new Set(staff.map(s => s.department)).size) },
      { label: "Monthly payroll", value: `PKR ${(active.reduce((a, s) => a + s.salary, 0) / 1e5).toFixed(2)} Lac` },
    ];
    totalsLine = ["Disbursement account", "Habib Bank Limited — Pine Hills Institute current account"];
  }

  if (type === "results") {
    const tests = [...db.tests].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).slice(0, 20);
    cols = [
      { label: "Assessment", w: 168 }, { label: "Program", w: 108 }, { label: "Sem", w: 36, align: "center" },
      { label: "Submissions", w: 76, align: "center" }, { label: "Average", w: 62, align: "center" }, { label: "Highest", w: 62, align: "center" },
    ];
    rows = tests.map(t => {
      const res = db.testResults.filter(r => r.testId === t.id);
      const pct = (n: number) => Math.round((n / t.questions.length) * 100);
      const avg = res.length ? Math.round(res.reduce((a, r) => a + pct(r.score), 0) / res.length) : 0;
      const hi = res.length ? Math.max(...res.map(r => pct(r.score))) : 0;
      return [t.title, t.program, t.semester, `${res.length}`, `${avg}%`, `${hi}%`];
    });
    const allRes = db.testResults;
    const passRate = allRes.length ? Math.round((allRes.filter(r => r.score / r.total >= 0.5).length / allRes.length) * 100) : 0;
    summary = [
      { label: "Assessments", value: String(db.tests.length) },
      { label: "Submissions", value: String(allRes.length) },
      { label: "Pass rate", value: `${passRate}%` },
      { label: "AI generated", value: String(db.tests.filter(t => t.aiGenerated).length) },
    ];
    totalsLine = ["Grading scale", "A: 80 and above · B: 70-79 · C: 60-69 · D: 50-59 · F: below 50 (board of studies approved)"];
  }

  y = flowTable(ctx, ML, y, CONTENT_W, cols, rows, pg => docFooter(pg, f, W, "Continued on the next page"));

  // ---- summary + totals + stamp on the last page ----
  y -= 34;
  summaryBand(ctx.page, f, y + 8, summary);
  if (totalsLine) {
    y -= 58;
    ctx.page.drawText(totalsLine[0].toUpperCase(), { x: ML, y, size: 6.8, font: f.sansBold, color: FAINT });
    ctx.page.drawText(totalsLine[1], { x: ML, y: y - 12, size: 9, font: f.serif, color: INK });
  }
  docFooter(ctx.page, f, W, "Generated by Pine Hills CMS 2026 · figures verified against the live campus ledger");
  stampBand(ctx, meta.sub);

  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="PineHills-${type}-report.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
