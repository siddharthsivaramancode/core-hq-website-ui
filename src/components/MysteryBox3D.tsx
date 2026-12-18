import React from "react";

/**
 * FRIDAY 4PM MYSTERY VAULT — a real CSS-3D sealed crate.
 *
 * Built from two cuboids (body + hinged lid) in a preserve-3d scene. Each face
 * is shaded from the current yaw against a fixed key light, the crate can be
 * dragged to orbit (with inertia and an idle auto-spin), and the lid swings
 * open on its back hinge whenever `openKey` changes (a reservation).
 */

export type VaultSize = "S" | "M" | "L";

export interface MysteryBox3DProps {
  size: VaultSize;
  remaining: number;
  /** Countdown text shown on the padlock plate, e.g. "2D 04:11:09". */
  countdown: string;
  /** Change this value to play the lid-open reveal. */
  openKey?: number;
  reducedMotion?: boolean;
}

type FaceName = "front" | "back" | "left" | "right" | "top" | "bottom";

const MB_SCALE: Record<VaultSize, number> = { S: 0.84, M: 1, L: 1.14 };
const MB_LIGHT = -32;

function mbShade(yaw: number, faceDeg: number): number {
  const a = ((yaw + faceDeg - MB_LIGHT) * Math.PI) / 180;
  return 0.42 + 0.66 * Math.max(0, Math.cos(a));
}

function MbStar({ size = 46, id }: { size?: number; id: string }): React.ReactElement {
  return (
    <svg viewBox="-50 -50 100 100" width={size} height={size} aria-hidden="true" className="mb-star">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset=".38" stopColor="#c9ced8" /><stop offset=".6" stopColor="#5d626c" /><stop offset=".82" stopColor="#f2f4f8" /><stop offset="1" stopColor="#8b909a" />
        </linearGradient>
      </defs>
      <circle r="44" fill="none" stroke={`url(#${id})`} strokeWidth="2" />
      <circle r="36" fill="none" stroke={`url(#${id})`} strokeWidth=".8" strokeDasharray="2 3" />
      <path d="M0 -40L7 -7L40 0L7 7L0 40L-7 7L-40 0L-7 -7Z" fill={`url(#${id})`} stroke="#0a0a0d" strokeWidth=".8" />
      <circle r="5" fill="#0a0a0d" stroke={`url(#${id})`} strokeWidth="1.4" />
    </svg>
  );
}

interface CuboidProps {
  w: number;
  h: number;
  d: number;
  yaw: number;
  className?: string;
  style?: React.CSSProperties;
  faces: Partial<Record<FaceName, React.ReactNode>>;
  faceClass?: Partial<Record<FaceName, string>>;
}

function Cuboid({ w, h, d, yaw, className, style, faces, faceClass = {} }: CuboidProps): React.ReactElement {
  const spec: { n: FaceName; fw: number; fh: number; t: string; deg: number | null }[] = [
    { n: "front", fw: w, fh: h, t: `translateZ(${d / 2}px)`, deg: 0 },
    { n: "back", fw: w, fh: h, t: `rotateY(180deg) translateZ(${d / 2}px)`, deg: 180 },
    { n: "right", fw: d, fh: h, t: `rotateY(90deg) translateZ(${w / 2}px)`, deg: 90 },
    { n: "left", fw: d, fh: h, t: `rotateY(-90deg) translateZ(${w / 2}px)`, deg: -90 },
    { n: "top", fw: w, fh: d, t: `rotateX(90deg) translateZ(${h / 2}px)`, deg: null },
    { n: "bottom", fw: w, fh: d, t: `rotateX(-90deg) translateZ(${h / 2}px)`, deg: null }
  ];
  return (
    <div className={`mb-cub${className ? ` ${className}` : ""}`} style={{ width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2, ...style }}>
      {spec.map(f => {
        const light = f.deg === null ? (f.n === "top" ? 1.12 : 0.28) : mbShade(yaw, f.deg);
        return (
          <div key={f.n} className={`mb-face mb-${f.n}${faceClass[f.n] ? ` ${faceClass[f.n]}` : ""}`}
            style={{ width: f.fw, height: f.fh, left: (w - f.fw) / 2, top: (h - f.fh) / 2, transform: f.t, ["--mb-l" as string]: light.toFixed(3) } as React.CSSProperties}>
            {faces[f.n]}
          </div>
        );
      })}
    </div>
  );
}

