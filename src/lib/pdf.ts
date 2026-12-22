// ============================================================
// PINE HILLS CMS 2026 — Official document engine (pdf-lib)
// Harvard/Oxford inspired design language:
//  • triple-rule frame + Oxford corner brackets
//  • gold-ringed oxblood official seal with laurel ticks
//  • Pinyon Script elite signature
// Used by: fee voucher, fee receipt, salary slip, letters.
// ============================================================
import { PDFDocument, StandardFonts, rgb, PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { PINYON_B64 } from "@/assets/pinyon";
import { LOGO_PNG_B64 } from "@/assets/logo-b64";

export const INK = rgb(0.10, 0.13, 0.11);        // near-black green ink
export const PINE = rgb(0.05, 0.36, 0.27);       // deep pine green
export const PINE_DEEP = rgb(0.02, 0.20, 0.15);
export const GOLD = rgb(0.72, 0.56, 0.18);       // antique gold
export const GOLD_SOFT = rgb(0.82, 0.69, 0.38);
export const OXBLOOD = rgb(0.44, 0.09, 0.12);
export const PAPER = rgb(1, 1, 1);
export const FAINT = rgb(0.55, 0.58, 0.56);
export const HAIR = rgb(0.78, 0.80, 0.78);
export const SIGNATURE_INK = rgb(0.11, 0.11, 0.27);

export interface Fonts {
  serif: PDFFont; serifSemi: PDFFont; serifBold: PDFFont;
  sans: PDFFont; sansSemi: PDFFont; sansBold: PDFFont;
  elite: PDFFont;
}

export async function baseDoc(): Promise<{ pdf: PDFDocument; f: Fonts }> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [serif, serifBold, sans, sansBold, elite] = await Promise.all([
    pdf.embedFont(StandardFonts.TimesRoman),
    pdf.embedFont(StandardFonts.TimesRomanBold),
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
    pdf.embedFont(await cryptoFont()),
  ]);
  const serifSemi = serif, sansSemi = sans;
  return { pdf, f: { serif, serifSemi, serifBold, sans, sansSemi, sansBold, elite } };
}

async function cryptoFont(): Promise<Buffer> {
  return Buffer.from(PINYON_B64, "base64");
}

export async function embedLogo(pdf: PDFDocument): Promise<PDFImage | null> {
  try {
    return await pdf.embedPng(Buffer.from(LOGO_PNG_B64, "base64"));
  } catch {
    return null;
  }
}

// ---------- primitives ----------

/** Official oxblood seal ringed in gold with laurel diamond ticks. */
export function officialStamp(
  ctx: { pdf: PDFDocument; f: Fonts },
  page: PDFPage,
  cx: number, cy: number, scale: number, rotDeg: number, goldSeal: boolean,
): void {
  const pageRef = page;
  const r = 46 * scale;
  const rot = (rotDeg * Math.PI) / 180;
  const ink = OXBLOOD;
  // oxblood double ring
  pageRef.drawCircle({ x: cx, y: cy, size: r, borderColor: ink, borderWidth: 2.6 * scale, opacity: 0, borderOpacity: 0.92 });
  pageRef.drawCircle({ x: cx, y: cy, size: r - 3.4 * scale, borderColor: ink, borderWidth: 0.9 * scale, opacity: 0, borderOpacity: 0.85 });
  if (goldSeal) {
    pageRef.drawCircle({ x: cx, y: cy, size: r + 4.2 * scale, borderColor: GOLD, borderWidth: 1.5 * scale, opacity: 0, borderOpacity: 0.95 });
    pageRef.drawCircle({ x: cx, y: cy, size: r + 6.8 * scale, borderColor: GOLD_SOFT, borderWidth: 0.55 * scale, opacity: 0, borderOpacity: 0.9 });
    // 12 laurel diamond ticks
    for (let i = 0; i < 12; i++) {
      const a = rot + (i * Math.PI) / 6;
      const px = cx + Math.cos(a) * (r + 5.5 * scale);
      const py = cy + Math.sin(a) * (r + 5.5 * scale);
      const s = 1.9 * scale;
      pageRef.drawCircle({ x: px, y: py, size: s, color: GOLD, opacity: 0.95 });
    }
  }
  // center text
  const f = ctx.f;
  const txt = "PINE HILLS";
  const txt2 = "INSTITUTE OF NURSING";
  const txt3 = "AND ALLIED HEALTH SCIENCES";
  const sz1 = 7.4 * scale, sz2 = 4.6 * scale, sz3 = 3.6 * scale;
  const w1 = f.sansBold.widthOfTextAtSize(txt, sz1);
  const w2 = f.sans.widthOfTextAtSize(txt2, sz2);
  const w3 = f.sans.widthOfTextAtSize(txt3, sz3);
  pageRef.drawText(txt, { x: cx - w1 / 2, y: cy + 6 * scale, size: sz1, font: f.sansBold, color: ink });
  pageRef.drawText(txt2, { x: cx - w2 / 2, y: cy - 1.5 * scale, size: sz2, font: f.sans, color: ink });
  pageRef.drawText(txt3, { x: cx - w3 / 2, y: cy - 7 * scale, size: sz3, font: f.sans, color: ink });
  pageRef.drawLine({ start: { x: cx - r * 0.62, y: cy + 13.5 * scale }, end: { x: cx + r * 0.62, y: cy + 13.5 * scale }, thickness: 0.7 * scale, color: ink, opacity: 0.8 });
  pageRef.drawLine({ start: { x: cx - r * 0.62, y: cy - 10.5 * scale }, end: { x: cx + r * 0.62, y: cy - 10.5 * scale }, thickness: 0.7 * scale, color: ink, opacity: 0.8 });
  pageRef.drawText("ABBOTTABAD", { x: cx - f.sans.widthOfTextAtSize("ABBOTTABAD", 3.8 * scale) / 2, y: cy - 15 * scale, size: 3.8 * scale, font: f.sansBold, color: ink });
}

