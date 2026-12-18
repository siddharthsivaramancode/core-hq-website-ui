import React from "react";
import { GothicChromeAccent, DaggerStarDivider } from "./GothicChromeAccent.js";
/** Separate partner sign-in — labels never pass through the shopper access gate. */
export function BrandLoginView({ onBack, onAccess, onSfx }) {
    const sfx = (k) => onSfx && onSfx(k);
    const [email, setEmail] = React.useState("");
    const [key, setKey] = React.useState("");
    const [code, setCode] = React.useState("");
    const [step, setStep] = React.useState("creds");
    const [error, setError] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const timer = React.useRef(null);
    React.useEffect(() => () => { if (timer.current !== null)
        window.clearTimeout(timer.current); }, []);
    const finish = (who) => {
        setBusy(true);
        sfx("latch");
        timer.current = window.setTimeout(() => onAccess(who), 650);
    };
    const submit = (e) => {
        e.preventDefault();
        if (busy)
            return;
        if (step === "creds") {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
                setError("ENTER YOUR PARTNER EMAIL");
                return;
            }
            if (key.trim().length < 6) {
                setError("ACCESS KEY IS AT LEAST 6 CHARACTERS");
                return;
            }
            setError(null);
            sfx("click");
            setStep("verify");
            return;
        }
        if (!/^\d{6}$/.test(code)) {
            setError("ENTER THE 6-DIGIT CODE FROM YOUR AUTHENTICATOR");
            return;
        }
        setError(null);
        finish(email.trim().toLowerCase());
    };
    return (React.createElement("div", { className: "bl", role: "main", "aria-label": "Brand partner sign in" },
        React.createElement("div", { className: "bp-atmos", "aria-hidden": "true" }),
        React.createElement("header", { className: "bl-top" },
            React.createElement("div", { className: "bl-mark" },
                React.createElement("span", { className: "silver-liquid" }, "CORE"),
                React.createElement("i", null, "//"),
                React.createElement("span", null, "PARTNER CONSOLE")),
            React.createElement("button", { className: "bp-back", onClick: () => { sfx("click"); onBack(); } }, "\u2190 BACK TO LANDING")),
        React.createElement("div", { className: "bl-main" },
            React.createElement("section", { className: "bl-pitch", "aria-label": "Partner program" },
                React.createElement("span", { className: "bp-kicker" }, "FOR INDEPENDENT LABELS ONLY"),
                React.createElement("h1", { className: "display bl-title" },
                    "YOUR DROP.",
                    React.createElement("br", null),
                    React.createElement("span", { className: "bl-stroke" }, "OUR ESCROW.")),
                React.createElement("p", { className: "bl-copy" }, "Manage your lots, clear the 48-hour carrier-scan window and pitch pieces for Sunday curation. This console is separate from the shopper app \u2014 partner credentials only."),
                React.createElement("ul", { className: "bl-facts" },
                    React.createElement("li", null,
                        React.createElement("b", null, "48H"),
                        React.createElement("span", null, "SCAN WINDOW // PAYOUT ON ORIGIN SCAN")),
                    React.createElement("li", null,
                        React.createElement("b", null, "$35"),
                        React.createElement("span", null, "WHOLESALE CAP // RETAIL UNDER $60")),
                    React.createElement("li", null,
                        React.createElement("b", null, "3"),
                        React.createElement("span", null, "STRIKES // AUTOMATIC PERMANENT BAN")))),
            React.createElement("section", { className: "bl-card silver-border", "aria-label": "Sign in" },
                React.createElement(GothicChromeAccent, { corners: ["tl", "br"] }),
                React.createElement("div", { className: "bl-steps", "aria-hidden": "true" },
                    React.createElement("span", { className: step === "creds" ? "on" : "done" }, "01 // CREDENTIALS"),
                    React.createElement("span", { className: step === "verify" ? "on" : "" }, "02 // VERIFY")),
                React.createElement("h2", { className: "display bl-card-title" }, step === "creds" ? "PARTNER SIGN IN" : "TWO-STEP CHECK"),
                React.createElement("p", { className: "bl-sub" }, step === "creds" ? "Use the email your label was verified with." : `Code sent to the authenticator linked to ${email.trim().toLowerCase()}.`),
                React.createElement(DaggerStarDivider, { className: "bl-divider" }),
                React.createElement("form", { onSubmit: submit, noValidate: true },
                    step === "creds" ? (React.createElement(React.Fragment, null,
                        React.createElement("label", { className: "bp-field" },
                            React.createElement("span", null, "PARTNER EMAIL"),
                            React.createElement("input", { type: "email", autoComplete: "username", placeholder: "studio@yourlabel.com", value: email, onChange: e => setEmail(e.target.value) })),
                        React.createElement("label", { className: "bp-field bl-gap" },
                            React.createElement("span", null, "ACCESS KEY"),
                            React.createElement("input", { type: "password", autoComplete: "current-password", placeholder: "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022", value: key, onChange: e => setKey(e.target.value) })))) : (React.createElement("label", { className: "bp-field" },
                        React.createElement("span", null, "6-DIGIT CODE"),
                        React.createElement("input", { className: "bl-code", inputMode: "numeric", autoComplete: "one-time-code", maxLength: 6, placeholder: "000000", value: code, onChange: e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6)), autoFocus: true }))),
                    error && React.createElement("div", { className: "bp-error bl-gap", role: "alert" }, error),
                    React.createElement("button", { className: "bp-submit bl-submit", type: "submit", disabled: busy }, busy ? "UNSEALING CONSOLE…" : step === "creds" ? "CONTINUE →" : "VERIFY & OPEN CONSOLE →"),
                    step === "verify" && React.createElement("button", { type: "button", className: "bl-link", onClick: () => { setStep("creds"); setCode(""); setError(null); } }, "\u2190 USE A DIFFERENT ACCOUNT")),
                React.createElement("button", { type: "button", className: "bl-demo", disabled: busy, onClick: () => finish("studio@kineticlabs.jp") }, "INSTANT PARTNER DEMO // KINETIC LABS \u2192"),
                React.createElement("div", { className: "bl-note" }, "STATIC DEMO // NO BACKEND // SHOPPER ACCOUNTS CANNOT SIGN IN HERE")))));
}
const BP_HOUR = 3600 * 1000;
const BP_PENDING_START = 4820;
const BP_RELEASED_START = 18450;
const BP_MAX_WHOLESALE = 35;
const BP_RETAIL_MULT = 1.7;
const bpPad = (n) => String(n).padStart(2, "0");
const bpUsd = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function bpClock(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${bpPad(Math.floor(s / 3600))}:${bpPad(Math.floor(s / 60) % 60)}:${bpPad(s % 60)}`;
}
function bpSeedOrders(now) {
    const row = (id, lot, piece, size, carrier, payout, h, m, s) => ({ id, lot, piece, size, carrier, payout, deadline: now + h * BP_HOUR + m * 60000 + s * 1000, status: "locked" });
    return [
        row("CHQ-014-2291", "04", "BOMBER", "M", "USPS", 32, 41, 18, 9),
        row("CHQ-014-2287", "10", "FLEECE JOGGER", "S", "UPS", 39, 14, 5, 22),
        row("CHQ-014-2280", "01", "PULLOVER HOODIE", "L", "USPS", 32, 33, 47, 51),
        row("CHQ-014-2274", "07", "SIX-POCKET CARGO", "M", "UPS", 39, 6, 12, 40),
        row("CHQ-014-2266", "04", "BOMBER", "S", "USPS", 32, 22, 31, 3)
    ];
}
const BP_LADDER = [
    { n: "STRIKE 01", t: "WARNING", d: "MISSED 48H SCAN WINDOW. BUYER REFUNDED FROM ESCROW. LABEL NOTIFIED." },
    { n: "STRIKE 02", t: "7-DAY HOLD", d: "ALL PAYOUTS FROZEN 7 DAYS. NEXT DROP SLOT FORFEITED." },
    { n: "STRIKE 03", t: "AUTOMATIC PERMANENT BAN", d: "LABEL REMOVED FROM CORE HQ. OPEN ESCROW RETURNED TO PARENTS." }
];
export function BrandPortalView({ onBack, backLabel = "SIGN OUT", partner = "studio@kineticlabs.jp", onSfx }) {
    const sfx = (k) => onSfx && onSfx(k);
    const [now, setNow] = React.useState(() => Date.now());
    const [orders, setOrders] = React.useState(() => bpSeedOrders(Date.now()));
    const [released, setReleased] = React.useState(BP_RELEASED_START);
    const [flash, setFlash] = React.useState(null);
    const [strikes, setStrikes] = React.useState(0);
    const [pitches, setPitches] = React.useState([
        { id: "P015-01", name: "WAXED CANVAS CHORE COAT", category: "TOP", wholesale: 34, units: 40 }
    ]);
    const [form, setForm] = React.useState({ name: "", category: "TOP", wholesale: "28", units: "36" });
    const [formError, setFormError] = React.useState(null);
    const timers = React.useRef([]);
    React.useEffect(() => {
        const id = window.setInterval(() => setNow(Date.now()), 1000);
        return () => {
            window.clearInterval(id);
            timers.current.forEach(t => window.clearTimeout(t));
        };
    }, []);
    React.useEffect(() => {
        const k = (e) => { if (e.key === "Escape")
            onBack(); };
        window.addEventListener("keydown", k);
        return () => window.removeEventListener("keydown", k);
    }, [onBack]);
    const heldInQueue = orders.filter(o => o.status === "locked" || o.status === "scanning").reduce((a, o) => a + o.payout, 0);
    const seedQueue = React.useMemo(() => bpSeedOrders(0).reduce((a, o) => a + o.payout, 0), []);
    const pending = BP_PENDING_START - seedQueue + heldInQueue;
    const scanned = orders.filter(o => o.status === "released").length;
    const standing = strikes === 0 ? "GOOD STANDING" : strikes === 1 ? "WARNING ISSUED" : strikes === 2 ? "7-DAY PAYOUT HOLD" : "PERMANENTLY BANNED";
    const scan = (id) => {
        const o = orders.find(x => x.id === id);
        if (!o || o.status !== "locked")
            return;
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
    const submit = (e) => {
        e.preventDefault();
        const name = form.name.trim();
        if (!name) {
            setFormError("GARMENT NAME REQUIRED");
            return;
        }
        if (!Number.isFinite(wholesaleNum) || wholesaleNum <= 0) {
            setFormError("ENTER A WHOLESALE PRICE");
            return;
        }
        if (overCap) {
            setFormError(`WHOLESALE CAPPED AT $${BP_MAX_WHOLESALE} SO RETAIL STAYS UNDER $60`);
            return;
        }
        if (!Number.isInteger(unitsNum) || unitsNum < 12 || unitsNum > 500) {
            setFormError("STOCK UNITS MUST BE 12–500");
            return;
        }
        if (pitches.length >= 6) {
            setFormError("6-PITCH LIMIT PER LABEL PER DROP");
            return;
        }
        sfx("latch");
        setPitches(p => [...p, { id: `P015-${bpPad(p.length + 1)}`, name: name.toUpperCase(), category: form.category, wholesale: wholesaleNum, units: unitsNum }]);
        setForm(f => ({ ...f, name: "" }));
        setFormError(null);
    };
    return (React.createElement("div", { className: "bp", role: "dialog", "aria-modal": "true", "aria-label": "Indie brand portal" },
        React.createElement("div", { className: "bp-atmos", "aria-hidden": "true" }),
        React.createElement("header", { className: "bp-top" },
            React.createElement("button", { className: "bp-back", onClick: () => { sfx("click"); onBack(); } }, backLabel),
            React.createElement("div", { className: "bp-top-title" },
                React.createElement("span", { className: "bp-kicker" }, "CORE // PARTNER CONSOLE"),
                React.createElement("b", { className: "silver-liquid" }, "48H ESCROW CONSOLE")),
            React.createElement("span", { className: "bp-top-chip" },
                React.createElement("i", null),
                "SIGNED IN // ",
                partner)),
        React.createElement("main", { className: "bp-scroll" },
            React.createElement("div", { className: "bp-wrap" },
                React.createElement("section", { className: "bp-card bp-standing silver-border", "aria-label": "Brand standing" },
                    React.createElement(GothicChromeAccent, { corners: ["tl", "br"] }),
                    React.createElement("div", { className: "bp-profile" },
                        React.createElement("span", { className: "bp-kicker" }, "ACTIVE LABEL PROFILE"),
                        React.createElement("h1", { className: "display bp-label" }, "KINETIC LABS"),
                        React.createElement("div", { className: "bp-profile-meta" },
                            React.createElement("span", null, "TOKYO"),
                            React.createElement("span", { className: "bp-verified" }, "\u2713 VERIFIED PARTNER"),
                            React.createElement("span", null, "SINCE 2021 // 7 CAPSULES"))),
                    React.createElement("div", { className: "bp-stats" },
                        React.createElement("div", { className: `bp-stat${strikes > 0 ? " warn" : ""}` },
                            React.createElement("span", null, "ESCROW STRIKES"),
                            React.createElement("b", null,
                                strikes,
                                " / 3"),
                            React.createElement("small", null, standing),
                            React.createElement("div", { className: "bp-pips", "aria-hidden": "true" }, [0, 1, 2].map(i => React.createElement("i", { key: i, className: i < strikes ? "on" : "" })))),
                        React.createElement("div", { className: "bp-stat" },
                            React.createElement("span", null, "ON-TIME SCAN RATE"),
                            React.createElement("b", null, "99.4%"),
                            React.createElement("small", null, "LAST 90 DAYS // 312 ORDERS")),
                        React.createElement("div", { className: "bp-stat" },
                            React.createElement("span", null, "PENDING ESCROW"),
                            React.createElement("b", { key: `p${pending}`, className: flash ? "tick-down" : "" }, bpUsd(pending)),
                            React.createElement("small", null, "HELD // AWAITING ORIGIN SCAN")),
                        React.createElement("div", { className: "bp-stat good" },
                            React.createElement("span", null, "RELEASED PAYOUTS"),
                            React.createElement("b", { key: `r${released}`, className: flash ? "tick-up" : "" }, bpUsd(released)),
                            React.createElement("small", null, flash ? `+${bpUsd(flash.amt)} JUST RELEASED` : "PAID // LIFETIME")))),
                React.createElement("div", { className: "bp-grid" },
                    React.createElement("section", { className: "bp-card bp-queue", "aria-label": "48-hour shipping escrow queue" },
                        React.createElement("div", { className: "bp-sec-head" },
                            React.createElement("div", null,
                                React.createElement("span", { className: "bp-kicker" }, "02 // LIVE QUEUE"),
                                React.createElement("h2", { className: "display bp-h2" }, "48-HOUR SHIPPING ESCROW")),
                            React.createElement("div", { className: "bp-sec-meta" },
                                React.createElement("span", null,
                                    orders.length - scanned,
                                    " AWAITING SCAN // ",
                                    scanned,
                                    " RELEASED"),
                                React.createElement("button", { className: "bp-mini", onClick: resetQueue }, "RESET DEMO"))),
                        React.createElement("div", { className: "bp-table-head", "aria-hidden": "true" },
                            React.createElement("span", null, "ORDER"),
                            React.createElement("span", null, "LOT // SIZE"),
                            React.createElement("span", null, "WINDOW"),
                            React.createElement("span", null, "PAYOUT"),
                            React.createElement("span", null, "STATUS")),
                        React.createElement("ul", { className: "bp-orders" }, orders.map(o => {
                            const left = o.deadline - now;
                            const urgent = left < 16 * BP_HOUR;
                            const done = o.status === "released";
                            return (React.createElement("li", { key: o.id, className: `bp-order s-${o.status}${urgent && !done ? " urgent" : ""}` },
                                o.status === "scanning" && React.createElement("div", { className: "bp-scanbeam", "aria-hidden": "true" }),
                                React.createElement("div", { className: "bp-o-id" },
                                    React.createElement("b", null, o.id),
                                    React.createElement("span", null,
                                        "PARENT APPROVED // ",
                                        o.carrier)),
                                React.createElement("div", { className: "bp-o-lot" },
                                    React.createElement("b", null,
                                        "LOT ",
                                        o.lot,
                                        " ",
                                        o.piece),
                                    React.createElement("span", null,
                                        "SIZE ",
                                        o.size)),
                                React.createElement("div", { className: "bp-o-time", "aria-live": urgent ? "polite" : undefined },
                                    done ? React.createElement(React.Fragment, null,
                                        React.createElement("b", null, "SCANNED"),
                                        React.createElement("span", null, "WITHIN WINDOW"))
                                        : React.createElement(React.Fragment, null,
                                            React.createElement("b", null, bpClock(left)),
                                            React.createElement("span", null, urgent ? "REMAINING — URGENT" : "REMAINING")),
                                    !done && React.createElement("i", { className: "bp-o-bar" },
                                        React.createElement("i", { style: { width: `${Math.max(0, Math.min(100, (left / (48 * BP_HOUR)) * 100))}%` } }))),
                                React.createElement("div", { className: "bp-o-pay" },
                                    React.createElement("b", null, bpUsd(o.payout)),
                                    React.createElement("span", null, done ? "RELEASED" : "HELD")),
                                React.createElement("div", { className: "bp-o-status" },
                                    React.createElement("span", { className: `bp-badge ${done ? "ok" : o.status === "scanning" ? "scan" : ""}` }, done ? "CARRIER SCANNED // PAYOUT RELEASED" : o.status === "scanning" ? "READING LABEL…" : "ESCROW LOCKED"),
                                    !done && (React.createElement("button", { className: "bp-scan-btn", disabled: o.status === "scanning", onClick: () => scan(o.id) }, o.status === "scanning" ? "SCANNING…" : `SIMULATE ${o.carrier} ORIGIN SCAN`)))));
                        })),
                        React.createElement("p", { className: "bp-foot" }, "FUNDS RELEASE THE MOMENT THE CARRIER LOGS AN ORIGIN SCAN \u2014 NOT WHEN THE LABEL PRINTS.")),
                    React.createElement("div", { className: "bp-side" },
                        React.createElement("section", { className: "bp-card bp-pitch", "aria-label": "Drop 015 capsule submission" },
                            React.createElement("span", { className: "bp-kicker" }, "03 // SUNDAY CURATION SLOT"),
                            React.createElement("h2", { className: "display bp-h2" }, "PITCH DROP 015"),
                            React.createElement("p", { className: "bp-copy" }, "25 FITS MAKE THE CUT EACH SUNDAY. RETAIL MUST STAY UNDER $60."),
                            React.createElement("form", { className: "bp-form", onSubmit: submit, noValidate: true },
                                React.createElement("label", { className: "bp-field" },
                                    React.createElement("span", null, "GARMENT NAME"),
                                    React.createElement("input", { value: form.name, maxLength: 40, placeholder: "E.G. RIPSTOP SHELL ANORAK", onChange: e => setForm(f => ({ ...f, name: e.target.value })) })),
                                React.createElement("div", { className: "bp-field" },
                                    React.createElement("span", null, "CATEGORY"),
                                    React.createElement("div", { className: "bp-toggle", role: "radiogroup", "aria-label": "Category" }, ["TOP", "BOTTOM"].map(c => (React.createElement("button", { type: "button", key: c, role: "radio", "aria-checked": form.category === c, className: form.category === c ? "on" : "", onClick: () => { sfx("click"); setForm(f => ({ ...f, category: c })); } }, c))))),
                                React.createElement("div", { className: "bp-field-row" },
                                    React.createElement("label", { className: `bp-field${overCap ? " bad" : ""}` },
                                        React.createElement("span", null, "WHOLESALE (\u2264 $35)"),
                                        React.createElement("input", { inputMode: "decimal", value: form.wholesale, onChange: e => setForm(f => ({ ...f, wholesale: e.target.value.replace(/[^0-9.]/g, "") })) })),
                                    React.createElement("label", { className: "bp-field" },
                                        React.createElement("span", null, "STOCK UNITS"),
                                        React.createElement("input", { inputMode: "numeric", value: form.units, onChange: e => setForm(f => ({ ...f, units: e.target.value.replace(/[^0-9]/g, "") })) }))),
                                React.createElement("div", { className: `bp-retail${overCap ? " bad" : ""}` },
                                    React.createElement("span", null, "EST. RETAIL"),
                                    React.createElement("b", null, retail ? `$${retail}` : "—"),
                                    React.createElement("small", null, overCap ? "OVER CAP — RETAIL WOULD BREAK $60" : "UNDER $60 ✓")),
                                formError && React.createElement("div", { className: "bp-error", role: "alert" }, formError),
                                React.createElement("button", { className: "bp-submit", type: "submit" }, "SUBMIT FOR SUNDAY CURATION")),
                            React.createElement("div", { className: "bp-sub-head" },
                                React.createElement("span", null, "SUBMITTED FOR SUNDAY CURATION"),
                                React.createElement("span", null,
                                    pitches.length,
                                    " / 6")),
                            React.createElement("ul", { className: "bp-pitches" }, pitches.map(p => (React.createElement("li", { key: p.id },
                                React.createElement("span", { className: "bp-p-id" }, p.id),
                                React.createElement("div", null,
                                    React.createElement("b", null, p.name),
                                    React.createElement("small", null,
                                        p.category,
                                        " // $",
                                        p.wholesale,
                                        " WHOLESALE // ",
                                        p.units,
                                        " UNITS")),
                                React.createElement("span", { className: "bp-p-state" }, "IN REVIEW")))))),
                        React.createElement("section", { className: "bp-card bp-rules", "aria-label": "3-strike auto-ban policy" },
                            React.createElement("span", { className: "bp-kicker" }, "04 // RULEBOOK"),
                            React.createElement("h2", { className: "display bp-h2" }, "3-STRIKE AUTO-BAN"),
                            React.createElement(DaggerStarDivider, { className: "bp-divider" }),
                            React.createElement("ol", { className: "bp-ladder" }, BP_LADDER.map((r, i) => (React.createElement("li", { key: r.n, className: i < strikes ? "hit" : i === strikes ? "next" : "" },
                                React.createElement("span", { className: "bp-l-n" }, r.n),
                                React.createElement("div", null,
                                    React.createElement("b", null, r.t),
                                    React.createElement("small", null, r.d)),
                                i < 2 && React.createElement("span", { className: "bp-l-arrow", "aria-hidden": "true" }, "\u2192"))))),
                            React.createElement("div", { className: "bp-rule-actions" },
                                React.createElement("button", { className: "bp-mini", disabled: strikes >= 3, onClick: () => { sfx("latch"); setStrikes(s => Math.min(3, s + 1)); } }, "SIMULATE MISSED WINDOW"),
                                React.createElement("button", { className: "bp-mini", disabled: strikes === 0, onClick: () => { sfx("click"); setStrikes(0); } }, "CLEAR STRIKES")))))))));
}
