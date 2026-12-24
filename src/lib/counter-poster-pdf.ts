/** Server-only PDF generation. Brand membership is checked by the download route. */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { A4_MM, counterOutletBadge, counterPosterContent, mmToPoints as mm, OUTLET_PIN_PATH, POSTER_CREAM, POSTER_INK, type CounterPosterInput } from "./counter-poster";

export async function createCounterPosterPdf(input: CounterPosterInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${input.brandName} - ${input.outletName || "General sign-up"} - A4 stamp card`);
  pdf.setCreator(input.brandName);
  const [regular, bold] = await Promise.all([pdf.embedFont(StandardFonts.Helvetica), pdf.embedFont(StandardFonts.HelveticaBold)]);
  const width = mm(A4_MM.width), height = mm(A4_MM.height);
  const page = pdf.addPage([width, height]);
  const content = counterPosterContent(input);
  const badge = counterOutletBadge(content.outlet);
  const color = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
  const text = (value: string, x: number, baseline: number, size: number, strong = false) => page.drawText(value, { x: mm(x), y: height - mm(baseline), size, font: strong ? bold : regular, color: color(POSTER_INK) });
  const centered = (value: string, baseline: number, size: number, strong = false) => {
    const font = strong ? bold : regular;
    page.drawText(value, { x: (width - font.widthOfTextAtSize(value, size)) / 2, y: height - mm(baseline), size, font, color: color(POSTER_INK) });
  };
  const rectangle = (x: number, top: number, w: number, h: number, fill: string, border = false) => page.drawRectangle({ x: mm(x), y: height - mm(top + h), width: mm(w), height: mm(h), color: color(fill), ...(border ? { borderColor: color(POSTER_INK), borderWidth: 1.5 } : {}) });
  rectangle(0, 0, 210, 297, content.color);
  if (input.brandSlug === "chengdu-bowl") {
    const logoBytes = await sharp(await readFile(join(process.cwd(), "public/branding/chengdu-bowl/logo-cream.svg"))).resize({ width: 1600 }).png().toBuffer();
    const logo = await pdf.embedPng(logoBytes);
    page.drawImage(logo, { x: mm(15), y: height - mm(49.1), width: mm(76), height: mm(39.1) });
  } else text(input.brandName, 15, 35, 30, true);
  const eyebrow = "E-STAMP CARD";
  page.drawText(eyebrow, { x: mm(195) - bold.widthOfTextAtSize(eyebrow, 9), y: height - mm(20), size: 9, font: bold, color: color(POSTER_INK) });
  // Two circles and a connecting rectangle create a true rounded capsule in PDF.
  const centerY = height - mm(badge.top + badge.radius);
  page.drawCircle({ x: mm(badge.x + badge.radius), y: centerY, size: mm(badge.radius), color: color(POSTER_INK) });
  page.drawCircle({ x: mm(badge.x + badge.width - badge.radius), y: centerY, size: mm(badge.radius), color: color(POSTER_INK) });
  rectangle(badge.x + badge.radius, badge.top, badge.width - 2 * badge.radius, badge.height, POSTER_INK);
  page.drawCircle({ x: mm(badge.iconX), y: height - mm(badge.iconY), size: mm(badge.iconRadius), color: color(POSTER_CREAM) });
  page.drawSvgPath(OUTLET_PIN_PATH, { x: mm(badge.iconX - 4.32), y: height - mm(badge.iconY - 4.32), scale: mm(0.36), color: color(content.color) });
  page.drawCircle({ x: mm(badge.iconX), y: height - mm(badge.iconY - 0.72), size: mm(0.972), color: color(POSTER_CREAM) });
  page.drawText(badge.label, { x: mm(badge.textX), y: height - mm(badge.baseline), size: badge.fontSize, font: bold, color: color(POSTER_CREAM) });
  text("Scan to start", 15, 100, 36, true);
  text("your stamp card", 15, 114, 36, true);
  text(content.description, 15, 124, 11.5);
  for (const [i, card] of content.cards.entries()) {
    const x = 15 + (i % 2) * 93, y = 131 + Math.floor(i / 2) * 22;
    rectangle(x, y, 87, 18, POSTER_CREAM);
    text(`${card.stamps} STAMPS`, x + 3, y + 5, 9, true);
    text(card.title, x + 3, y + 11, 11, true);
    if (card.description) text(card.description, x + 3, y + 15.5, 8.2);
  }
  const qr = await pdf.embedPng(await QRCode.toBuffer(input.joinUrl, { width: 1200, margin: 4, color: { dark: POSTER_INK, light: "#FFFFFF" } }));
  rectangle(64, 173, 82, 82, "#FFFFFF");
  page.drawImage(qr, { x: mm(68), y: height - mm(251), width: mm(74), height: mm(74) });
  centered("No app download needed", 263, 11, true);
  if (content.phaseOut) centered(content.phaseOut, 271, 9.5);
  centered(content.transfer, 279, 8.5);
  centered(content.terms, 287, 7.5);
  return pdf.save();
}
