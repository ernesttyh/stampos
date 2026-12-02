import type { StampMilestone } from "./types";

export function nextMilestone(milestones: StampMilestone[] | undefined, balance: number): StampMilestone | null {
  return milestones?.find((m) => m.stamps > balance) ?? null;
}

export function rewardDistance(milestones: StampMilestone[] | undefined, balance: number, total: number) {
  return (nextMilestone(milestones, balance)?.stamps ?? total) - balance;
}

export function phaseOutDate(value: string): string {
  return new Date(`${value}T00:00:00+08:00`).toLocaleDateString("en-SG", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Singapore",
  });
}

export function nearRewardBalances(milestones: StampMilestone[] | undefined, total: number): number[] {
  const steps = milestones?.length ? milestones.map(m => m.stamps) : [total];
  return [...new Set(steps.flatMap(n => [n - 2, n - 1]).filter(n => n >= 0))];
}
