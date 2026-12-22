// ============================================================
// PINE HILLS CMS 2026 — Entry Test Merit List (official PDF)
// GET /api/reports/entrytest/pdf
// "Pine Hills Entry Test 2026 — Merit List": candidates ranked
// by percentage with color-coded grades (Distinction / Pass /
// Fail), gold summary band, gold-sealed official stamp and
// Pinyon Script signature — same Harvard/Oxford design
// language as the institutional report family. Real results
// only, straight from the live document store.
// ============================================================
import { getDB } from "@/lib/store";
import { sessionFrom } from "@/lib/auth";
import {
  baseDoc, embedLogo, docFrame, docHeader, docFooter, officialStamp, signatureBlock,
  INK, PINE, PINE_DEEP, GOLD, GOLD_SOFT, FAINT, HAIR,
} from "@/lib/pdf";
import { rgb, type PDFFont, type RGB, type PDFDocument, type PDFImage, type PDFPage } from "pdf-lib";
import type { Fonts } from "@/lib/pdf";
import type { EntryTestResult } from "@/lib/types";

const W = 595.28, H = 841.89; // A4 portrait
const ML = 64;
const CONTENT_W = W - 2 * ML;
const WHITE = rgb(1, 1, 1);
const OX = rgb(0.44, 0.09, 0.12); // dark red for FAIL

// ---- WinAnsi safety: StandardFonts are CP1252; glyphs like →/≥ throw ----
const WA_OK = /[\x20-\x7E\xA0-\xFF\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178]/;
const WA_MAP: Record<string, string> = {
  "\u2192": "->", "\u2190": "<-", "\u2265": ">=", "\u2264": "<=", "\u00A0": " ",
};

function wa(v: unknown): string {
  let s = String(v ?? "");
  for (const [k, r] of Object.entries(WA_MAP)) s = s.split(k).join(r);
  let out = "";
  for (const ch of s) out += WA_OK.test(ch) ? ch : "";
  return out.trim();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : wa(iso);
}

function fmtPct(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** PASS-Distinction (dark green) / PASS (green) / FAIL (dark red) */
function grade(pct: number): { main: string; sub: string | null; color: RGB } {
  if (pct >= 70) return { main: "PASS", sub: "Distinction", color: PINE_DEEP };
  if (pct >= 50) return { main: "PASS", sub: null, color: PINE };
  return { main: "FAIL", sub: null, color: OX };
}

type Col = { label: string; w: number; align?: "left" | "right" | "center" };

type Cell = {
  t: string;
  color?: RGB;
  bold?: boolean;
  sans?: boolean;
  sub?: string;
  subColor?: RGB;
};

interface Ctx {
  pdf: PDFDocument;
  f: Fonts;
  logo: PDFImage | null;
  title: string;
  sub: string;
  refNo: string;
  page: PDFPage;
}

/** shrink a cell to one line where possible; wrap/truncate as last resort */
function fitCell(text: string, font: PDFFont, size: number, maxW: number): { size: number; text: string; more: number } {
  let s = size;
  while (s > 7 && font.widthOfTextAtSize(text, s) > maxW) s -= 0.2;
  if (font.widthOfTextAtSize(text, s) <= maxW) return { size: s, text, more: 0 };
  // wrap fallback: first line + "+n" indicator (mirrors the report family)
  const words = text.split(/\s+/).filter(Boolean);
  let cur = "";
  let i = 0;
  while (i < words.length) {
    const test = cur ? `${cur} ${words[i]}` : words[i];
    if (font.widthOfTextAtSize(test, 7.4) > maxW) {
      if (!cur) {
        // single word wider than the column — truncate it character-wise
        let t = "";
        for (const ch of words[i]) {
          if (font.widthOfTextAtSize(t + ch, 7.4) > maxW) break;
          t += ch;
        }
        cur = t;
        i++;
      }
      break;
    }
    cur = test;
    i++;
  }
  return { size: 7.4, text: cur, more: Math.max(0, words.length - i) };
}

/** Zebra merit ledger that flows across pages, with color-coded grades. */
function flowMerit(
  ctx: Ctx,
  x: number, y: number, w: number,
  cols: Col[], rows: Cell[][],
  afterPage: (p: PDFPage) => void,
): number {
  const rowH = 21, headH = 22, bottomLimit = 316;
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
      const cell = r[ci] || { t: "" };
      const text = wa(cell.t);
      const font = cell.sans ? (cell.bold ? ctx.f.sansBold : ctx.f.sans) : cell.bold ? ctx.f.serifBold : ctx.f.serif;
      const color = cell.color ?? INK;
      const fit = fitCell(text, font, 9.2, c.w - 10);
      const tx = c.align === "right"
        ? cx + c.w - 8 - font.widthOfTextAtSize(fit.text, fit.size)
        : c.align === "center"
          ? cx + (c.w - font.widthOfTextAtSize(fit.text, fit.size)) / 2
          : cx;
      const ty = cell.sub ? yy - 6.5 : yy - 7.5;
      ctx.page.drawText(fit.text, { x: tx, y: ty, size: fit.size, font, color });
      if (fit.more > 0) ctx.page.drawText(`+${fit.more}`, { x: tx, y: yy - 15, size: 6.2, font: ctx.f.sans, color: FAINT });
      if (cell.sub) {
        const stext = wa(cell.sub);
        const sw = ctx.f.serif.widthOfTextAtSize(stext, 7.8);
        const stx = c.align === "center" ? cx + (c.w - sw) / 2 : cx;
        ctx.page.drawText(stext, { x: stx, y: yy - 15.5, size: 7.8, font: ctx.f.serif, color: cell.subColor ?? color });
      }
      cx += c.w;
    });
    yy -= rowH;
  });
  ctx.page.drawLine({ start: { x, y: yy + 4 }, end: { x: x + w, y: yy + 4 }, thickness: 0.9, color: PINE, opacity: 0.8 });
  return yy;
}