export function MysteryBox3D({ size, remaining, countdown, openKey = 0, reducedMotion = false }: MysteryBox3DProps): React.ReactElement {
  const uid = React.useId().replace(/:/g, "");
  const st = React.useRef({ yaw: -28, pitch: -20, vel: 0, dragging: false, lastX: 0, lastY: 0, lastT: 0, idle: 0, bob: 0 });
  const [, force] = React.useReducer((n: number) => (n + 1) % 1e9, 0);
  const [open, setOpen] = React.useState(false);
  const soldOut = remaining <= 0;

  React.useEffect(() => {
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(48, now - last) / 16.667;
      last = now;
      const s = st.current;
      if (!s.dragging && !reducedMotion) {
        if (Math.abs(s.vel) > 0.02) { s.yaw += s.vel * dt; s.vel *= Math.pow(0.95, dt); }
        else { s.vel = 0; s.idle += dt; if (s.idle > 70) s.yaw += 0.28 * dt; }
        s.pitch += (-20 - s.pitch) * 0.04 * dt;
        s.bob += 0.035 * dt;
      }
      force();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);

  React.useEffect(() => {
    if (!openKey) return;
    setOpen(true);
    const s = st.current;
    const k = Math.round((s.yaw + 20) / 360);
    s.yaw = -20 + 360 * k; s.vel = 0; s.idle = 0;
    const t = window.setTimeout(() => setOpen(false), 2400);
    return () => window.clearTimeout(t);
  }, [openKey]);

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = st.current;
    s.dragging = true; s.vel = 0; s.idle = 0; s.lastX = e.clientX; s.lastY = e.clientY; s.lastT = performance.now();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = st.current;
    if (!s.dragging) return;
    const now = performance.now();
    const dx = (e.clientX - s.lastX) * 0.6, dy = (e.clientY - s.lastY) * 0.3;
    const frames = Math.max(0.5, (now - s.lastT) / 16.667);
    s.yaw += dx;
    s.pitch = Math.max(-42, Math.min(-4, s.pitch - dy));
    s.vel = s.vel * 0.4 + (dx / frames) * 0.6;
    s.lastX = e.clientX; s.lastY = e.clientY; s.lastT = now;
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = st.current;
    if (!s.dragging) return;
    s.dragging = false;
    if (performance.now() - s.lastT > 90) s.vel = 0;
    s.vel = Math.max(-16, Math.min(16, s.vel));
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  };
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); st.current.vel = -6; }
    if (e.key === "ArrowRight") { e.preventDefault(); st.current.vel = 6; }
  };

  const { yaw, pitch, bob } = st.current;
  const W = 170, BH = 132, D = 170, LW = 178, LH = 32, LD = 178;
  const float = reducedMotion ? 0 : Math.sin(bob) * 5;
  const scale = MB_SCALE[size];
  const az = ((Math.round(yaw) % 360) + 360) % 360;

  const strapV = <i className="mb-strap v" aria-hidden="true"></i>;
  const rivets = <span className="mb-rivets" aria-hidden="true"><i></i><i></i><i></i><i></i></span>;

  const body = (
    <Cuboid w={W} h={BH} d={D} yaw={yaw} className="mb-body" style={{ transform: `translateY(${LH / 2}px)` }}
      faceClass={{ top: "mb-inside" }}
      faces={{
        front: <>
          {rivets}{strapV}
          <div className="mb-front-plate">
            <span className="mb-k">MYSTERY LOT // DROP XIV</span>
            <b className="mb-size">{size}</b>
            <span className="mb-k">{soldOut ? "SIZE RUN EXHAUSTED" : `${String(remaining).padStart(2, "0")} SEALED IN SIZE ${size}`}</span>
          </div>
          <div className="mb-lock" aria-hidden="true">
            <svg viewBox="0 0 40 46" width="30" height="35">
              <path d="M10 20V13a10 10 0 0 1 20 0v7" fill="none" stroke={`url(#mbl-${uid})`} strokeWidth="4" strokeLinecap="round" />
              <defs><linearGradient id={`mbl-${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#8b909a" /><stop offset="1" stopColor="#e9edf3" /></linearGradient></defs>
              <rect x="4" y="19" width="32" height="25" rx="4" fill={`url(#mbl-${uid})`} stroke="#0a0a0d" strokeWidth="1" />
              <circle cx="20" cy="29" r="3.4" fill="#0a0a0d" /><path d="M20 31v7" stroke="#0a0a0d" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            <span>{countdown}</span>
          </div>
        </>,
        back: <>{rivets}{strapV}<div className="mb-back-plate"><span className="mb-k">CORE // VAULT</span><div className="mb-barcode"></div><span className="mb-k">LOT ?? // NO PREVIEW // NO RETURNS</span></div></>,
        right: <>{rivets}<div className="mb-side-txt">SEALED // FRI 16:00</div></>,
        left: <>{rivets}<div className="mb-side-txt">SIZE-POOLED STOCK</div></>,
        top: <div className="mb-glow-core"><span>?</span></div>,
        bottom: null
      }} />
  );

  const lid = (
    <div className={`mb-lid-hinge${open ? " open" : ""}`}
      style={{ width: LW, height: LH, marginLeft: -LW / 2, marginTop: -LH / 2, transform: `translateY(${-BH / 2}px) rotateX(${open ? 112 : 0}deg)`, transformOrigin: `50% 100% ${-LD / 2}px` }}>
      <Cuboid w={LW} h={LH} d={LD} yaw={yaw} className="mb-lid" style={{ left: "50%", top: "50%" }}
        faces={{
          front: <div className="mb-lid-band"><span>DO NOT OPEN BEFORE 4:00 PM</span></div>,
          back: <div className="mb-lid-band"></div>,
          left: <div className="mb-lid-band"></div>,
          right: <div className="mb-lid-band"></div>,
          top: <div className="mb-lid-top"><MbStar size={86} id={`mbs-${uid}`} /><i className="mb-strap h"></i><i className="mb-strap v"></i></div>,
          bottom: null
        }} />
    </div>
  );

  return (
    <div className={`mb-scene${soldOut ? " sold" : ""}${open ? " revealing" : ""}`} tabIndex={0} onKeyDown={onKey}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      role="img" aria-label={`3D sealed mystery crate, size ${size}, ${remaining} remaining. Drag to inspect.`}>
      <div className="mb-floor" style={{ transform: `translate(-50%, -50%) rotateX(78deg) rotateZ(${-yaw}deg)` }} aria-hidden="true">
        <svg viewBox="-100 -100 200 200">
          <circle r="96" fill="none" stroke="#d9dce3" strokeOpacity=".18" strokeWidth=".5" />
          <circle r="78" fill="none" stroke="#d9dce3" strokeOpacity=".55" strokeWidth=".7" />
          <circle r="60" fill="none" stroke="#ffffff" strokeOpacity=".8" strokeWidth="1" />
          <circle r="60" fill="none" stroke="#e9eef8" strokeOpacity=".18" strokeWidth="6" />
          {Array.from({ length: 36 }, (_, i) => {
            const a = (i * 10 * Math.PI) / 180, r1 = i % 9 === 0 ? 66 : 72;
            return <line key={i} x1={Math.sin(a) * r1} y1={Math.cos(a) * r1} x2={Math.sin(a) * 78} y2={Math.cos(a) * 78} stroke="#d9dce3" strokeOpacity={i % 9 === 0 ? 0.9 : 0.4} strokeWidth=".6" />;
          })}
        </svg>
      </div>
      <div className="mb-shadow" style={{ transform: `translate(-50%, -50%) scale(${(1 - float / 60) * scale})` }} aria-hidden="true"></div>
      <div className="mb-beam" aria-hidden="true"></div>
      <div className="mb-rig" style={{ transform: `translateY(${-14 + float}px) rotateX(${pitch}deg) rotateY(${yaw}deg) scale3d(${scale}, ${scale}, ${scale})` }}>
        {body}
        {lid}
      </div>
      {soldOut && <div className="mb-sold-stamp">SOLD OUT // SIZE {size}</div>}
      <div className="mb-az">AZ // {String(az).padStart(3, "0")}°</div>
    </div>
  );
}
