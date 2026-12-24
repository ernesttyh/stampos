import { requireBrand } from "@/lib/admin-auth";
import { appUrl } from "@/lib/brand";
import { PrintSheet } from "@/components/admin/PrintSheet";
import { supabaseAdmin } from "@/lib/supabase/admin";

export default async function Print({ params }: { params: Promise<{ brand: string }> }) {
  const { brand: slug } = await params;
  const { brand } = await requireBrand(slug);
  const { data: outlets, error } = await supabaseAdmin().from("outlets").select("id, name").eq("brand_id", brand.id).eq("active", true).order("name");
  if (error) throw new Error("Could not load outlets. Please try again.");
  return (
    <PrintSheet
      brandName={brand.name}
      brandSlug={brand.slug}
      color={brand.primary_color}
      accent={brand.accent_color}
      joinUrl={appUrl(`/${slug}/join`)}
      outlets={outlets ?? []}
      stampsPerReward={brand.stamps_per_reward}
      rewardName={brand.reward_name}
      stampLabel={brand.stamp_label}
      milestones={brand.reward_milestones}
      migrationUntil={brand.migration_until}
    />
  );
}