/** Gold summary band — values auto-shrink so nothing overflows. */
function summaryBand(page: PDFPage, f: Fonts, y: number, items: { label: string; value: string }[]): void {
  const n = items.length;
  const bw = (CONTENT_W - (n - 1) * 10) / n;
  items.forEach((it, i) => {
    const bx = ML + i * (bw + 10);
    page.drawRectangle({ x: bx, y: y - 34, width: bw, height: 40, borderColor: GOLD, borderWidth: 0.7, opacity: 0, borderOpacity: 0.75 });
    page.drawRectangle({ x: bx, y: y - 34, width: bw, height: 3, color: PINE, opacity: 0.9 });
    let sz = 12.5;
    while (sz > 7 && f.serifBold.widthOfTextAtSize(it.value, sz) > bw - 10) sz -= 0.5;
    const vw = f.serifBold.widthOfTextAtSize(it.value, sz);
    page.drawText(it.value, { x: bx + (bw - vw) / 2, y: y - 12, size: sz, font: f.serifBold, color: PINE_DEEP });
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

export async function GET(req: Request) {
  const user = sessionFrom(req);
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (user.role === "STUDENT" || user.role === "PARENT") return new Response("Forbidden", { status: 403 });

  const db = await getDB();
  const results: EntryTestResult[] = [...db.entryTests].sort(
    (a, b) => b.percentage - a.percentage || b.score - a.score || a.fullName.localeCompare(b.fullName),
  );

  const { pdf, f } = await baseDoc();
  const logo = await embedLogo(pdf);
  const refNo = `CMS/RPT/ENT/${new Date().toISOString().slice(0, 10).replace(/-/g, "")}/${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const ctx: Ctx = { pdf, f, logo, title: "Merit List", sub: "Office of Admissions", refNo, page: pdf.addPage([W, H]) };
  docFrame(ctx.page, W, H);
  let y = docHeader(ctx.page, pdf, f, logo, W, H, ctx.title, ctx.sub, refNo);

  // ---- display heading: the full official title, centered ----
  y += 4;
  const bigTitle = "Pine Hills Entry Test 2026 — Merit List";
  const btW = f.serifBold.widthOfTextAtSize(bigTitle, 15.5);
  ctx.page.drawText(bigTitle, { x: (W - btW) / 2, y, size: 15.5, font: f.serifBold, color: PINE_DEEP });
  y -= 14;
  const kicker = "ORDER OF MERIT · PROVISIONAL · SUBJECT TO ADMISSION BOARD CONFIRMATION";
  const kW = f.sansBold.widthOfTextAtSize(kicker, 6.6);
  ctx.page.drawText(kicker, { x: (W - kW) / 2, y, size: 6.6, font: f.sansBold, color: GOLD });
  y -= 9;
  ctx.page.drawLine({ start: { x: W / 2 - 70, y }, end: { x: W / 2 + 70, y }, thickness: 0.6, color: GOLD_SOFT, opacity: 0.9 });
  y -= 16;

  // ---- merit table ----
  const cols: Col[] = [
    { label: "Merit", w: 34, align: "center" },
    { label: "Ref No", w: 92 },
    { label: "Candidate", w: 98 },
    { label: "Father", w: 92 },
    { label: "Roll", w: 50 },
    { label: "Score", w: 34, align: "center" },
    { label: "Grade", w: 67, align: "center" },
  ];

  const rows: Cell[][] = results.map((r, i) => {
    const g = grade(r.percentage);
    return [
      { t: String(i + 1), bold: i < 3, color: i < 3 ? PINE_DEEP : INK },
      { t: r.referenceNumber },
      { t: r.fullName, bold: i < 3 },
      { t: r.fatherName },
      { t: r.rollNumber },
      { t: `${fmtPct(r.percentage)}%`, bold: i < 3, color: i < 3 ? PINE_DEEP : INK },
      { t: g.main, sub: g.sub ?? undefined, sans: true, bold: true, color: g.color },
    ];
  });

  y = flowMerit(ctx, ML, y, CONTENT_W, cols, rows, pg => docFooter(pg, f, W, "Continued on the next page"));

  // ---- make sure summary + note clear the stamp band, else turn a page ----
  if (y < 280) {
    docFooter(ctx.page, f, W, "Continued on the next page");
    ctx.page = pdf.addPage([W, H]);
    docFrame(ctx.page, W, H);
    y = docHeader(ctx.page, pdf, f, logo, W, H, ctx.title, `${ctx.sub} — continued`, refNo) + 10;
  }

  const n = results.length;
  const pass = results.filter(r => r.percentage >= 50).length;
  const dist = results.filter(r => r.percentage >= 70).length;
  const hi = n ? Math.max(...results.map(r => r.percentage)) : 0;
  const avg = n ? results.reduce((a, r) => a + r.percentage, 0) / n : 0;
  const summary: { label: string; value: string }[] = [
    { label: "Candidates", value: String(n) },
    { label: "Pass rate", value: n ? `${Math.round((pass / n) * 100)}%` : "—" },
    { label: "Highest", value: n ? `${fmtPct(hi)}%` : "—" },
    { label: "Average", value: n ? `${avg.toFixed(1)}%` : "—" },
    { label: "Distinctions", value: String(dist) },
  ];

  y -= 26;
  summaryBand(ctx.page, f, y, summary);

  const syncAt = db.entryTestSync?.lastSyncAt;
  const source = syncAt
    ? `Live results synched ${shortDate(syncAt)} from the Pine Hills Entry Test software · merit order: percentage, then score`
    : "Live results from the Pine Hills Entry Test software · merit order: percentage, then score";

  y -= 58;
  ctx.page.drawText("MERIT NOTE", { x: ML, y, size: 6.8, font: f.sansBold, color: FAINT });
  ctx.page.drawText(wa(source), { x: ML, y: y - 12, size: 9, font: f.serif, color: INK });
  ctx.page.drawText("Grading scale: Distinction 70% and above · Pass 50-69% · Fail below 50%", {
    x: ML, y: y - 25, size: 7.6, font: f.sans, color: FAINT,
  });

  docFooter(ctx.page, f, W, "Generated by Pine Hills CMS 2026 · merit computed live from entry-test results");
  stampBand(ctx, "Controller of Admissions");

  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="PineHills-entry-test-merit-list.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
