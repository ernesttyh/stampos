import type { StampMilestone } from "./types";
import { phaseOutDate } from "./programme";

export const A4_MM = { width: 210, height: 297 };
export const mmToPoints = (mm: number) => mm * 72 / 25.4;
export const POSTER_INK = "#161615";
export const POSTER_CREAM = "#F7F2E7";

/** Shared dimensions for the outlet's compact location badge in screen and print. */
export function counterOutletBadge(outlet: string) {
  const label = outlet.toUpperCase();
  return {
    label,
    x: 15, top: 58.5, height: 22, radius: 11,
    width: Math.min(180, Math.max(80, 35 + label.length * 3.8)),
    fontSize: label.length > 30 ? 14 : 18,
    textX: 38, baseline: 72,
    iconX: 26, iconY: 69.5, iconRadius: 6.5,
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
