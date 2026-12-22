// ============================================================
// PINE HILLS CMS 2026 — Detailed Marks Certificate (DMC)
// GET /api/students/[id]/dmc — official academic transcript
// built from the student's live test results.
// ============================================================
import { getDB } from "@/lib/store";
import { sessionFrom } from "@/lib/auth";
import {
  baseDoc, embedLogo, docFrame, docHeader, docFooter, officialStamp, signatureBlock,
  INK, PINE, PINE_DEEP, GOLD, FAINT, HAIR,
} from "@/lib/pdf";
import { rgb } from "pdf-lib";

const W = 595.28, H = 841.89;
const ML = 64;
const WHITE = rgb(1, 1, 1);
const OX = rgb(0.44, 0.09, 0.12);

function grade(pct: number): { g: string; color: ReturnType<typeof rgb> } {
  if (pct >= 80) return { g: "A", color: PINE_DEEP };
  if (pct >= 70) return { g: "B", color: PINE_DEEP };
  if (pct >= 60) return { g: "C", color: GOLD };
  if (pct >= 50) return { g: "D", color: GOLD };
  return { g: "F", color: OX };
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const db = await getDB();
  const student = db.students.find(s => s.id === id || s.rollNo === id);
  if (!student) return new Response("Student not found", { status: 404 });

  // students & parents may only view their own document
  if ((user.role === "STUDENT" || user.role === "PARENT") && user.rollNo !== student.rollNo) {
    return new Response("Forbidden", { status: 403 });
  }

  const results = db.testResults
    .filter(r => r.studentId === student.id)
    .map(r => {
      const test = db.tests.find(t => t.id === r.testId);
      const pct = r.total ? Math.round((r.score / r.total) * 1000) / 10 : 0;
      return { subject: test?.subject || test?.title || "General", title: test?.title || "Assessment", date: (r.submittedAt || "").slice(0, 10), score: r.score, total: r.total, pct };
    });

  const { pdf, f } = await baseDoc();
  const page = pdf.addPage([W, H]);
  const logo = await embedLogo(pdf);
  docFrame(page, W, H);
  const refNo = `CMS/DMC/${student.rollNo.replace(/[^A-Z0-9]/gi, "")}/${Date.now().toString(36).toUpperCase()}`;
  let y = docHeader(page, pdf, f, logo, W, H, "Detailed Marks Certificate", "Controller of Examinations", refNo);

  // ---- proclamation ----
  y -= 8;
  const lines = [
    "This is to certify that the candidate named below, bearing the official institute",
    "roll number, appeared in the assessments recorded herein at Pine Hills Institute",
    "of Nursing & Allied Health Sciences, Abbottabad, Khyber Pakhtunkhwa.",
  ];
  lines.forEach((l, i) => page.drawText(l, { x: W / 2 - f.serif.widthOfTextAtSize(l, 9.4) / 2, y: y - i * 13, size: 9.4, font: f.serif, color: INK }));

  // ---- particulars ----
  y -= 52;
  page.drawText("CANDIDATE PARTICULARS", { x: ML, y, size: 8, font: f.sansBold, color: PINE, opacity: 0.9 });
  y -= 10;
  const rows: [string, string][] = [
    ["Name of candidate", student.name],
    ["Father's name", student.fatherName],
    ["Roll number", student.rollNo],
    ["Programme", `${student.program} — ${student.semester} semester`],
    ["Gender / Status", `${student.gender} · ${student.status}`],
    ["Date of admission", student.admissionDate],
  ];
  rows.forEach(([k, v], i) => {
    if (i % 2 === 1) page.drawRectangle({ x: ML - 4, y: y - 4, width: W - 2 * ML + 8, height: 19, color: HAIR, opacity: 0.18 });
    y -= 19;
    page.drawText(k.toUpperCase(), { x: ML + 4, y: y + 4, size: 7, font: f.sansBold, color: FAINT });
    page.drawText(v, { x: ML + 150, y: y + 2, size: 10.5, font: f.serif, color: INK });
  });

  // ---- academic record table ----
  y -= 32;
  page.drawText("ACADEMIC RECORD", { x: ML, y, size: 8, font: f.sansBold, color: PINE, opacity: 0.9 });
  y -= 12;
  const colWs = [150, 150, 76, 60, 55];
  const colW = colWs.reduce((a, b) => a + b, 0);
  page.drawRectangle({ x: ML, y: y - 16, width: colW, height: 20, color: PINE, opacity: 0.92 });
  const heads = ["ASSESSMENT", "SUBJECT", "DATE", "SCORE", "GRADE"];
  let cx0 = ML + 6;
  colWs.forEach((cw, i) => {
    const tx = i >= 2 ? cx0 + (cw - f.sansBold.widthOfTextAtSize(heads[i], 6.8)) / 2 - 4 : cx0;
    page.drawText(heads[i], { x: tx, y: y - 9, size: 6.8, font: f.sansBold, color: WHITE });
    cx0 += cw;
  });
  y -= 20;

  if (results.length === 0) {
    page.drawText("No assessments recorded yet — the transcript populates as results are posted.", { x: ML + 6, y: y - 8, size: 9, font: f.serif, color: FAINT });
    y -= 26;
  }
  results.slice(0, 14).forEach((r, i) => {
    if (i % 2 === 1) page.drawRectangle({ x: ML, y: y - 18, width: colW, height: 20, color: HAIR, opacity: 0.16 });
    let cx = ML + 6;
    const cells = [r.title, r.subject, r.date, `${r.score}/${r.total}`];
    cells.forEach((c, ci) => {
      const txt = c.length > 28 ? `${c.slice(0, 27)}…` : c;
      page.drawText(txt, { x: cx, y: y - 7, size: 9, font: f.serif, color: INK });
      cx += colWs[ci];
    });
    const gr = grade(r.pct);
    page.drawText(gr.g, { x: cx + (55 - f.serifBold.widthOfTextAtSize(gr.g, 11)) / 2, y: y - 8, size: 11, font: f.serifBold, color: gr.color });
    y -= 20;
  });
  page.drawLine({ start: { x: ML, y: y + 2 }, end: { x: ML + colW, y: y + 2 }, thickness: 0.9, color: PINE, opacity: 0.8 });

  // ---- overall standing ----
  if (results.length > 0) {
    const avg = Math.round((results.reduce((a, r) => a + r.pct, 0) / results.length) * 10) / 10;
    y -= 40;
    page.drawRectangle({ x: ML - 4, y: y - 26, width: W - 2 * ML + 8, height: 44, color: PINE, opacity: 0.05 });
    page.drawText("OVERALL STANDING", { x: ML + 6, y: y - 2, size: 7, font: f.sansBold, color: FAINT });
    const verdict = `Aggregate ${avg}% — Grade ${grade(avg).g} · ${results.length} assessment${results.length > 1 ? "s" : ""} attempted · Result: ${avg >= 50 ? "PASS" : "FAIL"}`;
    page.drawText(verdict, { x: ML + 6, y: y - 18, size: 11.5, font: f.serifBold, color: PINE_DEEP });
  } else {
    y -= 34;
    page.drawText("RESULT: Provisional — awaiting first assessment cycle.", { x: ML + 6, y, size: 10, font: f.serifBold, color: GOLD });
  }

  // ---- stamp + signature ----
  const bandY = 128;
  officialStamp({ pdf, f }, page, W / 2 - 26, bandY, 0.9, -8, true);
  signatureBlock(page, f, W - 84, bandY + 6, 200, { name: "Harmain Ghani", title: "Controller of Examinations", org: null });
  page.drawText("ISSUED BY CMS 2026", { x: ML, y: bandY - 2, size: 7, font: f.sansBold, color: FAINT });
  page.drawText(new Date().toLocaleString("en-PK", { dateStyle: "long", timeStyle: "short" }), { x: ML, y: bandY - 13, size: 6.6, font: f.sans, color: FAINT });

  docFooter(page, f, W, "This DMC is valid only when embossed with the institute seal. Verify at the exam cell before use.");

  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="DMC-${student.rollNo.replace(/\s/g, "")}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
