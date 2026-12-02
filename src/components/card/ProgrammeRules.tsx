import type { StampMilestone } from "@/lib/types";
import { phaseOutDate } from "@/lib/programme";

export function MilestoneRewards({ milestones }: { milestones: StampMilestone[] }) {
  return <ol className="grid grid-cols-2 gap-2" aria-label="Stamp rewards">
    {milestones.map((m) => <li key={m.stamps} className="rounded-2xl bg-ink/5 p-3">
      <p className="text-xs font-bold text-brand">{m.stamps} stamps</p>
      <p className="mt-1 text-sm font-bold">{m.title}</p>
      <p className="mt-1 text-xs text-ink/60">{m.description}</p>
    </li>)}
  </ol>;
}

export function ProgrammeRules({ stampTerms, rewardTerms, migrationUntil }: { stampTerms?: string | null; rewardTerms?: string | null; migrationUntil?: string | null }) {
  return <details className="mt-4 rounded-2xl bg-white/10 p-4 text-sm text-white">
    <summary className="cursor-pointer font-semibold">ⓘ How stamps and rewards work</summary>
    <div className="mt-3 space-y-2 text-white/85">
      {stampTerms && <p>{stampTerms}</p>}
      {rewardTerms && <p>{rewardTerms}</p>}
      <p>Claim each reward once when you reach its stamp milestone. Collecting continues to 12 stamps, then a new card starts.</p>
      {migrationUntil && <p>Physical stamp cards will be fully phased out by {phaseOutDate(migrationUntil)}. Show your physical card to staff before this date to transfer eligible stamps.</p>}
    </div>
  </details>;
}
