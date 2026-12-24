"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CounterPoster } from "./CounterPoster";
import type { CounterPosterInput } from "@/lib/counter-poster";

export function PrintSheet({ outlets = [], ...input }: CounterPosterInput & { brandSlug: string; outlets?: { id: string; name: string }[] }) {
  const [qrResult, setQr] = useState<{ url: string; image: string } | null>(null);
  const [outletId, setOutletId] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const joinLink = new URL(input.joinUrl);
  if (outletId) joinLink.searchParams.set("outlet", outletId);
  const trackedJoinUrl = joinLink.toString();
  const qr = qrResult?.url === trackedJoinUrl ? qrResult.image : null;
  const outletName = outlets.find(outlet => outlet.id === outletId)?.name;
  useEffect(() => {
    let current = true;
    QRCode.toDataURL(trackedJoinUrl, { width: 1200, margin: 4, color: { dark: "#161615", light: "#FFFFFF" } }).then(image => { if (current) setQr({ url: trackedJoinUrl, image }); });
    return () => { current = false; };
  }, [trackedJoinUrl]);

  async function downloadPdf() {
    setDownloading(true);
    setError("");
    try {
      const query = outletId ? `?outlet=${encodeURIComponent(outletId)}` : "";
      const response = await fetch(`/admin/${input.brandSlug}/print/pdf${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Could not generate the PDF. Please try again.");
      if (!response.headers.get("content-type")?.includes("application/pdf")) throw new Error("Please sign in again before downloading the PDF.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] || `${input.brandSlug}-a4.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate the PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="counter-print-root">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Counter QR</h1>
          <p className="text-sm text-ink/60">Choose the outlet, then download or print its A4 poster.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="adm-btn-brand" disabled={downloading} onClick={downloadPdf}>{downloading ? "Preparing PDF…" : "Download A4 PDF"}</button>
          <button className="adm-btn" disabled={!qr || downloading} onClick={() => window.print()}>Print A4</button>
        </div>
      </div>
      <div className="mt-5 rounded-2xl border border-ink/10 bg-white p-4 print:hidden">
        <label htmlFor="print-outlet" className="label font-bold">Outlet to print</label>
        <select id="print-outlet" className="adm-input max-w-md" value={outletId} disabled={downloading} onChange={event => { setOutletId(event.target.value); setError(""); }}>
          <option value="">General sign-up link</option>
          {outlets.map(outlet => <option key={outlet.id} value={outlet.id}>{outlet.name}</option>)}
        </select>
        <a className="mt-3 block text-sm underline text-ink/60" href={trackedJoinUrl} target="_blank" rel="noreferrer">Preview this sign-up page ↗</a>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700 print:hidden">{error}</p>}
      <p className="mt-5 text-center text-xs text-ink/60 print:hidden">A4 portrait · 210 × 297 mm · one page</p>
      <div id="counter-poster" className="mx-auto mt-3 aspect-[210/297] w-full max-w-[210mm] overflow-hidden rounded-3xl">
        <CounterPoster input={{ ...input, joinUrl: trackedJoinUrl, outletName }} qr={qr} />
      </div>
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        @media print {
          html, body { width: 210mm; margin: 0 !important; padding: 0 !important; min-height: 0 !important; }
          .counter-print-root { margin: 0 !important; padding: 0 !important; }
          #counter-poster { width: 210mm !important; height: 297mm !important; max-width: none !important; margin: 0 !important; border-radius: 0 !important; aspect-ratio: auto !important; break-inside: avoid; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        }
      `}</style>
    </div>
  );
}
