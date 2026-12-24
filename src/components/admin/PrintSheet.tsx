"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { StampMilestone } from "@/lib/types";
import { phaseOutDate } from "@/lib/programme";
import { BrandWordmark } from "@/components/BrandWordmark";

/** A5-ish table tent / counter card with the join QR. Print from the browser. */
export function PrintSheet({ brandName, brandSlug, color, accent, joinUrl, outlets = [], stampsPerReward, rewardName, stampLabel, milestones, migrationUntil }: {
  brandName: string; brandSlug?: string; color: string; accent: string; joinUrl: string; outlets?: { id: string; name: string }[]; stampsPerReward: number; rewardName: string; stampLabel: string; milestones?: StampMilestone[]; migrationUntil?: string | null;
}) {
  const [qrResult, setQr] = useState<{ url: string; image: string } | null>(null);
  const [outletId, setOutletId] = useState("");
  const joinLink = new URL(joinUrl);
  if (outletId) joinLink.searchParams.set("outlet", outletId);
  const trackedJoinUrl = joinLink.toString();
  const qr = qrResult?.url === trackedJoinUrl ? qrResult.image : null;
  const outletName = outlets.find(outlet => outlet.id === outletId)?.name;
  useEffect(() => {
    let current = true;
    QRCode.toDataURL(trackedJoinUrl, { width: 800, margin: 4, color: { dark: "#1F1A17", light: "#FFFFFF" } }).then(image => { if (current) setQr({ url: trackedJoinUrl, image }); });
    return () => { current = false; };
  }, [trackedJoinUrl]);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Counter QR</h1>
          <p className="text-sm text-ink/60">Choose the outlet before printing its counter QR.</p>
        </div>
        <button className="adm-btn-brand" disabled={!qr} onClick={() => window.print()}>Print</button>
      </div>
      <div className="mt-4 print:hidden">
        <label htmlFor="print-outlet" className="label">Outlet</label>
        <select id="print-outlet" className="adm-input max-w-sm" value={outletId} onChange={event => setOutletId(event.target.value)}>
          <option value="">General sign-up link</option>
          {outlets.map(outlet => <option key={outlet.id} value={outlet.id}>{outlet.name}</option>)}
        </select>
        <a className="mt-2 block break-all text-xs underline text-ink/60" href={trackedJoinUrl} target="_blank" rel="noreferrer">{trackedJoinUrl}</a>
      </div>
      <div className="mx-auto mt-6 w-full max-w-[148mm] rounded-3xl p-6 text-white sm:p-8 print:mt-0 print:w-[148mm] print:rounded-none" style={{ background: color, color: brandSlug === "chengdu-bowl" ? "#161615" : undefined, minHeight: "200mm" }}>
        {brandSlug === "chengdu-bowl" ? <BrandWordmark tone="cream" className="mb-5 w-52" /> : <p className="font-display text-sm font-semibold uppercase tracking-wide opacity-80">{brandName}</p>}
        {outletName && <p className="font-display font-bold">{outletName}</p>}
        <p className="mt-2 font-display text-[40px] font-extrabold leading-[1.05]">Scan to start<br />your stamp card</p>
        <p className="mt-3 text-lg opacity-90">{milestones?.length ? "1 stamp per Rice Bowl or Noodle Bowl purchased." : `1 stamp per ${stampLabel}. ${stampsPerReward} stamps = ${rewardName.toLowerCase()}.`}</p>
        {!!milestones?.length && <ul className="mt-3 space-y-1 text-sm">{milestones.map(m => <li key={m.stamps}>{m.stamps} stamps: {m.title}</li>)}</ul>}
        <div className="mt-6 rounded-3xl bg-white p-4">
          {qr && <img src={qr} alt="Join QR" className="w-full" />}
        </div>
        <p className="mt-4 text-center font-display text-lg font-bold" style={{ color: brandSlug === "chengdu-bowl" ? "#161615" : accent }}>No app needed · takes 20 seconds</p>
        {!!milestones?.length && migrationUntil && <p className="mt-3 text-center text-sm">Physical stamp cards will be fully phased out by {phaseOutDate(migrationUntil)}.</p>}
        <p className="mt-2 text-center text-sm opacity-80">Already have a paper card? Show it when you sign up and we&apos;ll move your stamps over.</p>
      </div>
      <style>{`@media print { body { background: white; } aside, nav, header { display: none !important; } }`}</style>
    </div>
  );
}