/** Elite Pinyon-Script signature with title line. */
export function signatureBlock(
  page: PDFPage,
  f: Fonts,
  xRight: number, yBaseline: number, width: number,
  opts: { name: string; title: string; org?: string | null },
): void {
  const nameSize = 24;
  const w = f.elite.widthOfTextAtSize(opts.name, nameSize);
  const size = w > width ? Math.max(15, (width / w) * nameSize) : nameSize;
  const xCenter = xRight - width / 2;
  const nw = f.elite.widthOfTextAtSize(opts.name, size);
  page.drawText(opts.name, { x: xCenter - nw / 2, y: yBaseline + 14, size, font: f.elite, color: SIGNATURE_INK });
  page.drawLine({ start: { x: xRight - width, y: yBaseline }, end: { x: xRight, y: yBaseline }, thickness: 0.8, color: INK, opacity: 0.75 });
  const t1 = opts.title;
  const t2 = opts.org === null ? "" : (opts.org || "Pine Hills Institute of Nursing & Allied Health Sciences");
  const s1 = 7.2, s2 = 6.2;
  page.drawText(t1, { x: xCenter - f.sansBold.widthOfTextAtSize(t1, s1) / 2, y: yBaseline - 10, size: s1, font: f.sansBold, color: INK });
  if (t2) {
    const wrapped = wrapText(t2, f.sans, s2, width);
    wrapped.slice(0, 2).forEach((line, i) => {
      page.drawText(line, { x: xCenter - f.sans.widthOfTextAtSize(line, s2) / 2, y: yBaseline - 20 - i * 8, size: s2, font: f.sans, color: FAINT });
    });
  }
}

export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) > maxWidth && cur) { lines.push(cur); cur = w; }
    else cur = test;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""]; // never return an empty array — callers index lines[0]
}

/** Triple-rule frame with Oxford corner brackets. */
export function docFrame(page: PDFPage, W: number, H: number): void {
  const m = 26;
  // outer hairline
  page.drawRectangle({ x: m - 6, y: m - 6, width: W - 2 * (m - 6), height: H - 2 * (m - 6), borderColor: HAIR, borderWidth: 0.7 });
  // pine rule
  page.drawRectangle({ x: m, y: m, width: W - 2 * m, height: H - 2 * m, borderColor: PINE, borderWidth: 1.6 });
  // gold hairline inside
  page.drawRectangle({ x: m + 5, y: m + 5, width: W - 2 * m - 10, height: H - 2 * m - 10, borderColor: GOLD_SOFT, borderWidth: 0.6 });
  // Oxford corner brackets (gold, top-left & bottom-right emphasis)
  const b = 16;
  page.drawLine({ start: { x: m - 6, y: m - 6 + b }, end: { x: m - 6, y: m - 6 }, thickness: 2.2, color: GOLD });
  page.drawLine({ start: { x: m - 6, y: m - 6 }, end: { x: m - 6 + b, y: m - 6 }, thickness: 2.2, color: GOLD });
  page.drawLine({ start: { x: W - m + 6, y: H - m + 6 - b }, end: { x: W - m + 6, y: H - m + 6 }, thickness: 2.2, color: GOLD });
  page.drawLine({ start: { x: W - m + 6, y: H - m + 6 }, end: { x: W - m + 6 - b, y: H - m + 6 }, thickness: 2.2, color: GOLD });
}

