import type { StampMilestone } from "./types";
import { phaseOutDate } from "./programme";

export const A4_MM = { width: 210, height: 297 };
export const mmToPoints = (mm: number) => mm * 72 / 25.4;
export const POSTER_INK = "#161615";
export const POSTER_CREAM = "#F7F2E7";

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
