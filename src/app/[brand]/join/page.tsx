import { notFound, redirect } from "next/navigation";
import { getBrandBySlug } from "@/lib/brand";
import { getCustomerSession } from "@/lib/session";
import { JoinForm } from "@/components/card/JoinForm";
import { MilestoneRewards, ProgrammeRules } from "@/components/card/ProgrammeRules";
import { BrandWordmark } from "@/components/BrandWordmark";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ brand: string }>;
  searchParams: Promise<{ ref?: string; outlet?: string }>;
}) {
  const { brand: slug } = await params;
  const { ref, outlet } = await searchParams;
  const brand = await getBrandBySlug(slug);
  if (!brand) notFound();
  const session = await getCustomerSession();
  if (session && session.brandSlug === slug) redirect(`/${slug}`);
  const { data: outlets, error: outletError } = await supabaseAdmin().from("outlets").select("id, name").eq("brand_id", brand.id).eq("active", true).order("name");
  if (outletError) throw new Error("Could not load outlets. Please try again.");
  const initialOutletId = outlets?.find(o => o.id === outlet)?.id ?? "";
  const form = <JoinForm slug={brand.slug} brandName={brand.name} pdpaText={brand.pdpa_text} refCode={ref ?? null} birthdayEnabled={brand.birthday_reward_enabled} outlets={outlets ?? []} initialOutletId={initialOutletId} />;
  if (slug === "chengdu-bowl") return (
    <main className="cdb-customer cdb-join min-h-screen pb-10">
      <header className="cdb-join-hero mx-auto max-w-md">
        <div className="flex items-start justify-between gap-4">
          <BrandWordmark tone="cream" className="w-56" />
          <span className="cdb-eyebrow pt-2">THE<br />E-STAMP<br />CARD</span>
        </div>
        <h1 className="mt-6 font-display text-[44px] font-extrabold leading-[0.98] tracking-tight">More bowls.<br />More rewards.</h1>
      </header>
      <div className="mx-auto max-w-md px-5">
        <p className="cdb-intro mt-6 text-sm leading-relaxed">Your stamp card, now on your phone.<br /><strong>1 stamp per Rice Bowl or Noodle Bowl purchased.</strong> No app download needed.</p>
        {form}
        {!!brand.reward_milestones?.length && <section className="mt-8" aria-label="Programme rewards">
          <h2 className="mb-3 font-display text-xl font-extrabold">Your bowls. Your rewards.</h2>
          <MilestoneRewards milestones={brand.reward_milestones} />
          <ProgrammeRules stampTerms={brand.stamp_terms} rewardTerms={brand.reward_terms} migrationUntil={brand.migration_until} />
        </section>}
      </div>
    </main>
  );
  return (
    <main className="min-h-screen bg-brand text-white">
      <div className="mx-auto max-w-md px-5 pt-12 pb-10">
        <p className="font-display text-sm font-semibold uppercase tracking-wide text-white/70">{brand.name}</p>
        <h1 className="mt-2 font-display text-4xl font-extrabold leading-[1.05]">
          Your stamp card,<br />now on your phone.
        </h1>
        <p className="mt-3 text-white/80">
          {brand.reward_milestones?.length ? "1 stamp per Rice Bowl or Noodle Bowl purchased. Rewards at 3, 6, 9 and 12 stamps." : `1 stamp per ${brand.stamp_label}. ${brand.stamps_per_reward} stamps = ${brand.reward_name.toLowerCase()}.`}
          {ref && brand.referral_enabled ? " A friend sent you — you both get a bonus stamp on your first visit." : " No app to download."}
        </p>
        {!!brand.reward_milestones?.length && <>
          <div className="mt-5 rounded-3xl bg-white p-3 text-ink"><MilestoneRewards milestones={brand.reward_milestones} /></div>
          <ProgrammeRules stampTerms={brand.stamp_terms} rewardTerms={brand.reward_terms} migrationUntil={brand.migration_until} />
        </>}
        {form}
      </div>
    </main>
  );
}
