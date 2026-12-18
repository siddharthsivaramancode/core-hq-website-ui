import React from "react";
import { GothicChromeAccent, DaggerStarDivider } from "./GothicChromeAccent.js";

/**
 * INDIE BRAND PORTAL — where labels manage their drop lots and the 48-hour
 * USPS/UPS shipping escrow. Fully client-side simulation: timers tick live,
 * carrier scans release payouts, pitches queue for Sunday curation and the
 * 3-strike ladder can be demonstrated.
 */

export type BrandPortalSfx = "click" | "swipe" | "latch";

export interface BrandPortalViewProps {
  onBack: () => void;
  /** Label for the top-bar back button. */
  backLabel?: string;
  /** Partner account shown in the top bar. */
  partner?: string;
  onSfx?: (kind: BrandPortalSfx) => void;
}

export interface BrandLoginViewProps {
  onBack: () => void;
  onAccess: (partner: string) => void;
  onSfx?: (kind: BrandPortalSfx) => void;
}

/** Separate partner sign-in — labels never pass through the shopper access gate. */
export function BrandLoginView({ onBack, onAccess, onSfx }: BrandLoginViewProps): React.ReactElement {
  const sfx = (k: BrandPortalSfx) => onSfx && onSfx(k);
  const [email, setEmail] = React.useState("");
  const [key, setKey] = React.useState("");
  const [code, setCode] = React.useState("");
  const [step, setStep] = React.useState<"creds" | "verify">("creds");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const timer = React.useRef<number | null>(null);
  React.useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

  const finish = (who: string) => {
    setBusy(true);
    sfx("latch");
    timer.current = window.setTimeout(() => onAccess(who), 650);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (step === "creds") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("ENTER YOUR PARTNER EMAIL"); return; }
      if (key.trim().length < 6) { setError("ACCESS KEY IS AT LEAST 6 CHARACTERS"); return; }
      setError(null); sfx("click"); setStep("verify");
      return;
    }
    if (!/^\d{6}$/.test(code)) { setError("ENTER THE 6-DIGIT CODE FROM YOUR AUTHENTICATOR"); return; }
    setError(null);
    finish(email.trim().toLowerCase());
  };

  return (
    <div className="bl" role="main" aria-label="Brand partner sign in">
      <div className="bp-atmos" aria-hidden="true"></div>
      <header className="bl-top">
        <div className="bl-mark"><span className="silver-liquid">CORE</span><i>//</i><span>PARTNER CONSOLE</span></div>
        <button className="bp-back" onClick={() => { sfx("click"); onBack(); }}>← BACK TO LANDING</button>
      </header>
      <div className="bl-main">
        <section className="bl-pitch" aria-label="Partner program">
          <span className="bp-kicker">FOR INDEPENDENT LABELS ONLY</span>
          <h1 className="display bl-title">YOUR DROP.<br /><span className="bl-stroke">OUR ESCROW.</span></h1>
          <p className="bl-copy">Manage your lots, clear the 48-hour carrier-scan window and pitch pieces for Sunday curation. This console is separate from the shopper app — partner credentials only.</p>
          <ul className="bl-facts">
            <li><b>48H</b><span>SCAN WINDOW // PAYOUT ON ORIGIN SCAN</span></li>
            <li><b>$35</b><span>WHOLESALE CAP // RETAIL UNDER $60</span></li>
            <li><b>3</b><span>STRIKES // AUTOMATIC PERMANENT BAN</span></li>
          </ul>
        </section>
        <section className="bl-card silver-border" aria-label="Sign in">
          <GothicChromeAccent corners={["tl", "br"]} />
          <div className="bl-steps" aria-hidden="true">
            <span className={step === "creds" ? "on" : "done"}>01 // CREDENTIALS</span>
            <span className={step === "verify" ? "on" : ""}>02 // VERIFY</span>
          </div>
          <h2 className="display bl-card-title">{step === "creds" ? "PARTNER SIGN IN" : "TWO-STEP CHECK"}</h2>
          <p className="bl-sub">{step === "creds" ? "Use the email your label was verified with." : `Code sent to the authenticator linked to ${email.trim().toLowerCase()}.`}</p>
          <DaggerStarDivider className="bl-divider" />
          <form onSubmit={submit} noValidate>
            {step === "creds" ? (
              <>
                <label className="bp-field">
                  <span>PARTNER EMAIL</span>
                  <input type="email" autoComplete="username" placeholder="studio@yourlabel.com" value={email} onChange={e => setEmail(e.target.value)} />
                </label>
                <label className="bp-field bl-gap">
                  <span>ACCESS KEY</span>
                  <input type="password" autoComplete="current-password" placeholder="••••••••" value={key} onChange={e => setKey(e.target.value)} />
                </label>
              </>
            ) : (
              <label className="bp-field">
                <span>6-DIGIT CODE</span>
                <input className="bl-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={code}
                  onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} autoFocus />
              </label>
            )}
            {error && <div className="bp-error bl-gap" role="alert">{error}</div>}
            <button className="bp-submit bl-submit" type="submit" disabled={busy}>
              {busy ? "UNSEALING CONSOLE…" : step === "creds" ? "CONTINUE →" : "VERIFY & OPEN CONSOLE →"}
            </button>
            {step === "verify" && <button type="button" className="bl-link" onClick={() => { setStep("creds"); setCode(""); setError(null); }}>← USE A DIFFERENT ACCOUNT</button>}
          </form>
          <button type="button" className="bl-demo" disabled={busy} onClick={() => finish("studio@kineticlabs.jp")}>INSTANT PARTNER DEMO // KINETIC LABS →</button>
          <div className="bl-note">STATIC DEMO // NO BACKEND // SHOPPER ACCOUNTS CANNOT SIGN IN HERE</div>
        </section>
      </div>
    </div>
  );
}

