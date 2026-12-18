import React, { useEffect, useRef, useState } from "react";
import { GothicChromeAccent, DaggerStarDivider } from "./GothicChromeAccent.js";
const PRESETS = [
    { id: "STUDIO_01", hint: "FRONT // -15 DEG", angle: -15 },
    { id: "STREET_02", hint: "3/4 // +35 DEG", angle: 35 },
    { id: "MIRROR_03", hint: "REAR // 165 DEG", angle: 165 }
];
/** Original chrome compass glyph used for the three camera presets. */
function PresetGlyph({ variant }) {
    const gid = `vto-glyph-${variant}`;
    const angle = PRESETS[variant]?.angle ?? 0;
    return (React.createElement("svg", { viewBox: "0 0 100 100", className: "vto-glyph", "aria-hidden": "true" },
        React.createElement("defs", null,
            React.createElement("linearGradient", { id: gid, x1: "0", y1: "0", x2: "1", y2: "1" },
                React.createElement("stop", { offset: "0", stopColor: "#FFFFFF" }),
                React.createElement("stop", { offset: ".45", stopColor: "#C9CED8" }),
                React.createElement("stop", { offset: "1", stopColor: "#5A5E68" }))),
        React.createElement("circle", { cx: "50", cy: "50", r: "27", fill: "none", stroke: `url(#${gid})`, strokeWidth: "1.1", opacity: ".85" }),
        React.createElement("circle", { cx: "50", cy: "50", r: "2.4", fill: "#E8EBF1" }),
        React.createElement("g", { transform: `rotate(${angle} 50 50)` },
            React.createElement("ellipse", { cx: "50", cy: "37", rx: "10", ry: "6", fill: "none", stroke: `url(#${gid})`, strokeWidth: "1.7" }),
            React.createElement("path", { d: "M50 43v15", stroke: `url(#${gid})`, strokeWidth: "1.7", strokeLinecap: "round" })),
        React.createElement("path", { d: "M30 50a20 20 0 0 1 40 0", fill: "none", stroke: `url(#${gid})`, strokeWidth: "1", strokeDasharray: "2 3", opacity: ".65" }),
        React.createElement("path", { d: "M28 50h4M68 50h4", stroke: `url(#${gid})`, strokeWidth: "1" })));
}
export function VirtualTryOnModal({ open, onClose, renderModel, code }) {
    const [preset, setPreset] = useState(0);
    const [photo, setPhoto] = useState(null);
    const [phase, setPhase] = useState("idle");
    const objectUrl = useRef(null);
    const timer = useRef(null);
    useEffect(() => {
        return () => {
            if (objectUrl.current)
                URL.revokeObjectURL(objectUrl.current);
            if (timer.current !== null)
                window.clearTimeout(timer.current);
        };
    }, []);
    useEffect(() => {
        if (!open)
            return;
        const onKey = (e) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onClose]);
    if (!open)
        return null;
    const pick = (i) => {
        setPreset(i);
        setPhase("idle");
    };
    const upload = (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file)
            return;
        if (objectUrl.current)
            URL.revokeObjectURL(objectUrl.current);
        const url = URL.createObjectURL(file);
        objectUrl.current = url;
        setPhoto(url);
        setPhase("idle");
    };
    const scan = () => {
        if (phase === "scan")
            return;
        setPhase("scan");
        timer.current = window.setTimeout(() => setPhase("done"), 1500);
    };
    return (React.createElement("div", { className: "vto", role: "dialog", "aria-modal": "true", "aria-label": "Virtual try-on" },
        React.createElement("button", { className: "vto-scrim", "aria-label": "Close try-on", onClick: onClose }),
        React.createElement("div", { className: "vto-card" },
            React.createElement("div", { className: "vto-head" },
                React.createElement("div", null,
                    React.createElement("div", { className: "vto-kicker" },
                        "04 // VIRTUAL TRY-ON // ",
                        code || "DROP 014"),
                    React.createElement("div", { className: "display vto-title" }, "3D FIT LAB")),
                React.createElement("button", { className: "vto-x", onClick: onClose, "aria-label": "Close try-on" }, "\u2715")),
            React.createElement(DaggerStarDivider, { className: "vto-divider" }),
            React.createElement("div", { className: "vto-presets", role: "group", "aria-label": "Model camera presets" }, PRESETS.map((p, i) => (React.createElement("button", { key: p.id, className: `vto-preset${i === preset ? " on" : ""}`, "aria-pressed": i === preset, onClick: () => pick(i) },
                React.createElement("div", { className: "vto-preset-fig" },
                    React.createElement(PresetGlyph, { variant: i })),
                React.createElement("span", { className: "vto-preset-id" }, p.id),
                React.createElement("span", { className: "vto-preset-hint" }, p.hint))))),
            React.createElement("label", { className: "vto-upload" },
                React.createElement("span", null, "UPLOAD MIRROR SELFIE (OPTIONAL BACKDROP)"),
                React.createElement("input", { type: "file", accept: "image/*", onChange: upload })),
            React.createElement("div", { className: `vto-stage${phase === "done" ? " done" : ""}${photo ? " has-photo" : ""}` },
                photo && React.createElement("img", { className: "vto-photo-bg", src: photo, alt: "Uploaded mirror selfie backdrop" }),
                React.createElement("div", { className: "vto-model" }, renderModel ? renderModel(preset) : null),
                React.createElement(GothicChromeAccent, { corners: ["tl", "br"] }),
                phase === "scan" && React.createElement("div", { className: "vto-scanline" }),
                phase === "done" && React.createElement("div", { className: "vto-rendered" },
                    "FIT MAPPED // ",
                    PRESETS[preset].id),
                React.createElement("div", { className: "vto-stage-tag" }, phase === "done" ? "RENDER COMPLETE" : photo ? "MIRROR BACKDROP // AR" : "SPATIAL RIG // DRAG TO ORBIT")),
            React.createElement("div", { className: "vto-status", role: "status" }, phase === "scan" ? "MAPPING POSE KEYPOINTS..." : phase === "done" ? `FIT MAPPED // ${PRESETS[preset].id}` : "DRAG THE MODEL OR PICK A CAMERA ANGLE"),
            React.createElement("button", { className: "vto-cta", onClick: scan, disabled: phase === "scan" }, phase === "scan" ? "SCANNING..." : phase === "done" ? "RE-SCAN & RENDER FIT" : "SCAN & RENDER FIT"),
            React.createElement("div", { className: "vto-note" }, "PROCEDURAL SVG RIG // 1.5S SILVER LASER PASS // NOTHING STORED"))));
}
