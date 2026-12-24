import test from "node:test";
import assert from "node:assert/strict";
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { createCounterPosterPdf } from "../src/lib/counter-poster-pdf";

test("the counter download is a single A4 PDF with embedded logo and QR", async () => {
  const bytes = await createCounterPosterPdf({
    brandName: "Chengdu Bowl", brandSlug: "chengdu-bowl", color: "#F34800",
    outletName: "Ocean Financial Centre",
    joinUrl: "https://example.invalid/chengdu-bowl/join?outlet=11111111-1111-4111-8111-111111111111",
    stampsPerReward: 12, rewardName: "50% off one bowl", stampLabel: "bowl",
    milestones: [
      { stamps: 3, title: "10% off one bowl", description: "For one Rice Bowl or Noodle Bowl", label: "10% off" },
      { stamps: 6, title: "Free standard side", description: "Standard side worth S$1.80", label: "Free side" },
      { stamps: 9, title: "Free drink", description: "Drink worth S$1.90", label: "Free drink" },
      { stamps: 12, title: "50% off one bowl", description: "For one Rice Bowl or Noodle Bowl", label: "50% off" },
    ], migrationUntil: "2027-02-28",
  });
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  const { width, height } = pdf.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.2756) < 0.01);
  assert.ok(Math.abs(height - 841.8898) < 0.01);
  assert.match(pdf.getTitle()!, /Ocean Financial Centre.*A4/);
  assert.ok(pdf.getPage(0).node.Resources()!.lookup(PDFName.of("XObject"), PDFDict).keys().length >= 2, "Logo and QR must be embedded for offline printing");
});
