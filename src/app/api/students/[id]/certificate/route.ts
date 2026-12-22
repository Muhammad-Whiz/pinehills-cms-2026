// ============================================================
// PINE HILLS CMS 2026 — Official Student Certificate
// GET /api/students/[id]/certificate?kind=enrollment|character
// A4 LANDSCAPE, Harvard/Oxford design language: triple-rule
// frame, Oxford corner brackets, gold-sealed stamp, Pinyon
// Script elite signature. (Design ported from entry-test Task 8.)
// ============================================================
import { getDB } from "@/lib/store";
import { sessionFrom } from "@/lib/auth";
import {
  baseDoc, embedLogo, docFrame, docFooter, officialStamp, signatureBlock,
  INK, PINE, PINE_DEEP, GOLD, GOLD_SOFT, FAINT,
} from "@/lib/pdf";

const W = 841.89, H = 595.28; // A4 landscape

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const kind = new URL(req.url).searchParams.get("kind") === "character" ? "character" : "enrollment";
  const db = await getDB();
  const student = db.students.find(s => s.id === id || s.rollNo === id);
  if (!student) return new Response("Student not found", { status: 404 });

  if ((user.role === "STUDENT" || user.role === "PARENT") && user.rollNo !== student.rollNo) {
    return new Response("Forbidden", { status: 403 });
  }

  const { pdf, f } = await baseDoc();
  const page = pdf.addPage([W, H]);
  const logo = await embedLogo(pdf);
  docFrame(page, W, H);

  // ---- top: crest + wordmark centered ----
  const cx = W / 2;
  if (logo) {
    const lw = 58;
    const lh = (logo.height / logo.width) * lw;
    page.drawImage(logo, { x: cx - lw / 2, y: H - 118, width: lw, height: lh });
  }
  page.drawText("PINE HILLS INSTITUTE", { x: cx - f.serifBold.widthOfTextAtSize("PINE HILLS INSTITUTE", 21) / 2, y: H - 138, size: 21, font: f.serifBold, color: PINE_DEEP });
  const inst = "OF NURSING & ALLIED HEALTH SCIENCES · ABBOTTABAD";
  page.drawText(inst, { x: cx - f.sansBold.widthOfTextAtSize(inst, 8.4) / 2, y: H - 152, size: 8.4, font: f.sansBold, color: INK });

  // gold divider with diamond
  const divY = H - 166;
  page.drawLine({ start: { x: cx - 180, y: divY }, end: { x: cx - 10, y: divY }, thickness: 1, color: GOLD, opacity: 0.9 });
  page.drawLine({ start: { x: cx + 10, y: divY }, end: { x: cx + 180, y: divY }, thickness: 1, color: GOLD, opacity: 0.9 });
  page.drawCircle({ x: cx, y: divY, size: 2.6, color: GOLD });

  // ---- title ----
  const title = kind === "character" ? "CHARACTER CERTIFICATE" : "CERTIFICATE OF ENROLLMENT";
  page.drawText(title, { x: cx - f.sansBold.widthOfTextAtSize(title, 16.5) / 2, y: H - 202, size: 16.5, font: f.sansBold, color: PINE });

  const body1 = kind === "character"
    ? "This is to certify that the following candidate has remained a student of this Institute"
    : "This is to certify that the following candidate is a bona fide student of this Institute";
  const body2 = kind === "character"
    ? "and left with a satisfactory academic and disciplinary record, bearing good moral character."
    : "and is currently pursuing the programme of study stated herein, in good academic standing.";

  [body1, body2].forEach((l, i) =>
    page.drawText(l, { x: cx - f.serif.widthOfTextAtSize(l, 10.6) / 2, y: H - 232 - i * 15, size: 10.6, font: f.serif, color: INK }),
  );

  // ---- name band ----
  const nameY = H - 306;
  page.drawText("MR./MS.", { x: cx - f.sansBold.widthOfTextAtSize("MR./MS.", 7.4) / 2, y: nameY + 34, size: 7.4, font: f.sansBold, color: FAINT });
  // name size adaptive
  let nameSize = 34;
  let nw = f.elite.widthOfTextAtSize(student.name, nameSize);
  if (nw > 560) { nameSize = Math.max(24, (560 / nw) * nameSize); nw = f.elite.widthOfTextAtSize(student.name, nameSize); }
  page.drawText(student.name, { x: cx - nw / 2, y: nameY, size: nameSize, font: f.elite, color: INK });
  // under-rule
  page.drawLine({ start: { x: cx - 250, y: nameY - 12 }, end: { x: cx + 250, y: nameY - 12 }, thickness: 0.9, color: GOLD, opacity: 0.9 });

  // s/o d/o + program rows
  const details: [string, string][] = [
    [`${student.gender === "Female" ? "D/o" : "S/o"} ${student.fatherName}`, `Roll No  ${student.rollNo}`],
    [`Programme  ${student.program} — ${student.semester} semester`, `Status  ${student.status} · since ${student.admissionDate}`],
  ];
  details.forEach(([l, r], i) => {
    const yy = nameY - 44 - i * 26;
    page.drawText(l, { x: 120, y: yy, size: 10.2, font: f.serif, color: INK });
    page.drawText(r, { x: W - 120 - f.serif.widthOfTextAtSize(r, 10.2), y: yy, size: 10.2, font: f.serif, color: INK });
    page.drawLine({ start: { x: 120, y: yy - 8 }, end: { x: W - 120, y: yy - 8 }, thickness: 0.4, color: FAINT, opacity: 0.4 });
  });

  // ---- seal + signature band (mirrors entry-test Task 8 layout) ----
  const bandY = 118;
  officialStamp({ pdf, f }, page, cx - 210, bandY + 20, 0.82, -9, true);
  // date block left
  const dateStr = new Date().toLocaleDateString("en-PK", { day: "2-digit", month: "long", year: "numeric" });
  page.drawText("DATE OF ISSUE", { x: cx - 320, y: bandY - 22, size: 7, font: f.sansBold, color: FAINT });
  page.drawText(dateStr, { x: cx - 320, y: bandY - 38, size: 11, font: f.serif, color: INK });
  page.drawText("Ref: CMS/CERT", { x: cx - 320, y: bandY - 52, size: 7.4, font: f.sans, color: FAINT });

  signatureBlock(page, f, W - 84, bandY + 26, 230, {
    name: "Harmain Ghani",
    title: kind === "character" ? "Director · Character Board" : "Director",
    org: null,
  });

  // center motto between stamp and signature
  const motto = "PER ADUA AD ALTIORA · MANDIAN · ABBOTTABAD";
  page.drawText(motto, { x: cx - f.sans.widthOfTextAtSize(motto, 7) / 2, y: bandY + 8, size: 7, font: f.sans, color: GOLD, opacity: 0.95 });
  page.drawRectangle({ x: cx - 90, y: bandY + 2, width: 180, height: 1.1, color: GOLD_SOFT, opacity: 0.7 });

  docFooter(page, f, W, kind === "character"
    ? "Character certificate issued on institute letterhead — valid for six months from date of issue."
    : "Enrollment certificate issued on institute letterhead — verify with the registrar when required.");

  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${kind === "character" ? "Character" : "Enrollment"}-${student.rollNo.replace(/\s/g, "")}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
