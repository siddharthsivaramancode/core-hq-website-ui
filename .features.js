/* =====================================================================
   DROP 014 EXTENSIONS — brands, matrix, rails, dossier, archive, SFX
   ===================================================================== */
const BRAND_BY_ID = {
  t01: "KINETIC LABS", t02: "NOIR ATELIER", t03: "CONCRETE YOUTH",
  t04: "KINETIC LABS", t05: "STATIC FORM", t06: "NOIR ATELIER",
  b07: "CONCRETE YOUTH", b08: "STATIC FORM", b09: "NOIR ATELIER",
  b10: "KINETIC LABS", b11: "CONCRETE YOUTH", b12: "STATIC FORM"
};
[...TOPS, ...BOTTOMS].forEach(it => { it.brand = BRAND_BY_ID[it.id] || "KINETIC LABS"; });
const BRAND_INFO = {
  "KINETIC LABS": { city: "BROOKLYN, NY", capsules: 7, score: "99.4%", strikes: 0, since: 2021, note: "CUT-AND-SEW UTILITY FOR PEOPLE WHO MOVE THROUGH THE CITY AFTER DARK." },
  "NOIR ATELIER": { city: "LOS ANGELES, CA", capsules: 4, score: "99.1%", strikes: 0, since: 2022, note: "SMALL-RUN NIGHTWEAR SILHOUETTES, CUT IN MATTE BLACK AND HARDWARE." },
  "CONCRETE YOUTH": { city: "CHICAGO, IL", capsules: 9, score: "98.8%", strikes: 0, since: 2020, note: "WORKWEAR BUILT FROM THE GROUND UP. REINFORCED KNEE, CARGO AND CANVAS." },
  "STATIC FORM": { city: "LONDON, UK", capsules: 6, score: "99.6%", strikes: 0, since: 2019, note: "PRECISION PATTERNS AND TECHNICAL FABRICS WITH A QUIET SURFACE." }
};
const brandOf = item => item.brand || "KINETIC LABS";
function matrixFits(state) {
  const b = bundle(state.lockedCombos);
  if (b.t === 2 && b.b === 2) return b.fits.slice(0, 4);
  const tops = [TOPS[state.topIndex], TOPS[(state.topIndex + 1) % TOPS.length]];
  const bottoms = [BOTTOMS[state.bottomIndex], BOTTOMS[(state.bottomIndex + 1) % BOTTOMS.length]];
  const fits = [];
  tops.forEach(t => bottoms.forEach(bt => fits.push({ top: t, bottom: bt })));
  return fits;
}
function matrixLocked(state) {
  const b = bundle(state.lockedCombos);
  return b.t === 2 && b.b === 2;
}
function synergyOf(top, bottom) {
  return 92 + ((Number(top.lot) + Number(bottom.lot)) % 7);
}
const ARCHIVE_DROPS = [
  { code: "013", name: "CHROME STATIC", sets: [[TOPS[0], BOTTOMS[4]], [TOPS[1], BOTTOMS[5]]], note: "SILVER HARDWARE / FADED BLACK CANVAS / 12 LOTS" },
  { code: "012", name: "HEAVYWEIGHT UTILITY", sets: [[TOPS[5], BOTTOMS[0]], [TOPS[3], BOTTOMS[3]]], note: "480GSM FLEECE / SIX-POCKET CARGO / 12 LOTS" },
  { code: "011", name: "MIDNIGHT RUN", sets: [[TOPS[2], BOTTOMS[2]], [TOPS[4], BOTTOMS[1]]], note: "CRINKLE NYLON / PLATINUM TAPING / 12 LOTS" }
];
const TICKER_EVENTS = [
  "LOT 04 CROPPED BOMBER // ONLY 3 LEFT IN SIZE M",
  "@KAI.ARCHIVE LOCKED $89 4-FIT MATRIX",
  "ALL PIECES UNDER $60 // SUNDAY MIDNIGHT WIPE",
  "DROP 014 // 72% CLAIMED // 428 LOTS REMAIN"
];

