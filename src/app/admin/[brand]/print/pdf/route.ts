import { NextResponse } from "next/server";
import { requireBrand } from "@/lib/admin-auth";
import { appUrl } from "@/lib/brand";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { counterPdfFilename } from "@/lib/counter-poster";
import { createCounterPosterPdf } from "@/lib/counter-poster-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ brand: string }> }) {
  const { brand: slug } = await params;
  const { brand } = await requireBrand(slug);
  const outletId = new URL(req.url).searchParams.get("outlet");
  let outletName: string | undefined;
  if (outletId) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(outletId)) return NextResponse.json({ error: "Please select a valid outlet." }, { status: 400 });
    const { data: outlet, error } = await supabaseAdmin().from("outlets").select("id, name").eq("brand_id", brand.id).eq("id", outletId).eq("active", true).maybeSingle();
    if (error) return NextResponse.json({ error: "Could not load the outlet. Please try again." }, { status: 503 });
    if (!outlet) return NextResponse.json({ error: "This outlet is unavailable." }, { status: 404 });
    outletName = outlet.name;
  }
  const joinUrl = new URL(appUrl(`/${brand.slug}/join`));
  if (outletId) joinUrl.searchParams.set("outlet", outletId);
  try {
    const bytes = await createCounterPosterPdf({ brandName: brand.name, brandSlug: brand.slug, color: brand.primary_color, joinUrl: joinUrl.toString(), outletName, stampsPerReward: brand.stamps_per_reward, rewardName: brand.reward_name, stampLabel: brand.stamp_label, milestones: brand.reward_milestones, migrationUntil: brand.migration_until });
    return new NextResponse(new Uint8Array(bytes).buffer, { headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${counterPdfFilename(brand.slug, outletName)}"`,
      "Cache-Control": "private, no-store",
    } });
  } catch {
    console.error("counter_pdf_generation_failed", { brand: brand.slug });
    return NextResponse.json({ error: "Could not generate the PDF. Please try again." }, { status: 503 });
  }
}