type OrderStatus = "locked" | "scanning" | "released" | "missed";

interface EscrowOrder {
  id: string;
  lot: string;
  piece: string;
  size: string;
  carrier: "USPS" | "UPS";
  payout: number;
  deadline: number;
  status: OrderStatus;
}

interface Pitch {
  id: string;
  name: string;
  category: "TOP" | "BOTTOM";
  wholesale: number;
  units: number;
}

const BP_HOUR = 3600 * 1000;
const BP_PENDING_START = 4820;
const BP_RELEASED_START = 18450;
const BP_MAX_WHOLESALE = 35;
const BP_RETAIL_MULT = 1.7;

const bpPad = (n: number): string => String(n).padStart(2, "0");
const bpUsd = (n: number): string => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function bpClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${bpPad(Math.floor(s / 3600))}:${bpPad(Math.floor(s / 60) % 60)}:${bpPad(s % 60)}`;
}

function bpSeedOrders(now: number): EscrowOrder[] {
  const row = (id: string, lot: string, piece: string, size: string, carrier: "USPS" | "UPS", payout: number, h: number, m: number, s: number): EscrowOrder =>
    ({ id, lot, piece, size, carrier, payout, deadline: now + h * BP_HOUR + m * 60000 + s * 1000, status: "locked" });
  return [
    row("CHQ-014-2291", "04", "BOMBER", "M", "USPS", 32, 41, 18, 9),
    row("CHQ-014-2287", "10", "FLEECE JOGGER", "S", "UPS", 39, 14, 5, 22),
    row("CHQ-014-2280", "01", "PULLOVER HOODIE", "L", "USPS", 32, 33, 47, 51),
    row("CHQ-014-2274", "07", "SIX-POCKET CARGO", "M", "UPS", 39, 6, 12, 40),
    row("CHQ-014-2266", "04", "BOMBER", "S", "USPS", 32, 22, 31, 3)
  ];
}

const BP_LADDER: { n: string; t: string; d: string }[] = [
  { n: "STRIKE 01", t: "WARNING", d: "MISSED 48H SCAN WINDOW. BUYER REFUNDED FROM ESCROW. LABEL NOTIFIED." },
  { n: "STRIKE 02", t: "7-DAY HOLD", d: "ALL PAYOUTS FROZEN 7 DAYS. NEXT DROP SLOT FORFEITED." },
  { n: "STRIKE 03", t: "AUTOMATIC PERMANENT BAN", d: "LABEL REMOVED FROM CORE HQ. OPEN ESCROW RETURNED TO PARENTS." }
];

export function BrandPortalView({ onBack, backLabel = "SIGN OUT", partner = "studio@kineticlabs.jp", onSfx }: BrandPortalViewProps): React.ReactElement {
  const sfx = (k: BrandPortalSfx) => onSfx && onSfx(k);
  const [now, setNow] = React.useState(() => Date.now());
  const [orders, setOrders] = React.useState<EscrowOrder[]>(() => bpSeedOrders(Date.now()));
  const [released, setReleased] = React.useState(BP_RELEASED_START);
  const [flash, setFlash] = React.useState<{ id: string; amt: number } | null>(null);
  const [strikes, setStrikes] = React.useState(0);
  const [pitches, setPitches] = React.useState<Pitch[]>([
    { id: "P015-01", name: "WAXED CANVAS CHORE COAT", category: "TOP", wholesale: 34, units: 40 }
  ]);
  const [form, setForm] = React.useState({ name: "", category: "TOP" as "TOP" | "BOTTOM", wholesale: "28", units: "36" });
  const [formError, setFormError] = React.useState<string | null>(null);
  const timers = React.useRef<number[]>([]);

  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(id);
      timers.current.forEach(t => window.clearTimeout(t));
    };
  }, []);

  React.useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onBack(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onBack]);

  const heldInQueue = orders.filter(o => o.status === "locked" || o.status === "scanning").reduce((a, o) => a + o.payout, 0);
  const seedQueue = React.useMemo(() => bpSeedOrders(0).reduce((a, o) => a + o.payout, 0), []);
  const pending = BP_PENDING_START - seedQueue + heldInQueue;
  const scanned = orders.filter(o => o.status === "released").length;
  const standing = strikes === 0 ? "GOOD STANDING" : strikes === 1 ? "WARNING ISSUED" : strikes === 2 ? "7-DAY PAYOUT HOLD" : "PERMANENTLY BANNED";

  const scan = (id: string) => {
    const o = orders.find(x => x.id === id);
    if (!o || o.status !== "locked") return;
    sfx("click");
    setOrders(list => list.map(x => (x.id === id ? { ...x, status: "scanning" } : x)));
    timers.current.push(window.setTimeout(() => {
      sfx("latch");
      setOrders(list => list.map(x => (x.id === id ? { ...x, status: "released" } : x)));
      setReleased(r => r + o.payout);
      setFlash({ id, amt: o.payout });
      timers.current.push(window.setTimeout(() => setFlash(f => (f && f.id === id ? null : f)), 1600));
    }, 1100));
  };

  const resetQueue = () => {
    sfx("swipe");
    setOrders(bpSeedOrders(Date.now()));
    setReleased(BP_RELEASED_START);
    setFlash(null);
  };

  const wholesaleNum = Number(form.wholesale);
  const unitsNum = Number(form.units);
  const retail = Number.isFinite(wholesaleNum) && wholesaleNum > 0 ? Math.round(wholesaleNum * BP_RETAIL_MULT) : 0;
  const overCap = wholesaleNum > BP_MAX_WHOLESALE;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) { setFormError("GARMENT NAME REQUIRED"); return; }
    if (!Number.isFinite(wholesaleNum) || wholesaleNum <= 0) { setFormError("ENTER A WHOLESALE PRICE"); return; }
    if (overCap) { setFormError(`WHOLESALE CAPPED AT $${BP_MAX_WHOLESALE} SO RETAIL STAYS UNDER $60`); return; }
    if (!Number.isInteger(unitsNum) || unitsNum < 12 || unitsNum > 500) { setFormError("STOCK UNITS MUST BE 12–500"); return; }
    if (pitches.length >= 6) { setFormError("6-PITCH LIMIT PER LABEL PER DROP"); return; }
    sfx("latch");
    setPitches(p => [...p, { id: `P015-${bpPad(p.length + 1)}`, name: name.toUpperCase(), category: form.category, wholesale: wholesaleNum, units: unitsNum }]);
    setForm(f => ({ ...f, name: "" }));
    setFormError(null);
  };

  return (
    <div className="bp" role="dialog" aria-modal="true" aria-label="Indie brand portal">
      <div className="bp-atmos" aria-hidden="true"></div>
      <header className="bp-top">
        <button className="bp-back" onClick={() => { sfx("click"); onBack(); }}>{backLabel}</button>
        <div className="bp-top-title">
          <span className="bp-kicker">CORE // PARTNER CONSOLE</span>
          <b className="silver-liquid">48H ESCROW CONSOLE</b>
        </div>
        <span className="bp-top-chip"><i></i>SIGNED IN // {partner}</span>
      </header>

      <main className="bp-scroll">
        <div className="bp-wrap">
          {/* 1 — standing + strike telemetry */}
          <section className="bp-card bp-standing silver-border" aria-label="Brand standing">
            <GothicChromeAccent corners={["tl", "br"]} />
            <div className="bp-profile">
              <span className="bp-kicker">ACTIVE LABEL PROFILE</span>
              <h1 className="display bp-label">KINETIC LABS</h1>
              <div className="bp-profile-meta">
                <span>TOKYO</span><span className="bp-verified">✓ VERIFIED PARTNER</span><span>SINCE 2021 // 7 CAPSULES</span>
              </div>
            </div>
            <div className="bp-stats">
              <div className={`bp-stat${strikes > 0 ? " warn" : ""}`}>
                <span>ESCROW STRIKES</span>
                <b>{strikes} / 3</b>
                <small>{standing}</small>
                <div className="bp-pips" aria-hidden="true">{[0, 1, 2].map(i => <i key={i} className={i < strikes ? "on" : ""}></i>)}</div>
              </div>
              <div className="bp-stat">
                <span>ON-TIME SCAN RATE</span>
                <b>99.4%</b>
                <small>LAST 90 DAYS // 312 ORDERS</small>
              </div>
              <div className="bp-stat">
                <span>PENDING ESCROW</span>
                <b key={`p${pending}`} className={flash ? "tick-down" : ""}>{bpUsd(pending)}</b>
                <small>HELD // AWAITING ORIGIN SCAN</small>
              </div>
              <div className="bp-stat good">
                <span>RELEASED PAYOUTS</span>
                <b key={`r${released}`} className={flash ? "tick-up" : ""}>{bpUsd(released)}</b>
                <small>{flash ? `+${bpUsd(flash.amt)} JUST RELEASED` : "PAID // LIFETIME"}</small>
              </div>
            </div>
          </section>

          <div className="bp-grid">
            {/* 2 — live 48h queue */}
            <section className="bp-card bp-queue" aria-label="48-hour shipping escrow queue">
              <div className="bp-sec-head">
                <div>
                  <span className="bp-kicker">02 // LIVE QUEUE</span>
                  <h2 className="display bp-h2">48-HOUR SHIPPING ESCROW</h2>
                </div>
                <div className="bp-sec-meta">
                  <span>{orders.length - scanned} AWAITING SCAN // {scanned} RELEASED</span>
                  <button className="bp-mini" onClick={resetQueue}>RESET DEMO</button>
                </div>
              </div>
              <div className="bp-table-head" aria-hidden="true">
                <span>ORDER</span><span>LOT // SIZE</span><span>WINDOW</span><span>PAYOUT</span><span>STATUS</span>
              </div>
              <ul className="bp-orders">
                {orders.map(o => {
                  const left = o.deadline - now;
                  const urgent = left < 16 * BP_HOUR;
                  const done = o.status === "released";
                  return (
                    <li key={o.id} className={`bp-order s-${o.status}${urgent && !done ? " urgent" : ""}`}>
                      {o.status === "scanning" && <div className="bp-scanbeam" aria-hidden="true"></div>}
                      <div className="bp-o-id"><b>{o.id}</b><span>PARENT APPROVED // {o.carrier}</span></div>
                      <div className="bp-o-lot"><b>LOT {o.lot} {o.piece}</b><span>SIZE {o.size}</span></div>
                      <div className="bp-o-time" aria-live={urgent ? "polite" : undefined}>
                        {done ? <><b>SCANNED</b><span>WITHIN WINDOW</span></>
                          : <><b>{bpClock(left)}</b><span>{urgent ? "REMAINING — URGENT" : "REMAINING"}</span></>}
                        {!done && <i className="bp-o-bar"><i style={{ width: `${Math.max(0, Math.min(100, (left / (48 * BP_HOUR)) * 100))}%` }}></i></i>}
                      </div>
                      <div className="bp-o-pay"><b>{bpUsd(o.payout)}</b><span>{done ? "RELEASED" : "HELD"}</span></div>
                      <div className="bp-o-status">
                        <span className={`bp-badge ${done ? "ok" : o.status === "scanning" ? "scan" : ""}`}>
                          {done ? "CARRIER SCANNED // PAYOUT RELEASED" : o.status === "scanning" ? "READING LABEL…" : "ESCROW LOCKED"}
                        </span>
                        {!done && (
                          <button className="bp-scan-btn" disabled={o.status === "scanning"} onClick={() => scan(o.id)}>
                            {o.status === "scanning" ? "SCANNING…" : `SIMULATE ${o.carrier} ORIGIN SCAN`}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="bp-foot">FUNDS RELEASE THE MOMENT THE CARRIER LOGS AN ORIGIN SCAN — NOT WHEN THE LABEL PRINTS.</p>
            </section>

            <div className="bp-side">
              {/* 3 — drop 015 submission */}
              <section className="bp-card bp-pitch" aria-label="Drop 015 capsule submission">
                <span className="bp-kicker">03 // SUNDAY CURATION SLOT</span>
                <h2 className="display bp-h2">PITCH DROP 015</h2>
                <p className="bp-copy">25 FITS MAKE THE CUT EACH SUNDAY. RETAIL MUST STAY UNDER $60.</p>
                <form className="bp-form" onSubmit={submit} noValidate>
                  <label className="bp-field">
                    <span>GARMENT NAME</span>
                    <input value={form.name} maxLength={40} placeholder="E.G. RIPSTOP SHELL ANORAK"
                      onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
                  </label>
                  <div className="bp-field">
                    <span>CATEGORY</span>
                    <div className="bp-toggle" role="radiogroup" aria-label="Category">
                      {(["TOP", "BOTTOM"] as const).map(c => (
                        <button type="button" key={c} role="radio" aria-checked={form.category === c} className={form.category === c ? "on" : ""}
                          onClick={() => { sfx("click"); setForm(f => ({ ...f, category: c })); }}>{c}</button>
                      ))}
                    </div>
                  </div>
                  <div className="bp-field-row">
                    <label className={`bp-field${overCap ? " bad" : ""}`}>
                      <span>WHOLESALE (≤ $35)</span>
                      <input inputMode="decimal" value={form.wholesale} onChange={e => setForm(f => ({ ...f, wholesale: e.target.value.replace(/[^0-9.]/g, "") }))} />
                    </label>
                    <label className="bp-field">
                      <span>STOCK UNITS</span>
                      <input inputMode="numeric" value={form.units} onChange={e => setForm(f => ({ ...f, units: e.target.value.replace(/[^0-9]/g, "") }))} />
                    </label>
                  </div>
                  <div className={`bp-retail${overCap ? " bad" : ""}`}>
                    <span>EST. RETAIL</span>
                    <b>{retail ? `$${retail}` : "—"}</b>
                    <small>{overCap ? "OVER CAP — RETAIL WOULD BREAK $60" : "UNDER $60 ✓"}</small>
                  </div>
                  {formError && <div className="bp-error" role="alert">{formError}</div>}
                  <button className="bp-submit" type="submit">SUBMIT FOR SUNDAY CURATION</button>
                </form>
                <div className="bp-sub-head"><span>SUBMITTED FOR SUNDAY CURATION</span><span>{pitches.length} / 6</span></div>
                <ul className="bp-pitches">
                  {pitches.map(p => (
                    <li key={p.id}>
                      <span className="bp-p-id">{p.id}</span>
                      <div><b>{p.name}</b><small>{p.category} // ${p.wholesale} WHOLESALE // {p.units} UNITS</small></div>
                      <span className="bp-p-state">IN REVIEW</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* 4 — strike policy */}
              <section className="bp-card bp-rules" aria-label="3-strike auto-ban policy">
                <span className="bp-kicker">04 // RULEBOOK</span>
                <h2 className="display bp-h2">3-STRIKE AUTO-BAN</h2>
                <DaggerStarDivider className="bp-divider" />
                <ol className="bp-ladder">
                  {BP_LADDER.map((r, i) => (
                    <li key={r.n} className={i < strikes ? "hit" : i === strikes ? "next" : ""}>
                      <span className="bp-l-n">{r.n}</span>
                      <div><b>{r.t}</b><small>{r.d}</small></div>
                      {i < 2 && <span className="bp-l-arrow" aria-hidden="true">→</span>}
                    </li>
                  ))}
                </ol>
                <div className="bp-rule-actions">
                  <button className="bp-mini" disabled={strikes >= 3} onClick={() => { sfx("latch"); setStrikes(s => Math.min(3, s + 1)); }}>SIMULATE MISSED WINDOW</button>
                  <button className="bp-mini" disabled={strikes === 0} onClick={() => { sfx("click"); setStrikes(0); }}>CLEAR STRIKES</button>
                </div>
              </section>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