/* ---------- synthesized mechanical SFX ---------- */
let sfxEnabled = true;
try { sfxEnabled = localStorage.getItem("core-sfx") !== "off"; } catch (e) {}
let sfxCtx = null;
function sfxAudio() {
  if (!sfxEnabled) return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!sfxCtx) sfxCtx = new AC();
    if (sfxCtx.state === "suspended") sfxCtx.resume();
    return sfxCtx;
  } catch (e) { return null; }
}
function playSfx(kind = "click") {
  const ctx = sfxAudio(); if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = kind === "latch" ? "triangle" : "square";
  osc.frequency.setValueAtTime(kind === "latch" ? 760 : kind === "swipe" ? 1850 : 2300, t);
  if (kind === "latch") osc.frequency.exponentialRampToValueAtTime(290, t + .13);
  else if (kind === "swipe") osc.frequency.exponentialRampToValueAtTime(1150, t + .045);
  gain.gain.setValueAtTime(.0001, t);
  gain.gain.exponentialRampToValueAtTime(kind === "latch" ? .028 : .014, t + .007);
  gain.gain.exponentialRampToValueAtTime(.0001, t + (kind === "latch" ? .18 : .055));
  osc.connect(gain).connect(ctx.destination);
  osc.start(t); osc.stop(t + (kind === "latch" ? .2 : .07));
}
function setSfxEnabled(on) {
  sfxEnabled = on;
  try { localStorage.setItem("core-sfx", on ? "on" : "off"); } catch (e) {}
}

