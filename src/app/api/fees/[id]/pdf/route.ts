import { getDB } from "@/lib/store";
import { sessionFrom } from "@/lib/auth";
import { baseDoc, embedLogo, docFrame, docHeader, docFooter, officialStamp, signatureBlock, labelValue, moneyRow, INK, PINE, PINE_DEEP, GOLD, FAINT, HAIR } from "@/lib/pdf";
import { PDFDocument } from "pdf-lib";

const W = 595.28, H = 841.89; // A4 portrait

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = sessionFrom(req);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const kind = new URL(req.url).searchParams.get("type") === "receipt" ? "receipt" : "voucher";
  const db = await getDB();
  const fee = db.fees.find(f => f.id === id);
  if (!fee) return new Response("Fee record not found", { status: 404 });

  const { pdf, f } = await baseDoc();
  const page = pdf.addPage([W, H]);
  const logo = await embedLogo(pdf);
  docFrame(page, W, H);

  const isReceipt = kind === "receipt";
  const title = isReceipt ? "Fee Receipt" : "Fee Voucher";
  const ref = isReceipt ? `Receipt No: ${fee.receiptNo || "—"} · Paid: ${fee.paidAt || "—"}` : `Voucher Ref: ${fee.id.toUpperCase().slice(-8)} · Issued ${new Date().toISOString().slice(0, 10)}`;
  let y = docHeader(page, pdf, f, logo, W, H, title, "Accounts Office · Accounts@pinehills.edu.pk", ref);

  // --- particulars block ---
  const rows: [string, string][] = [
    ["Student", `${fee.studentName}  (${fee.rollNo})`],
    ["Program", fee.program],
    ["Fee Title", fee.title],
    ["Fee Type", fee.type],
    ["Billing Month", fee.month],
    ["Due Date", fee.dueDate],
    ["Payment Method", isReceipt ? (fee.method || "Cash") : "— On presentation —"],
  ];
  y += 6;
  page.drawText("PARTICULARS", { x: 64, y, size: 8, font: f.sansBold, color: PINE, opacity: 0.9 });
  y -= 10;
  rows.forEach(([k, v], i) => {
    if (i % 2 === 1) page.drawRectangle({ x: 60, y: y - 4, width: W - 128, height: 19, color: HAIR, opacity: 0.18 });
    y -= 19;
    page.drawText(k.toUpperCase(), { x: 68, y: y + 4, size: 7, font: f.sansBold, color: FAINT });
    page.drawText(v, { x: 220, y: y + 2, size: 10.5, font: f.serif, color: INK });
  });

  // --- amount breakdown ---
  y -= 26;
  page.drawText("SUMMARY", { x: 64, y, size: 8, font: f.sansBold, color: PINE, opacity: 0.9 });
  y -= 22;
  moneyRow(page, f, 64, y, W - 128, "Fee Amount", `PKR ${fee.amount.toLocaleString("en-PK")}`);
  if (fee.discount > 0) {
    y -= 22;
    moneyRow(page, f, 64, y, W - 128, "Concession / Discount", `- PKR ${fee.discount.toLocaleString("en-PK")}`);
  }
  y -= 24;
  page.drawRectangle({ x: 60, y: y - 12, width: W - 120, height: 30, color: PINE, opacity: 0.06 });
  moneyRow(page, f, 64, y, W - 128, isReceipt ? "TOTAL PAID" : "PAYABLE", `PKR ${(fee.amount - fee.discount).toLocaleString("en-PK")}`, { bold: true, color: PINE_DEEP });

  // status chip
  y -= 44;
  const chip = isReceipt ? "PAID — THANK YOU" : fee.status === "PAID" ? "ALREADY PAID" : "UNPAID — VALID BEFORE DUE DATE";
  const cw = f.sansBold.widthOfTextAtSize(chip, 8) + 20;
  page.drawRectangle({ x: 64, y: y - 6, width: cw, height: 18, borderColor: isReceipt ? PINE : GOLD, borderWidth: 1, opacity: 0, borderOpacity: 0.9 });
  page.drawText(chip, { x: 74, y, size: 8, font: f.sansBold, color: isReceipt ? PINE : GOLD, opacity: 0.95 });

  // bank instructions (voucher only)
  if (!isReceipt) {
    y -= 30;
    page.drawText("PAYMENT INSTRUCTIONS", { x: 64, y, size: 8, font: f.sansBold, color: PINE, opacity: 0.9 });
    const lines = [
      "1.  Deposit the exact payable amount at the Institute Accounts Office (Mon–Fri, 08:30–14:30),",
      "     or via Bank Transfer / JazzCash / EasyPaisa on the official Pine Hills numbers displayed at the office.",
      "2.  Present this voucher during payment. Keep the stamped copy for your record.",
      "3.  A formal Fee Receipt is generated automatically once payment is posted in the CMS.",
    ];
    lines.forEach((l, i) => page.drawText(l, { x: 68, y: y - 16 - i * 13, size: 8.6, font: f.serif, color: INK }));
  } else {
    y -= 30;
    page.drawText("This receipt has been issued against the above fee record. Please retain it for all future", { x: 64, y, size: 8.6, font: f.serif, color: INK });
    page.drawText("correspondence with the Accounts Office. Queries: accounts@pinehills.edu.pk · 0992-382210.", { x: 64, y: y - 13, size: 8.6, font: f.serif, color: INK });
  }

  // --- official stamp + signature band ---
  const bandY = 150;
  officialStamp({ pdf, f }, page, W / 2 - 26, bandY, 0.9, -8, true);
  signatureBlock(page, f, W - 84, bandY + 6, 200, {
    name: "Harmain Ghani",
    title: isReceipt ? "Authorized Signatory · Accounts" : "Director",
    org: null,
  });
  // left note
  page.drawText(isReceipt ? "RECEIVED WITH THANKS" : "ACCOUNTS OFFICE USE", { x: 64, y: bandY - 4, size: 7, font: f.sansBold, color: FAINT });
  page.drawText(isReceipt ? `Posted in CMS on ${fee.paidAt || new Date().toISOString().slice(0, 10)}` : "Verify dues before payment", { x: 64, y: bandY - 15, size: 6.8, font: f.sans, color: FAINT });

  docFooter(page, f, W, isReceipt ? "Computer-generated receipt — valid without manual signature when stamped." : "This voucher is computer-generated by Pine Hills CMS 2026.");

  const bytes = await pdf.save();
  const filename = `${isReceipt ? "Receipt" : "Voucher"}-${fee.rollNo.replace(/\s/g, "")}-${fee.id.slice(-6)}.pdf`;
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
