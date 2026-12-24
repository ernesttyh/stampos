import type { StampMilestone } from "./types";
import { phaseOutDate } from "./programme";

export const A4_MM = { width: 210, height: 297 };
export const mmToPoints = (mm: number) => mm * 72 / 25.4;
export const POSTER_INK = "#161615";
export const POSTER_CREAM = "#F7F2E7";

/** A4 layout in millimetres; shared by the SVG preview and PDF renderer. */
export const COUNTER_LAYOUT = {
  margin: 16,
  logo: { x: 16, top: 14, width: 64, height: 32.93 },
  eyebrow: { right: 194, baseline: 20, size: 8.5 },
  headline: { baselines: [88, 101], size: 34 },
  description: { baseline: 112, size: 10.5 },
  rewards: {
    top: 120, width: 86, height: 22, columnGap: 6, rowGap: 5, radius: 3,
    numberX: 11, numberBaseline: 12, numberSize: 23,
    stampsBaseline: 17, stampsSize: 6.5,
    textX: 25, titleBaseline: 9, titleSize: 11,
    descriptionBaseline: 15, descriptionSize: 8,
  },
  qr: { x: 70, top: 177, size: 70, inset: 4, radius: 4 },
  noApp: { baseline: 255, size: 10.5 },
  footer: { dividerY: 263, phaseBaseline: 270, phaseSize: 8.6, transferBaseline: 276, transferSize: 8.4, termsBaseline: 282, termsSize: 7.3 },
};

/** Shared dimensions for the outlet's compact location badge in screen and print. */
export function counterOutletBadge(outlet: string) {
  const label = outlet.toUpperCase();
  return {
    label,
    x: 16, top: 54, height: 16, radius: 8,
    width: Math.min(178, Math.max(68, 30 + label.length * 3)),
    fontSize: label.length > 30 ? 11.5 : 14.5,
    textX: 33, baseline: 64,
    iconX: 24, iconY: 62, iconRadius: 4.75, iconScale: 0.25,
  };
}

export const OUTLET_PIN_PATH = "M12 2a8 8 0 0 0-8 8c0 6 8 12 8 12s8-6 8-12a8 8 0 0 0-8-8Z";

export type CounterPosterInput = {
  brandName: string;
  brandSlug?: string;
  color: string;
  joinUrl: string;
  outletName?: string;
  stampsPerReward: number;
  rewardName: string;
  stampLabel: string;
  milestones?: StampMilestone[];
  migrationUntil?: string | null;
};

export function counterPosterContent(input: CounterPosterInput) {
  return {
    color: /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : "#F34800",
    outlet: input.outletName || "General sign-up",
    description: input.milestones?.length ? "1 stamp per Rice Bowl or Noodle Bowl purchased." : `1 stamp per ${input.stampLabel} purchased.`,
    cards: input.milestones?.length ? input.milestones.slice(0, 4) : [{ stamps: input.stampsPerReward, title: input.rewardName, description: "Collect stamps to unlock your reward." }],
    phaseOut: input.milestones?.length && input.migrationUntil ? `Physical stamp cards phase out by ${phaseOutDate(input.migrationUntil)}.` : null,
    transfer: "Have a paper card? Show our staff to transfer your stamps.",
    terms: input.milestones?.length ? "Dine-in or offline pick-up. Rewards cannot be combined with other offers." : "Ask our staff about the programme terms.",
  };
}

export function counterPdfFilename(brandSlug: string, outletName?: string) {
  const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${slug(brandSlug)}-${slug(outletName || "general-signup")}-a4.pdf`;
}