/* ---------- live ticker ---------- */
function LiveTicker() {
  return html`<div className="live-ticker" role="status" aria-label="Live drop telemetry">
    <div className="ticker-track">
      ${[...TICKER_EVENTS, ...TICKER_EVENTS].map((t, i) => html`<span key=${i}><i>//</i>${t}</span>`)}
    </div>
  </div>`;
}

/* ---------- clickable brand credit ---------- */
function BrandLink({ item, className = "" }) {
  const { dispatch } = useApp();
  return html`<button type="button" className=${`brand-link ${className}`} aria-label=${`Open ${brandOf(item)} brand dossier`}
    onClick=${e => { e.stopPropagation(); buzz(8); playSfx("click"); dispatch({ type: "DOSSIER", brand: brandOf(item) }); }}>${brandOf(item)}</button>`;
}

/* ---------- desktop telemetry rails ---------- */
function DesktopRails({ side, kind = "grid" }) {
  const { state, dispatch } = useApp();
  const active = kind === "builder"
    ? { top: TOPS[state.topIndex], bottom: BOTTOMS[state.bottomIndex] }
    : SETS[state.feedIndex];
  const b = bundle(state.lockedCombos);
  if (side === "left") return html`<aside className="app-rail rail-left" aria-label="Drop telemetry">
    <div className="rail-head"><span>DROP ${DROP} // 72% CLAIMED</span><b>LIVE</b></div>
    <div className="rail-stock">
      <div className="rail-label"><span>STOCK // 428 LOTS</span><span>428 / 594</span></div>
      <div className="rail-meter"><i style=${{ width: "72%" }}></i></div>
    </div>
    <div className="rail-block">
      <div className="rail-label"><span>FABRIC MASS</span><span>TOP // LOT ${active.top.lot}</span></div>
      <b>${active.top.spec}</b>
      <small>${active.bottom.spec}</small>
    </div>
    <div className="rail-block rail-mini-stat">
      <div className="rail-label"><span>CAPSULE</span><span>${b.label}</span></div>
      <b>${b.price}</b>
      <small>${b.fits.length} OUTFIT${b.fits.length === 1 ? "" : "S"} // ${b.t + b.b} PIECES</small>
    </div>
    <div className="rail-lot-head"><span>QUICK JUMP // LOTS</span><span>01—06</span></div>
    <div className="rail-lots">
      ${(kind === "builder" ? TOPS : SETS.map(s => s.top)).map((it, i) => html`<button key=${it.id} className=${`rail-lot ${i === (kind === "builder" ? state.topIndex : state.feedIndex) ? "on" : ""}`}
        aria-label=${`Jump to ${kind === "builder" ? "lot" : "set"} ${it.lot} ${it.name}`}
        onClick=${() => { playSfx("swipe"); buzz(8); kind === "builder" ? dispatch({ type: "TOP", i }) : dispatch({ type: "FEED", i }); }}>
        <span>${pad(i + 1)}</span><div className="rail-lot-art"><${Garment} item=${it}/></div>
      </button>`)}
    </div>
    <div className="rail-foot">ARCHIVE // ${ARCHIVE_DROPS[0].code} // SEALED</div>
  </aside>`;
  return html`<aside className="app-rail rail-right" aria-label="Combo telemetry">
    <div className="rail-head"><span>SYNERGY // COMBO</span><b>${synergyOf(active.top, active.bottom)}%</b></div>
    <div className="rail-meter"><i style=${{ width: `${synergyOf(active.top, active.bottom)}%` }}></i></div>
    <div className="rail-preview"><${Outfit} top=${active.top} bottom=${active.bottom} fit="A"/></div>
    <div className="rail-combo-name">${active.top.name}</div>
    <div className="rail-combo-name muted">× ${active.bottom.name}</div>
    <div className="rail-meta"><span>LOT ${active.top.lot} / ${active.bottom.lot}</span><span>${brandOf(active.top)}</span></div>
    <button className="rail-3d" onClick=${() => { playSfx("click"); dispatch({ type: "OPEN_BUILDER", mode: "3d", top: kind === "builder" ? state.topIndex : state.feedIndex, bottom: kind === "builder" ? state.bottomIndex : (state.feedIndex + 1) % BOTTOMS.length }); }}>
      <${ScanFace} size=${14}/> [ 3D ORBITAL RIG ]
    </button>
    <button className="rail-3d rail-matrix-btn" onClick=${() => { playSfx("click"); dispatch({ type: "MATRIX", open: true }); }}>
      [ VIEW 4-FIT MATRIX ]
    </button>
    <div className="rail-foot">${state.lockedCombos.length} LOCKED // 48H SCAN ESCROW</div>
  </aside>`;
}

/* ---------- 2 × 2 matrix visualizer ---------- */
function MatrixModal() {
  const { state, dispatch } = useApp();
  if (!state.matrixOpen) return null;
  const fits = matrixFits(state);
  const locked = matrixLocked(state);
  const send = () => {
    playSfx("latch");
    dispatch({ type: "SEND_MATRIX", fits: fits.map(f => ({ top: f.top.id, bottom: f.bottom.id })) });
  };
  return html`<div className="matrix-modal" role="dialog" aria-modal="true" aria-label="4 outfit matrix">
    <button className="matrix-scrim" aria-label="Close 4-fit matrix" onClick=${() => dispatch({ type: "MATRIX", open: false })}></button>
    <${motion.div} className="matrix-card glass silver-border" initial=${{ opacity: 0, y: 18 }} animate=${{ opacity: 1, y: 0 }} transition=${FADE}>
      <${GothicChromeAccent} corners=${["tl", "br"]}/>
      <div className="matrix-head">
        <div>
          <div className="matrix-kicker">2 TOPS × 2 BOTTOMS // 4 OUTFITS // ONE LINK</div>
          <div className="display matrix-title">4-FIT MATRIX</div>
        </div>
        <button className="vto-x" onClick=${() => dispatch({ type: "MATRIX", open: false })} aria-label="Close 4-fit matrix">✕</button>
      </div>
      <div className="matrix-grid">
        ${fits.map((f, i) => html`<article className="matrix-cell" key=${`${f.top.id}-${f.bottom.id}`}>
          <div className="matrix-cell-head"><span>COMBO ${pad(i + 1)}</span><${BrandLink} item=${f.top}/></div>
          <div className="matrix-art"><${Outfit} top=${f.top} bottom=${f.bottom} fit=${i === 1 ? "B" : i === 2 ? "C" : "A"}/></div>
          <div className="matrix-cell-name">${f.top.name}<i>×</i>${f.bottom.name}</div>
          <div className="matrix-cell-foot"><${BrandLink} item=${f.bottom}/><span>${money(PRICING.matrix / 4)} / FIT</span></div>
        </article>`)}
      </div>
      <button className="matrix-send" onClick=${send}>${locked ? "SEND 4-FIT MATRIX TO PARENT" : "LOCK + SEND 4-FIT MATRIX"} (${money(PRICING.matrix)})</button>
      <div className="matrix-note">${locked ? "MATRIX LOCKED // 2 TOPS + 2 BOTTOMS // 4 COMBINATIONS" : "PREVIEW MATRIX // THIS LOCKS ALL FOUR COMBINATIONS AT THE $89 MATRIX PRICE"}</div>
    <//>
  </div>`;
}

/* ---------- brand dossier slide-over ---------- */
function BrandDossier() {
  const { state, dispatch } = useApp();
  const brand = state.dossierBrand;
  if (!brand) return null;
  const info = BRAND_INFO[brand] || { city: "INDEPENDENT", capsules: 1, score: "99.0%", strikes: 0, since: 2024, note: "INDEPENDENT LABEL // DROP 014." };
  const pieces = [...TOPS, ...BOTTOMS].filter(it => brandOf(it) === brand);
  const close = () => dispatch({ type: "DOSSIER", brand: null });
  return html`<div className="dossier" role="dialog" aria-modal="true" aria-label=${`${brand} brand dossier`}>
    <button className="dossier-scrim" aria-label="Close brand dossier" onClick=${close}></button>
    <aside className="dossier-panel">
      <${GothicChromeAccent} corners=${["tl", "bl"]}/>
      <div className="dossier-head">
        <div>
          <div className="dossier-kicker">INDIE DOSSIER // DROP ${DROP}</div>
          <div className="display dossier-title">${brand}</div>
          <div className="mono c-hi" style=${{ fontSize: 9, marginTop: 7 }}>${info.city} // SINCE ${info.since}</div>
        </div>
        <button className="vto-x" onClick=${close} aria-label="Close brand dossier">✕</button>
      </div>
      <${DaggerStarDivider} className="dossier-divider"/>
      <div className="dossier-score">
        <div><span>48H SCAN SCORE</span><b>${info.score}</b><small>ON-TIME // ${info.strikes} STRIKES</small></div>
        <div><span>CAPSULES</span><b>${pad(info.capsules)}</b><small>DROP 014 PIECES // ${pad(pieces.length)}</small></div>
      </div>
      <p className="dossier-note">${info.note}</p>
      <div className="dossier-sub">OTHER PIECES // DROP ${DROP}</div>
      <div className="dossier-pieces">
        ${pieces.map(it => html`<div className="dossier-piece" key=${it.id}>
          <div className="dossier-piece-art"><${Garment} item=${it}/></div>
          <div className="dossier-piece-meta"><span>LOT ${it.lot} // ${it.kind.toUpperCase()}</span><b>${it.name}</b><small>${it.colorway} // ${it.spec}</small></div>
          <span className="dossier-piece-price">${money(PRICING[it.kind])}</span>
        </div>`)}
      </div>
      <button className="dossier-cta" onClick=${close}>RETURN TO DROP ${DROP}</button>
    </aside>
  </div>`;
}

/* ---------- vanished drops archive ---------- */
function Archive() {
  const { dispatch } = useApp();
  return html`<div className="archive-scroll">
    <div className="archive-inner">
      <div className="archive-head">
        <div>
          <div className="mono c-muted" style=${{ fontSize: 9 }}>03 // ARCHIVE // VANISHED DROPS</div>
          <h2 className="display archive-title">EVERY SUNDAY<br/>DISAPPEARS.</h2>
        </div>
        <div className="archive-head-note mono c-hi">NO RESTOCK.<br/>NO RETURNS.<br/>NO REPEATS.</div>
      </div>
      ${ARCHIVE_DROPS.map((d, di) => html`<article className="archive-card" key=${d.code}>
        <div className="archive-card-head">
          <div><span className="archive-code">DROP ${d.code}</span><h3 className="display archive-name">${d.name}</h3></div>
          <span className="archive-seal">VANISHED // SUNDAY 12:00 AM</span>
        </div>
        <div className="archive-fits">
          ${d.sets.map(([top, bottom], i) => html`<div className="archive-look" key=${i}>
            <div className="archive-look-art"><${Outfit} top=${top} bottom=${bottom} fit=${i === 1 ? "B" : "A"}/></div>
            <div className="archive-look-meta"><span>LOOK ${pad(i + 1)}</span><b>${top.name} × ${bottom.name}</b><${BrandLink} item=${top}/></div>
          </div>`)}
        </div>
        <div className="archive-card-foot"><span>${d.note}</span><span>${di === 0 ? "12 / 12 LOTS CLAIMED" : "SOLD OUT // SEALED"}</span></div>
      </article>`)}
      <button className="archive-back" onClick=${() => dispatch({ type: "VIEW", view: "grid" })}>← BACK TO DROP 014</button>
    </div>
  </div>`;
}
