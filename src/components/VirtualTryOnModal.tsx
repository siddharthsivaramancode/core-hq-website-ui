import React, { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { GothicChromeAccent, DaggerStarDivider } from "./GothicChromeAccent.js";

export type TryOnPreset = "STUDIO_01" | "STREET_02" | "MIRROR_03";

export interface VirtualTryOnModalProps {
  open: boolean;
  onClose: () => void;
  /** Renders the shared 3D model at the angle for the chosen preset. */
  renderModel?: (preset: number) => ReactNode;
  /** Drop / lot reference shown in the HUD line. */
  code?: string;
}

const PRESETS: { id: TryOnPreset; hint: string; angle: number }[] = [
  { id: "STUDIO_01", hint: "FRONT // -15 DEG", angle: -15 },
  { id: "STREET_02", hint: "3/4 // +35 DEG", angle: 35 },
  { id: "MIRROR_03", hint: "REAR // 165 DEG", angle: 165 }
];

/** Original chrome compass glyph used for the three camera presets. */
function PresetGlyph({ variant }: { variant: number }): React.ReactElement {
  const gid = `vto-glyph-${variant}`;
  const angle = PRESETS[variant]?.angle ?? 0;
  return (
    <svg viewBox="0 0 100 100" className="vto-glyph" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".45" stopColor="#C9CED8" />
          <stop offset="1" stopColor="#5A5E68" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="27" fill="none" stroke={`url(#${gid})`} strokeWidth="1.1" opacity=".85" />
      <circle cx="50" cy="50" r="2.4" fill="#E8EBF1" />
      <g transform={`rotate(${angle} 50 50)`}>
        <ellipse cx="50" cy="37" rx="10" ry="6" fill="none" stroke={`url(#${gid})`} strokeWidth="1.7" />
        <path d="M50 43v15" stroke={`url(#${gid})`} strokeWidth="1.7" strokeLinecap="round" />
      </g>
      <path d="M30 50a20 20 0 0 1 40 0" fill="none" stroke={`url(#${gid})`} strokeWidth="1" strokeDasharray="2 3" opacity=".65" />
      <path d="M28 50h4M68 50h4" stroke={`url(#${gid})`} strokeWidth="1" />
    </svg>
  );
}

export function VirtualTryOnModal({
  open,
  onClose,
  renderModel,
  code
}: VirtualTryOnModalProps): React.ReactElement | null {
  const [preset, setPreset] = useState(0);
  const [photo, setPhoto] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "scan" | "done">("idle");
  const objectUrl = useRef<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const pick = (i: number) => {
    setPreset(i);
    setPhase("idle");
  };

  const upload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    const url = URL.createObjectURL(file);
    objectUrl.current = url;
    setPhoto(url);
    setPhase("idle");
  };

  const scan = () => {
    if (phase === "scan") return;
    setPhase("scan");
    timer.current = window.setTimeout(() => setPhase("done"), 1500);
  };

  return (
    <div className="vto" role="dialog" aria-modal="true" aria-label="Virtual try-on">
      <button className="vto-scrim" aria-label="Close try-on" onClick={onClose}></button>
      <div className="vto-card">
        <div className="vto-head">
          <div>
            <div className="vto-kicker">04 // VIRTUAL TRY-ON // {code || "DROP 014"}</div>
            <div className="display vto-title">3D FIT LAB</div>
          </div>
          <button className="vto-x" onClick={onClose} aria-label="Close try-on">✕</button>
        </div>

        <DaggerStarDivider className="vto-divider" />

        <div className="vto-presets" role="group" aria-label="Model camera presets">
          {PRESETS.map((p, i) => (
            <button
              key={p.id}
              className={`vto-preset${i === preset ? " on" : ""}`}
              aria-pressed={i === preset}
              onClick={() => pick(i)}
            >
              <div className="vto-preset-fig"><PresetGlyph variant={i} /></div>
              <span className="vto-preset-id">{p.id}</span>
              <span className="vto-preset-hint">{p.hint}</span>
            </button>
          ))}
        </div>

        <label className="vto-upload">
          <span>UPLOAD MIRROR SELFIE (OPTIONAL BACKDROP)</span>
          <input type="file" accept="image/*" onChange={upload} />
        </label>

        <div className={`vto-stage${phase === "done" ? " done" : ""}${photo ? " has-photo" : ""}`}>
          {photo && <img className="vto-photo-bg" src={photo} alt="Uploaded mirror selfie backdrop" />}
          <div className="vto-model">{renderModel ? renderModel(preset) : null}</div>
          <GothicChromeAccent corners={["tl", "br"]} />
          {phase === "scan" && <div className="vto-scanline"></div>}
          {phase === "done" && <div className="vto-rendered">FIT MAPPED // {PRESETS[preset].id}</div>}
          <div className="vto-stage-tag">
            {phase === "done" ? "RENDER COMPLETE" : photo ? "MIRROR BACKDROP // AR" : "SPATIAL RIG // DRAG TO ORBIT"}
          </div>
        </div>

        <div className="vto-status" role="status">
          {phase === "scan" ? "MAPPING POSE KEYPOINTS..." : phase === "done" ? `FIT MAPPED // ${PRESETS[preset].id}` : "DRAG THE MODEL OR PICK A CAMERA ANGLE"}
        </div>
        <button className="vto-cta" onClick={scan} disabled={phase === "scan"}>
          {phase === "scan" ? "SCANNING..." : phase === "done" ? "RE-SCAN & RENDER FIT" : "SCAN & RENDER FIT"}
        </button>
        <div className="vto-note">PROCEDURAL SVG RIG // 1.5S SILVER LASER PASS // NOTHING STORED</div>
      </div>
    </div>
  );
}
