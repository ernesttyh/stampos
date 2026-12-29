"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneVerification } from "./PhoneVerification";
import { SingaporePhoneInput } from "./SingaporePhoneInput";
import { BirthdayInput } from "./BirthdayInput";

export function JoinForm({
  slug, brandName, pdpaText, refCode, birthdayEnabled, outlets = [], initialOutletId = "",
}: { slug: string; brandName: string; pdpaText: string | null; refCode: string | null; birthdayEnabled: boolean; outlets?: { id: string; name: string }[]; initialOutletId?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthday, setBirthday] = useState("");
  const [consent, setConsent] = useState(false);
  const [signupOutletId, setSignupOutletId] = useState(initialOutletId);
  const outletRequired = slug === "chengdu-bowl";
  const currentOutlet = useRef(signupOutletId);
  currentOutlet.current = signupOutletId;
  const outletInput = useRef<HTMLSelectElement>(null);
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const verified = verifiedPhone === `+65${phone}`;
  const currentPhone = useRef(phone);
  currentPhone.current = phone;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!verified) { setError("Please verify your mobile number first."); return; }
    await openCard();
  }

  async function openCard() {
    if (!name.trim()) { setError("Please enter your name above, then open your card."); return; }
    const selectedOutletId = currentOutlet.current;
    if (outletRequired && !selectedOutletId) {
      setError("Please select the outlet you are joining at.");
      outletInput.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    let res: Response | null = null;
    let json: { error?: string; created?: boolean } = {};
    try {
      res = await fetch("/api/card/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, name, phone: `+65${phone}`, birthday: birthday || null, marketingConsent: consent, ref: refCode, signupOutletId: selectedOutletId || null }),
      });
      json = await res.json().catch(() => ({}));
    } catch {
      /* network */
    }
    setBusy(false);
    if (!res || !res.ok || json.error) {
      setError(json.error || "Something went wrong. Please check your connection and try again.");
      return;
    }
    router.replace(`/${slug}${json.created ? "?welcome=1" : ""}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="mt-8 rounded-3xl card-paper text-ink p-5 shadow-xl shadow-black/20">
      <label className="label" htmlFor="name">Your name</label>
      <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required placeholder="What should we call you?" />
      {(outletRequired || outlets.length > 0) && <>
        <label className="label mt-4" htmlFor="signup-outlet">Joining at <span className="font-normal text-ink/50">{outletRequired ? "(required)" : "(optional)"}</span></label>
        <select ref={outletInput} id="signup-outlet" className="input" value={signupOutletId} required={outletRequired} aria-describedby={outletRequired ? "signup-outlet-help" : undefined} onChange={(e) => { setSignupOutletId(e.target.value); setError(null); }}>
          <option value="" disabled={outletRequired}>{outletRequired ? "Select an outlet" : "Online / no outlet"}</option>
          {outlets.map(outlet => <option key={outlet.id} value={outlet.id}>{outlet.name}</option>)}
        </select>
        {outletRequired && <p id="signup-outlet-help" className="mt-2 text-xs text-ink/60">{outlets.length ? "Choose the outlet where you are signing up." : "No outlets are available right now. Please ask a staff member for help."}</p>}
      </>}
      <label className="label mt-4" htmlFor="phone">Mobile number</label>
      <SingaporePhoneInput value={phone} onChange={(value) => { setPhone(value); setVerifiedPhone(""); }} />
      <p id="phone-help" className="mt-2 text-xs text-ink/60">Singapore mobile number — enter the 8 digits after +65.</p>
      {birthdayEnabled && (
        <>
          <label className="label mt-4" htmlFor="bday">Birthday <span className="text-ink/40 font-normal">(optional — we send a treat)</span></label>
          <BirthdayInput value={birthday} onChange={setBirthday} />
        </>
      )}
      <label className="mt-5 flex items-start gap-3 text-sm text-ink/80">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-[rgb(var(--brand-rgb))]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>Send me offers and reminders from {brandName} (you can switch this off any time).</span>
      </label>
      {pdpaText && <p className="mt-3 text-xs leading-relaxed text-ink/50">{pdpaText}</p>}
      <fieldset className="min-w-0" disabled={outletRequired && !signupOutletId}>
        <PhoneVerification key={phone} slug={slug} phone={phone.length === 8 ? `+65${phone}` : ""} verified={verified} canVerify={Boolean(name.trim()) && !busy && (!outletRequired || Boolean(signupOutletId))} verifyLabel="Verify and open my card" onVerified={async (confirmedPhone) => { if (confirmedPhone !== `+65${currentPhone.current}`) return; setVerifiedPhone(confirmedPhone); await openCard(); }} />
      </fieldset>
      {!name.trim() && <p className="mt-2 text-xs text-ink/70">Enter your name above before opening your card.</p>}
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {verified && <button className="btn-brand mt-5 w-full text-lg" disabled={busy}>
        {busy ? "Opening your card…" : "Open my card"}
      </button>}
      <p className="mt-3 text-center text-xs text-ink/50">Already have a card? Verify the mobile number on your card to open it. Existing details and preferences are kept.</p>
    </form>
  );
}
