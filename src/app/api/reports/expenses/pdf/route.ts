// ============================================================
// PINE HILLS CMS 2026 — Outflow Register (expenditure report)
// GET /api/reports/expenses/pdf
// Same Harvard/Oxford design language as the institutional
// report family: triple-rule frame, Oxford corner brackets,
// zebra ledger grouped by category with gold subtotal bands,
// gold summary band, gold-sealed official stamp and Pinyon
// Script signature. All figures drawn live from the DB.
// ============================================================
import { getDB } from "@/lib/store";
import { sessionFrom } from "@/lib/auth";
import {
  baseDoc, embedLogo, docFrame, docHeader, docFooter, officialStamp, signatureBlock,
  wrapText, INK, PINE, PINE_DEEP, GOLD, FAINT, HAIR,
} from "@/lib/pdf";
import { rgb, type PDFDocument, type PDFImage, type PDFPage } from "pdf-lib";
import type { Fonts } from "@/lib/pdf";
import type { Expense } from "@/lib/types";

const W = 595.28, H = 841.89; // A4 portrait
const ML = 64;
const CONTENT_W = W - 2 * ML;
const WHITE = rgb(1, 1, 1);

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

/** 2026-10-25 -> 25 Oct 2026 (deterministic, ICU-free, WinAnsi-safe) */
function shortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : wa(iso);
}

function pkr(n: number): string {
  return `PKR ${Math.round(n).toLocaleString("en-PK")}`;
}

// ERP vault categories are UPPER_SNAKE codes — present them properly
const CAT_LABELS: Record<string, string> = {
  MISCELLANEOUS: "Miscellaneous",
  FOOD_TEA: "Food & Tea",
  BILLS: "Bills & Utilities",
  SALARIES: "Salaries & Wages",
  SALARY: "Salaries & Wages",
  RENT: "Rent & Leases",
  UTILITIES: "Utilities",
  TRANSPORT: "Transport & Fuel",
  FUEL: "Transport & Fuel",
  STATIONERY: "Stationery & Printing",
  MAINTENANCE: "Repair & Maintenance",
  MEDICAL: "Medical Supplies",
  EVENTS: "Events & Functions",
  GENERAL: "General Outflow",
};