/** Document header: crest + wordmark + doc title. */
export function docHeader(
  page: PDFPage, pdf: PDFDocument, f: Fonts,
  logo: PDFImage | null, W: number, H: number,
  docTitle: string, docSub: string, refNo: string,
): number {
  let y = H - 96;
  if (logo) {
    const lw = 56;
    const lh = (logo.height / logo.width) * lw;
    page.drawImage(logo, { x: 64, y: y - lh + 8, width: lw, height: lh });
  }
  const cx = 64 + (logo ? 74 : 0);
  page.drawText("PINE HILLS", { x: cx, y: y + 16, size: 17, font: f.serifBold, color: PINE_DEEP });
  page.drawText("INSTITUTE OF NURSING & ALLIED HEALTH SCIENCES", { x: cx, y: y + 2, size: 7.6, font: f.sansBold, color: INK });
  page.drawText("Recognized · Affiliated · Abbottabad, Khyber Pakhtunkhwa", { x: cx, y: y - 9, size: 6.6, font: f.sans, color: FAINT });
  // right: doc kind
  page.drawText(docTitle.toUpperCase(), { x: W - 64 - f.sansBold.widthOfTextAtSize(docTitle.toUpperCase(), 12), y: y + 10, size: 12, font: f.sansBold, color: PINE });
  page.drawText(docSub, { x: W - 64 - f.sans.widthOfTextAtSize(docSub, 7.6), y: y - 4, size: 7.6, font: f.sans, color: FAINT });
  page.drawText(refNo, { x: W - 64 - f.sans.widthOfTextAtSize(refNo, 7.6), y: y - 15, size: 7.6, font: f.sans, color: FAINT });
  // divider
  const divY = y - 30;
  page.drawLine({ start: { x: 64, y: divY }, end: { x: W - 64, y: divY }, thickness: 1.1, color: PINE, opacity: 0.85 });
  page.drawLine({ start: { x: 64, y: divY - 3 }, end: { x: W - 64, y: divY - 3 }, thickness: 0.5, color: GOLD, opacity: 0.9 });
  return divY - 28;
}

/** Footer with page meta + address. */
export function docFooter(page: PDFPage, f: Fonts, W: number, note: string): void {
  const H = page.getHeight();
  page.drawLine({ start: { x: 64, y: 64 }, end: { x: W - 64, y: 64 }, thickness: 0.5, color: HAIR });
  page.drawText("Pine Hills Institute of Nursing & Allied Health Sciences · Mandian, Abbottabad, KP, Pakistan · +92 992 382210", {
    x: 64, y: 50, size: 6.8, font: f.sans, color: FAINT,
  });
  if (note) page.drawText(note, { x: 64, y: 38, size: 6.4, font: f.sans, color: FAINT });
  page.drawText("Generated by Pine Hills CMS 2026", {
    x: W - 64 - f.sans.widthOfTextAtSize("Generated by Pine Hills CMS 2026", 6.4), y: 38, size: 6.4, font: f.sans, color: FAINT,
  });
  void H;
}

export function labelValue(
  page: import("pdf-lib").PDFPage, f: Fonts,
  x: number, y: number, label: string, value: string, valueSize = 11,
): void {
  page.drawText(label.toUpperCase(), { x, y, size: 6.6, font: f.sansBold, color: FAINT });
  page.drawText(value, { x, y: y - 15, size: valueSize, font: f.serif, color: INK });
}

export function moneyRow(
  page: PDFPage, f: Fonts,
  x: number, y: number, w: number, label: string, amount: string,
  opts?: { bold?: boolean; color?: ReturnType<typeof rgb> },
): void {
  const size = 10.5;
  page.drawText(label, { x, y, size, font: opts?.bold ? f.sansBold : f.serif, color: opts?.color || INK });
  const aw = f.serifBold.widthOfTextAtSize(amount, size);
  page.drawText(amount, { x: x + w - aw, y, size, font: f.serifBold, color: opts?.color || INK });
  page.drawLine({ start: { x, y: y - 6 }, end: { x: x + w, y: y - 6 }, thickness: 0.4, color: HAIR });
}
