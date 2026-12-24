/** Server-only PDF generation. Brand membership is checked by the download route. */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { A4_MM, COUNTER_LAYOUT as layout, counterOutletBadge, counterPosterContent, mmToPoints as mm, OUTLET_PIN_PATH, POSTER_CREAM, POSTER_INK, type CounterPosterInput } from "./counter-poster";

export async function createCounterPosterPdf(input: CounterPosterInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${input.brandName} - ${input.outletName || "General sign-up"} - A4 stamp card`);
  pdf.setCreator(input.brandName);
  const [regular, bold] = await Promise.all([pdf.embedFont(StandardFonts.Helvetica), pdf.embedFont(StandardFonts.HelveticaBold)]);
  const width = mm(A4_MM.width), height = mm(A4_MM.height);
  const page = pdf.addPage([width, height]);
  const content = counterPosterContent(input), badge = counterOutletBadge(content.outlet);
  const rewards = layout.rewards, qrFrame = layout.qr, footer = layout.footer;
  const color = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
  const text = (value: string, x: number, baseline: number, size: number, strong = false, fill = POSTER_INK, align: "left" | "center" | "right" = "left") => {
    const font = strong ? bold : regular;
    const offset = align === "left" ? 0 : font.widthOfTextAtSize(value, size) / (align === "center" ? 2 : 1);
    page.drawText(value, { x: mm(x) - offset, y: height - mm(baseline), size, font, color: color(fill) });
  };
  const centered = (value: string, baseline: number, size: number, strong = false) => text(value, A4_MM.width / 2, baseline, size, strong, POSTER_INK, "center");
  const rectangle = (x: number, top: number, w: number, h: number, fill: string, radius = 0) => {
    if (!radius) return page.drawRectangle({ x: mm(x), y: height - mm(top + h), width: mm(w), height: mm(h), color: color(fill) });
    const [pw, ph, r] = [mm(w), mm(h), mm(radius)];
    const path = `M ${r} 0 H ${pw - r} A ${r} ${r} 0 0 1 ${pw} ${r} V ${ph - r} A ${r} ${r} 0 0 1 ${pw - r} ${ph} H ${r} A ${r} ${r} 0 0 1 0 ${ph - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
    page.drawSvgPath(path, { x: mm(x), y: height - mm(top), color: color(fill) });
  };

  rectangle(0, 0, A4_MM.width, A4_MM.height, content.color);
  if (input.brandSlug === "chengdu-bowl") {
    const logoBytes = await sharp(await readFile(join(process.cwd(), "public/branding/chengdu-bowl/logo-cream.svg"))).resize({ width: 1600 }).png().toBuffer();
    const logo = await pdf.embedPng(logoBytes);
    page.drawImage(logo, { x: mm(layout.logo.x), y: height - mm(layout.logo.top + layout.logo.height), width: mm(layout.logo.width), height: mm(layout.logo.height) });
  } else text(input.brandName, layout.margin, 35, 30, true, POSTER_CREAM);
  text("E-STAMP CARD", layout.eyebrow.right, layout.eyebrow.baseline, layout.eyebrow.size, true, POSTER_CREAM, "right");

  rectangle(badge.x, badge.top, badge.width, badge.height, POSTER_INK, badge.radius);
  page.drawCircle({ x: mm(badge.iconX), y: height - mm(badge.iconY), size: mm(badge.iconRadius), color: color(POSTER_CREAM) });
  page.drawSvgPath(OUTLET_PIN_PATH, { x: mm(badge.iconX - 12 * badge.iconScale), y: height - mm(badge.iconY - 12 * badge.iconScale), scale: mm(badge.iconScale), color: color(content.color) });
  page.drawCircle({ x: mm(badge.iconX), y: height - mm(badge.iconY - 2 * badge.iconScale), size: mm(2.7 * badge.iconScale), color: color(POSTER_CREAM) });
  text(badge.label, badge.textX, badge.baseline, badge.fontSize, true, POSTER_CREAM);

  text("Scan to start", layout.margin, layout.headline.baselines[0], layout.headline.size, true);
  text("your stamp card", layout.margin, layout.headline.baselines[1], layout.headline.size, true);
  text(content.description, layout.margin, layout.description.baseline, layout.description.size);
  for (const [i, card] of content.cards.entries()) {
    const x = layout.margin + (i % 2) * (rewards.width + rewards.columnGap);
    const y = rewards.top + Math.floor(i / 2) * (rewards.height + rewards.rowGap);
    rectangle(x, y, rewards.width, rewards.height, POSTER_CREAM, rewards.radius);
    text(String(card.stamps), x + rewards.numberX, y + rewards.numberBaseline, rewards.numberSize, true, POSTER_INK, "center");
    text("STAMPS", x + rewards.numberX, y + rewards.stampsBaseline, rewards.stampsSize, true, POSTER_INK, "center");
    text(card.title, x + rewards.textX, y + rewards.titleBaseline, rewards.titleSize, true);
    if (card.description) text(card.description, x + rewards.textX, y + rewards.descriptionBaseline, rewards.descriptionSize);
  }

  const qr = await pdf.embedPng(await QRCode.toBuffer(input.joinUrl, { width: 1200, margin: 4, color: { dark: POSTER_INK, light: "#FFFFFF" } }));
  const qrSize = qrFrame.size - 2 * qrFrame.inset;
  rectangle(qrFrame.x, qrFrame.top, qrFrame.size, qrFrame.size, "#FFFFFF", qrFrame.radius);
  page.drawImage(qr, { x: mm(qrFrame.x + qrFrame.inset), y: height - mm(qrFrame.top + qrFrame.inset + qrSize), width: mm(qrSize), height: mm(qrSize) });
  centered("No app download needed", layout.noApp.baseline, layout.noApp.size, true);
  page.drawLine({ start: { x: mm(layout.margin), y: height - mm(footer.dividerY) }, end: { x: width - mm(layout.margin), y: height - mm(footer.dividerY) }, thickness: 0.75, color: color(POSTER_INK), opacity: 0.25 });
  if (content.phaseOut) centered(content.phaseOut, footer.phaseBaseline, footer.phaseSize, true);
  centered(content.transfer, footer.transferBaseline, footer.transferSize);
  centered(content.terms, footer.termsBaseline, footer.termsSize);
  return pdf.save();
}