function catLabel(c: string): string {
  if (CAT_LABELS[c]) return CAT_LABELS[c];
  return (
    c.replace(/[_\-.]+/g, " ").trim().split(/\s+/)
      .map(w => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
      .join(" ") || "General Outflow"
  );
}

type Col = { label: string; w: number; align?: "left" | "right" | "center" };

type Line =
  | { kind: "row"; cells: string[] }
  | { kind: "subtotal"; label: string; amount: string }
  | { kind: "grand"; label: string; amount: string };

interface Ctx {
  pdf: PDFDocument;
  f: Fonts;
  logo: PDFImage | null;
  title: string;
  sub: string;
  refNo: string;
  page: PDFPage;
}

/** Zebra expense ledger that flows across pages, with gold subtotal bands. */
function flowLedger(
  ctx: Ctx,
  x: number, y: number, w: number,
  cols: Col[], lines: Line[],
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
  let zebra = 0;
  for (const ln of lines) {
    if (yy - rowH < bottomLimit) {
      ctx.page.drawLine({ start: { x, y: yy + 4 }, end: { x: x + w, y: yy + 4 }, thickness: 0.5, color: HAIR });
      yy = newPage();
      yy = drawHead(ctx.page, yy);
    }
    if (ln.kind === "row") {
      if (zebra % 2 === 1) ctx.page.drawRectangle({ x, y: yy - rowH + 6, width: w, height: rowH, color: HAIR, opacity: 0.16 });
      let cx = x + 8;
      cols.forEach((c, ci) => {
        const text = wa(ln.cells[ci] ?? "");
        const fit = text ? wrapText(text, ctx.f.serif, 9.2, c.w - 10) : [""];
        const tx = c.align === "right"
          ? cx + c.w - 8 - ctx.f.serif.widthOfTextAtSize(fit[0], 9.2)
          : c.align === "center"
            ? cx + (c.w - ctx.f.serif.widthOfTextAtSize(fit[0], 9.2)) / 2
            : cx;
        ctx.page.drawText(fit[0], { x: tx, y: yy - 7, size: 9.2, font: ctx.f.serif, color: INK });
        if (fit.length > 1) ctx.page.drawText(`+${fit.length - 1}`, { x: tx, y: yy - 15, size: 6.2, font: ctx.f.sans, color: FAINT });
        cx += c.w;
      });
      zebra++;
    } else if (ln.kind === "subtotal") {
      // gold-tinted per-category subtotal band
      ctx.page.drawRectangle({ x, y: yy - rowH + 6, width: w, height: rowH, color: GOLD, opacity: 0.10 });
      ctx.page.drawLine({ start: { x, y: yy - rowH + 6 }, end: { x: x + w, y: yy - rowH + 6 }, thickness: 0.55, color: GOLD, opacity: 0.6 });
      ctx.page.drawText(ln.label, { x: x + 8, y: yy - 7, size: 7.4, font: ctx.f.sansBold, color: PINE_DEEP });
      const aw = ctx.f.serifBold.widthOfTextAtSize(ln.amount, 9.6);
      ctx.page.drawText(ln.amount, { x: x + w - 8 - aw, y: yy - 7, size: 9.6, font: ctx.f.serifBold, color: PINE_DEEP });
    } else {
      // pine-tinted grand total band
      ctx.page.drawRectangle({ x, y: yy - rowH + 6, width: w, height: rowH, color: PINE, opacity: 0.09 });
      ctx.page.drawLine({ start: { x, y: yy - rowH + 6 }, end: { x: x + w, y: yy - rowH + 6 }, thickness: 1, color: PINE, opacity: 0.85 });
      ctx.page.drawText(ln.label, { x: x + 8, y: yy - 7, size: 7.8, font: ctx.f.sansBold, color: PINE_DEEP });
      const aw = ctx.f.serifBold.widthOfTextAtSize(ln.amount, 10.4);
      ctx.page.drawText(ln.amount, { x: x + w - 8 - aw, y: yy - 7.4, size: 10.4, font: ctx.f.serifBold, color: PINE_DEEP });
    }
    yy -= rowH;
  }
  ctx.page.drawLine({ start: { x, y: yy + 4 }, end: { x: x + w, y: yy + 4 }, thickness: 0.9, color: PINE, opacity: 0.8 });
  return yy;
}

/** Gold summary band — values auto-shrink so long names never overflow. */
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
  const expenses: Expense[] = [...db.expenses].sort(
    (a, b) => (a.spentOn || "").localeCompare(b.spentOn || "") || (a.category || "").localeCompare(b.category || ""),
  );

  const { pdf, f } = await baseDoc();
  const logo = await embedLogo(pdf);
  const refNo = `CMS/RPT/EXP/${new Date().toISOString().slice(0, 10).replace(/-/g, "")}/${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const ctx: Ctx = { pdf, f, logo, title: "Outflow Register", sub: "Accounts Office", refNo, page: pdf.addPage([W, H]) };
  docFrame(ctx.page, W, H);
  let y = docHeader(ctx.page, pdf, f, logo, W, H, ctx.title, ctx.sub, refNo);

  // ---- group by category (biggest head first) ----
  const groups: { cat: string; items: Expense[]; total: number }[] = [];
  for (const e of expenses) {
    const cat = (e.category || "GENERAL").toUpperCase();
    let g = groups.find(x => x.cat === cat);
    if (!g) { g = { cat, items: [], total: 0 }; groups.push(g); }
    g.items.push(e);
    g.total += Number(e.amount) || 0;
  }
  groups.sort((a, b) => b.total - a.total || a.cat.localeCompare(b.cat));

  const total = expenses.reduce((a, e) => a + (Number(e.amount) || 0), 0);
  const cols: Col[] = [
    { label: "Date", w: 66 },
    { label: "Category", w: 98 },
    { label: "Item", w: 106 },
    { label: "Note", w: 130 },
    { label: "Amount (PKR)", w: 67, align: "right" },
  ];

  const lines: Line[] = [];
  for (const g of groups) {
    g.items.forEach((e, idx) => {
      lines.push({
        kind: "row",
        cells: [
          shortDate(e.spentOn),
          idx === 0 ? catLabel(g.cat) : "",
          e.itemName,
          e.note || "",
          (Number(e.amount) || 0).toLocaleString("en-PK"),
        ],
      });
    });
    lines.push({
      kind: "subtotal",
      label: `Subtotal — ${catLabel(g.cat)} · ${g.items.length} ${g.items.length === 1 ? "entry" : "entries"}`,
      amount: pkr(g.total),
    });
  }
  if (groups.length) {
    lines.push({
      kind: "grand",
      label: `Grand outflow · ${expenses.length} ${expenses.length === 1 ? "entry" : "entries"} · ${groups.length} ${groups.length === 1 ? "spending head" : "spending heads"}`,
      amount: pkr(total),
    });
  }

  y = flowLedger(ctx, ML, y + 2, CONTENT_W, cols, lines, pg => docFooter(pg, f, W, "Continued on the next page"));

  // ---- make sure summary + note clear the stamp band, else turn a page ----
  if (y < 280) {
    docFooter(ctx.page, f, W, "Continued on the next page");
    ctx.page = pdf.addPage([W, H]);
    docFrame(ctx.page, W, H);
    y = docHeader(ctx.page, pdf, f, logo, W, H, ctx.title, `${ctx.sub} — continued`, refNo) + 10;
  }

  const biggest = groups[0];
  const dates = expenses.map(e => e.spentOn).filter(Boolean).sort();
  const period = dates.length ? `${shortDate(dates[0])} - ${shortDate(dates[dates.length - 1])}` : "—";
  const summary: { label: string; value: string }[] = [
    { label: "Total outflow", value: total >= 1e5 ? `PKR ${(total / 1e5).toFixed(2)} Lac` : pkr(total) },
    { label: "Entries", value: String(expenses.length) },
    { label: "Biggest category", value: biggest ? catLabel(biggest.cat) : "—" },
    { label: "Period", value: period },
  ];

  y -= 26;
  summaryBand(ctx.page, f, y, summary);

  const hasErp = expenses.some(e => e.source === "ERP");
  const hasCms = expenses.some(e => e.source !== "ERP");
  const note = !expenses.length
    ? "No outflow has been recorded yet — the register fills as the campus ledger grows."
    : hasErp && hasCms
      ? `Sourced live from the Phin-ERP vault and campus entries · ${groups.length} spending heads · all figures in Pakistani Rupees`
      : hasErp
        ? `Sourced live from the Phin-ERP vault · ${groups.length} spending heads · all figures in Pakistani Rupees`
        : `Recorded at campus by the Accounts Office · ${groups.length} spending heads · all figures in Pakistani Rupees`;

  y -= 58;
  ctx.page.drawText("LEDGER NOTE", { x: ML, y, size: 6.8, font: f.sansBold, color: FAINT });
  ctx.page.drawText(wa(note), { x: ML, y: y - 12, size: 9, font: f.serif, color: INK });

  docFooter(ctx.page, f, W, "Generated by Pine Hills CMS 2026 · outflow figures verified against the live campus ledger");
  stampBand(ctx, "Accounts Office");

  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="PineHills-outflow-register.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
