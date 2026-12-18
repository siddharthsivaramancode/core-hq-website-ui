import React from "react";
import { GothicChromeAccent } from "./GothicChromeAccent.js";
import { MannequinStage } from "./MannequinGL.js";
const RIG_E = 0.17;
const RIG_PI = Math.PI;
const RIG_VB = { x: -260, y: -34, w: 520, h: 790 };
/* ------------------------------------------------------------------ math */
const rigLerp = (a, b, t) => a + (b - a) * t;
const rigTri = (t, v) => t <= 1 ? rigLerp(v[0], v[1], Math.max(0, t)) : rigLerp(v[1], v[2], Math.min(1, t - 1));
const rigNorm = (deg) => ((Math.round(deg) % 360) + 360) % 360;
const rigR = (y, a, b, ox = 0, oz = 0) => ({ y, a, b, ox, oz });
const rigF = (n) => n.toFixed(1);
function rigView(yawDeg) {
    const r = (yawDeg * RIG_PI) / 180;
    return { c: Math.cos(r), s: Math.sin(r), e: RIG_E };
}
function rigProj(v, x, y, z) {
    const X = x * v.c + z * v.s;
    const D = -x * v.s + z * v.c;
    return { x: X, y: y + D * v.e, d: D };
}
function rigRP(v, r, phi, lift = 0) {
    return rigProj(v, r.ox + (r.a + lift) * Math.cos(phi), r.y, r.oz + (r.b + lift) * Math.sin(phi));
}
/** sign > 0 when the surface normal at phi faces the camera; magnitude ~ facing amount */
function rigFacing(v, r, phi) {
    const nx = r.b * Math.cos(phi), nz = r.a * Math.sin(phi);
    const len = Math.hypot(nx, nz) || 1;
    return (-nx * v.s + nz * v.c) / len;
}
/** Catmull-Rom densify a ring stack so silhouettes read as smooth curves. */
function rigDensify(rs, step = 11) {
    const out = [];
    const keys = ["y", "a", "b", "ox", "oz"];
    for (let i = 0; i < rs.length - 1; i++) {
        const p0 = rs[Math.max(0, i - 1)], p1 = rs[i], p2 = rs[i + 1], p3 = rs[Math.min(rs.length - 1, i + 2)];
        const n = Math.max(1, Math.ceil((p2.y - p1.y) / step));
        for (let k = 0; k < n; k++) {
            const t = k / n, t2 = t * t, t3 = t2 * t;
            const o = {};
            keys.forEach(key => {
                const a0 = p0[key], a1 = p1[key], a2 = p2[key], a3 = p3[key];
                o[key] = 0.5 * (2 * a1 + (-a0 + a2) * t + (2 * a0 - 5 * a1 + 4 * a2 - a3) * t2 + (-a0 + 3 * a1 - 3 * a2 + a3) * t3);
            });
            o.y = rigLerp(p1.y, p2.y, t);
            out.push(o);
        }
    }
    out.push({ ...rs[rs.length - 1] });
    return out;
}
function rigAt(rs, y) {
    if (y <= rs[0].y)
        return rs[0];
    for (let i = 0; i < rs.length - 1; i++) {
        const a = rs[i], b = rs[i + 1];
        if (y <= b.y) {
            const t = (y - a.y) / (b.y - a.y || 1);
            return { y, a: rigLerp(a.a, b.a, t), b: rigLerp(a.b, b.b, t), ox: rigLerp(a.ox, b.ox, t), oz: rigLerp(a.oz, b.oz, t) };
        }
    }
    return rs[rs.length - 1];
}
function rigExtremes(v, r) {
    const phiR = Math.atan2(r.b * v.s, r.a * v.c);
    return { L: rigRP(v, r, phiR + RIG_PI), R: rigRP(v, r, phiR), phiR };
}
/** Arc from the left extreme to the right extreme, through the back or front half. */
function rigArc(v, r, front, n = 16) {
    const { phiR } = rigExtremes(v, r);
    const phiL = phiR + RIG_PI;
    const mid = phiL + RIG_PI / 2;
    const dMid = -(r.ox + r.a * Math.cos(mid)) * v.s + (r.oz + r.b * Math.sin(mid)) * v.c;
    const centre = -r.ox * v.s + r.oz * v.c;
    const dir = (dMid > centre) === front ? 1 : -1;
    const pts = [];
    for (let i = 0; i <= n; i++)
        pts.push(rigRP(v, r, phiL + (dir * RIG_PI * i) / n));
    return pts;
}
function rigLoft(v, rs) {
    const n = rs.length;
    const pts = [...rigArc(v, rs[0], false)];
    for (let i = 1; i < n - 1; i++)
        pts.push(rigExtremes(v, rs[i]).R);
    pts.push(...rigArc(v, rs[n - 1], true).reverse());
    for (let i = n - 2; i >= 1; i--)
        pts.push(rigExtremes(v, rs[i]).L);
    return "M" + pts.map(p => `${rigF(p.x)} ${rigF(p.y)}`).join("L") + "Z";
}
/** Visible portion of a ring (optionally restricted to a phi window). */
function rigRingLine(v, r, lift = 0, from = 0, to = RIG_PI * 2, n = 40, wave = 0) {
    let d = "", pen = false;
    for (let i = 0; i <= n; i++) {
        const phi = from + ((to - from) * i) / n;
        const vis = rigFacing(v, r, phi) > 0.02;
        if (!vis) {
            pen = false;
            continue;
        }
        const p = rigRP(v, r, phi, lift + (wave ? Math.sin(phi * 7) * wave : 0));
        d += `${pen ? "L" : "M"}${rigF(p.x)} ${rigF(p.y)}`;
        pen = true;
    }
    return d;
}
/** Hidden (back) portion of a ring, used by the x-ray wireframe. */
function rigRingBack(v, r, n = 32) {
    let d = "", pen = false;
    for (let i = 0; i <= n; i++) {
        const phi = (RIG_PI * 2 * i) / n;
        if (rigFacing(v, r, phi) > 0.02) {
            pen = false;
            continue;
        }
        const p = rigRP(v, r, phi);
        d += `${pen ? "L" : "M"}${rigF(p.x)} ${rigF(p.y)}`;
        pen = true;
    }
    return d;
}
/** A curve living on a loft surface: samples of [y, phiDeg, lift]. */
function rigCurve(v, rs, samples) {
    let d = "", pen = false;
    samples.forEach(([y, deg, lift]) => {
        const r = rigAt(rs, y), phi = (deg * RIG_PI) / 180;
        if (rigFacing(v, r, phi) <= 0.03) {
            pen = false;
            return;
        }
        const p = rigRP(v, r, phi, lift || 0);
        d += `${pen ? "L" : "M"}${rigF(p.x)} ${rigF(p.y)}`;
        pen = true;
    });
    return d;
}
function rigLine(y0, y1, deg, lift = 1, n = 14) {
    const out = [];
    for (let i = 0; i <= n; i++) {
        const t = i / n;
        out.push([rigLerp(y0, y1, t), typeof deg === "number" ? deg : deg(t), lift]);
    }
    return out;
}
/** Closed patch on a surface. Filled only when fully visible, else outlined. */
function rigPatch(v, rs, outline) {
    let full = true;
    const pts = outline.map(([y, deg, lift]) => {
        const r = rigAt(rs, y), phi = (deg * RIG_PI) / 180;
        if (rigFacing(v, r, phi) <= 0.03)
            full = false;
        return rigRP(v, r, phi, lift || 1);
    });
    if (full)
        return { d: "M" + pts.map(p => `${rigF(p.x)} ${rigF(p.y)}`).join("L") + "Z", full };
    return { d: rigCurve(v, rs, [...outline, outline[0]]), full };
}
function rigSurfPt(v, rs, y, deg, lift = 0) {
    const r = rigAt(rs, y), phi = (deg * RIG_PI) / 180;
    return { ...rigRP(v, r, phi, lift), f: rigFacing(v, r, phi) };
}
/* ---------------------------------------------------------------- colour */
function rigHex(h) {
    let s = h.replace("#", "");
    if (s.length === 3)
        s = s.split("").map(c => c + c).join("");
    const n = parseInt(s.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rigMix(a, b, t) {
    const A = rigHex(a), B = rigHex(b), k = Math.max(0, Math.min(1, t));
    const c = A.map((x, i) => Math.round(x + (B[i] - x) * k));
    return `#${c.map(x => x.toString(16).padStart(2, "0")).join("")}`;
}
function rigRamp(stops, v) {
    if (v <= stops[0][0])
        return stops[0][1];
    for (let i = 0; i < stops.length - 1; i++) {
        const [a, ca] = stops[i], [b, cb] = stops[i + 1];
        if (v <= b)
            return rigMix(ca, cb, (v - a) / (b - a));
    }
    return stops[stops.length - 1][1];
}
const RIG_LIGHTS = {
    STUDIO: { label: "STUDIO FLASH", key: -26, amb: 0.36, kd: 0.78, ks: 0.2, rim: 0.26, rimCol: "#ffffff", top: 0.17, bottom: 0.3,
        env: [[-38, 30, 1.3], [58, 26, 0.72], [0, 90, 0.22]], wire: "#e9edf5" },
    RIM: { label: "CYBER RIM", key: -8, amb: 0.13, kd: 0.34, ks: 0.12, rim: 1.05, rimCol: "#bfe6ff", top: 0.05, bottom: 0.48,
        env: [[-150, 34, 1.5], [150, 34, 1.5], [-40, 40, 0.32], [0, 60, 0.12]], wire: "#9fe8ff" },
    SHADOW: { label: "SHADOW LAB", key: -70, amb: 0.05, kd: 1.02, ks: 0.32, rim: 0.12, rimCol: "#d9dce3", top: 0.03, bottom: 0.62,
        env: [[-118, 34, 1.3], [-60, 26, 0.5], [0, 60, 0.05]], wire: "#d9dce3" }
};
const RIG_CHROME = { base: "#7c828e", shade: "#262930", hi: "#e3e7ee", deep: "#040506", trim: "#ffffff" };
const RIG_SHOE = { base: "#2a2b31", shade: "#111115", hi: "#6d717b", deep: "#000000", trim: "#d4d7dd" };
function rigFabricStops(t, L) {
    const kx = Math.sin((L.key * RIG_PI) / 180), kz = Math.cos((L.key * RIG_PI) / 180);
    const ramp = [[0, t.deep], [0.42, t.shade], [0.78, t.base], [1.08, t.hi], [1.5, "#f5f7fb"]];
    const out = [];
    for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const nx = Math.max(-0.985, Math.min(0.985, u * 2 - 1)), nz = Math.sqrt(1 - nx * nx);
        const diff = Math.max(0, nx * kx + nz * kz);
        const b = L.amb + L.kd * diff + L.ks * Math.pow(diff, 24);
        const rim = Math.pow(Math.abs(nx), 5) * L.rim;
        out.push({ o: u, c: rigMix(rigRamp(ramp, b), L.rimCol, rim * 0.72) });
    }
    return out;
}
function rigChromeStops(L, t = RIG_CHROME) {
    const ramp = [[0, t.deep], [0.25, t.shade], [0.62, t.base], [1.0, t.hi], [1.4, "#ffffff"]];
    const out = [];
    for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        const nx = Math.max(-0.995, Math.min(0.995, u * 2 - 1));
        const refl = (2 * Math.asin(nx) * 180) / RIG_PI;
        let e = 0.1;
        L.env.forEach(([ang, w, k]) => { e += k * Math.exp(-Math.pow((refl - ang) / w, 2)); });
        const rim = Math.pow(Math.abs(nx), 7) * L.rim;
        out.push({ o: u, c: rigMix(rigRamp(ramp, e), L.rimCol, rim * 0.8) });
    }
    return out;
}
export function rigTopStyle(g) {
    const n = g.name.toUpperCase();
    const base = { hood: true, zip: "none", pocket: "kangaroo", collar: "hood", quilt: false, snaps: false, ribHem: true, cords: true, yoke: false };
    if (n.includes("HALF-ZIP"))
        return { ...base, hood: false, collar: "stand", zip: "half", cords: false, yoke: true };
    if (n.includes("FULL-ZIP"))
        return { ...base, zip: "full", pocket: "welt" };
    if (n.includes("PUFFER"))
        return { ...base, hood: false, collar: "funnel", zip: "full", pocket: "welt", quilt: true, cords: false, ribHem: false };
    if (n.includes("BOMBER"))
        return { ...base, hood: false, collar: "rib", zip: "full", pocket: "welt", cords: false };
    if (n.includes("COACH"))
        return { ...base, hood: false, collar: "shirt", snaps: true, pocket: "welt", cords: false, ribHem: false };
    return base;
}
export function rigBottomStyle(g) {
    const n = g.name.toUpperCase();
    const base = { cargo: false, knee: false, stripe: false, toggle: false, cuff: false, carpenter: false, balloon: false, wide: 1 };
    if (n.includes("CARGO"))
        return { ...base, cargo: true, wide: 1.1 };
    if (n.includes("CARPENTER"))
        return { ...base, carpenter: true, wide: 1.02 };
    if (n.includes("PARACHUTE"))
        return { ...base, toggle: true, balloon: true, wide: 1.14 };
    if (n.includes("JOGGER"))
        return { ...base, cuff: true, wide: 0.86 };
    if (n.includes("DOUBLE-KNEE"))
        return { ...base, knee: true, wide: 1.04 };
    if (n.includes("TRACK"))
        return { ...base, stripe: true, wide: 0.96 };
    return { ...base, cargo: true, wide: 1.1 };
}
function rigGeometry(sil, ts, bs) {
    const S = rigTri(sil, [90, 102, 117]);
    const H = rigTri(sil, [312, 350, 388]);
    const CY = rigTri(sil, [386, 402, 424]);
    const SA = rigTri(sil, [25, 28, 32]);
    const D = rigTri(sil, [50, 55, 61]);
    const W = rigTri(sil, [35, 41, 48]) * bs.wide;
    const stack = rigTri(sil, [1, 2, 4]);
    const P = rigTri(sil, [74, 78, 83]);
    const torsoKeys = [
        rigR(116, 25, 24, 0, 1), rigR(126, 34, 31), rigR(136, S * 0.7, D * 0.82), rigR(150, S * 0.95, D * 0.95),
        rigR(166, S, D), rigR(214, S * 0.99, D * 1.03), rigR(272, S * 0.975, D * 1.01)
    ];
    if (ts.ribHem)
        torsoKeys.push(rigR(H - 16, S * 0.96, D * 0.99), rigR(H - 11, S * 0.92, D * 0.95), rigR(H, S * 0.9, D * 0.93));
    else
        torsoKeys.push(rigR(H - 14, S * 0.965, D * 0.99), rigR(H, S * 0.97, D));
    let torso = rigDensify(torsoKeys.filter((r, i, arr) => i === 0 || r.y > arr[i - 1].y + 2));
    if (ts.quilt)
        torso = torso.map(r => r.y > 150 && r.y < H - 6 ? { ...r, a: r.a + 4.5 * Math.abs(Math.sin((RIG_PI * (r.y - 150)) / 42)), b: r.b + 4 * Math.abs(Math.sin((RIG_PI * (r.y - 150)) / 42)) } : r);
    const sleeve = (m) => {
        let rs = rigDensify([
            rigR(162, SA * 0.7, SA * 0.8, m * (S - 24)), rigR(180, SA, SA * 1.05, m * (S - 8)), rigR(240, SA * 0.98, SA, m * (S + 4)),
            rigR(312, SA * 0.94, SA * 0.96, m * (S + 11)), rigR(CY - 16, SA * 0.9, SA * 0.92, m * (S + 15)),
            rigR(CY - 10, SA * 0.66, SA * 0.7, m * (S + 16)), rigR(CY, SA * 0.62, SA * 0.66, m * (S + 16))
        ]);
        if (ts.quilt)
            rs = rs.map(r => r.y > 170 && r.y < CY - 14 ? { ...r, a: r.a + 3.5 * Math.abs(Math.sin((RIG_PI * (r.y - 170)) / 38)) } : r);
        if (sil > 1.2)
            rs = rs.map(r => r.y > CY - 70 && r.y < CY - 12 ? { ...r, a: r.a + (sil - 1) * 3 * Math.abs(Math.sin((r.y - CY) / 9)) } : r);
        return rs;
    };
    const hand = (m) => rigDensify([
        rigR(CY - 8, 11, 13, m * (S + 16)), rigR(CY + 12, 13.5, 15, m * (S + 17)), rigR(CY + 32, 12, 13, m * (S + 17.5), 1), rigR(CY + 46, 6, 7, m * (S + 16.5), 1)
    ], 6);
    const neck = rigDensify([rigR(84, 15, 16, 0, 3), rigR(100, 16, 17, 0, 1), rigR(134, 20, 20)]);
    const head = rigDensify([
        rigR(0, 3, 3), rigR(7, 22, 25), rigR(20, 33, 37), rigR(40, 38, 42), rigR(56, 37.5, 42, 0, 2),
        rigR(70, 33, 39, 0, 5), rigR(82, 25, 31, 0, 7), rigR(93, 13, 17, 0, 6)
    ], 7);
    const hood = ts.hood ? rigDensify([
        rigR(30, 6, 5, 0, -38), rigR(38, 22, 17, 0, -38), rigR(56, 39, 31, 0, -32), rigR(82, 47, 39, 0, -24),
        rigR(110, 47, 40, 0, -15), rigR(134, 40, 34, 0, -6)
    ]) : null;
    const lining = hood ? hood.map(r => ({ ...r, a: Math.max(2, r.a - 8), b: Math.max(2, r.b - 8), oz: r.oz + 7 })).slice(1, -2) : null;
    let collar = null;
    if (ts.collar === "rib")
        collar = rigDensify([rigR(112, 22, 22, 0, 2), rigR(122, 27, 26, 0, 2), rigR(130, 31, 29, 0, 1)], 5);
    if (ts.collar === "stand")
        collar = rigDensify([rigR(100, 21, 21, 0, 2), rigR(116, 25, 25, 0, 2), rigR(130, 31, 29, 0, 1)], 6);
    if (ts.collar === "funnel")
        collar = rigDensify([rigR(92, 25, 25, 0, 2), rigR(110, 29, 29, 0, 2), rigR(130, 36, 33, 0, 1)], 6);
    if (ts.collar === "shirt")
        collar = rigDensify([rigR(110, 22, 22, 0, 2), rigR(124, 30, 28, 0, 2), rigR(132, 33, 30, 0, 1)], 5);
    const pelvis = rigDensify([rigR(322, P * 0.96, 50), rigR(334, P, 52), rigR(372, P * 1.04, 55), rigR(408, P * 0.98, 51), rigR(432, P * 0.78, 44)]);
    const leg = (m) => {
        const keys = [rigR(398, 42, 46, m * 37), rigR(470, Math.max(38, W * 0.98), Math.max(41, W * 1.02), m * 40)];
        if (bs.cuff)
            keys.push(rigR(560, W * 0.86, W * 0.9, m * 41), rigR(650, W * 0.66, W * 0.7, m * 43), rigR(668, 20, 22, m * 43), rigR(684, 19, 21, m * 43));
        else if (bs.balloon)
            keys.push(rigR(560, W * 1.02, W * 1.05, m * 42), rigR(640, W * 1.1, W * 1.1, m * 43), rigR(676, W * 0.84, W * 0.86, m * 44), rigR(690, W * 0.7, W * 0.74, m * 44));
        else
            keys.push(rigR(560, W * 0.97, W, m * 42), rigR(630, W, W * 1.02, m * 43), rigR(694, W * 1.03, W * 1.04, m * 44));
        let rs = rigDensify(keys, 9);
        if (!bs.cuff) {
            const top = rs[rs.length - 1].y - 92;
            rs = rs.map(r => r.y > top ? { ...r, a: r.a + 3.4 * Math.abs(Math.sin(((r.y - top) / 92) * stack * RIG_PI)), b: r.b + 3 * Math.abs(Math.sin(((r.y - top) / 92) * stack * RIG_PI)) } : r);
        }
        return rs;
    };
    const shoe = (m) => rigDensify([
        rigR(672, 19, 24, m * 44, 6), rigR(690, 25, 37, m * 44, 11), rigR(706, 28, 44, m * 44, 13), rigR(716, 29, 46, m * 44, 13), rigR(722, 28, 45, m * 44, 13)
    ], 6);
    return {
        S, H, CY, W, stack, torso, sleeves: [sleeve(1), sleeve(-1)], hands: [hand(1), hand(-1)], neck, head, hood, lining, collar,
        pelvis, legs: [leg(1), leg(-1)], shoes: [shoe(1), shoe(-1)]
    };
}
const RIG_GSM = (spec) => {
    const m = spec.match(/(\d{3})\s*GSM/i);
    if (m)
        return `${m[1]}GSM`;
    if (/CANVAS|DUCK/i.test(spec))
        return "12OZ / 405GSM";
    if (/NYLON|TASLAN|TRICOT/i.test(spec))
        return "160GSM";
    if (/RIPSTOP/i.test(spec))
        return "220GSM";
    return "480GSM";
};
export function RigFigure({ top, bottom, yaw, sil = 1, light = "STUDIO", render = "TEXTURED", sway = 0, className, callouts = false }) {
    const uid = React.useId().replace(/:/g, "");
    const L = RIG_LIGHTS[light];
    const ts = React.useMemo(() => rigTopStyle(top), [top]);
    const bs = React.useMemo(() => rigBottomStyle(bottom), [bottom]);
    const xray = render === "XRAY";
    const geo = rigGeometry(sil, ts, bs);
    const v = rigView(yaw);
    const tt = top.tone, bt = bottom.tone;
    const grads = React.useMemo(() => ({
        chrome: rigChromeStops(L),
        top: rigFabricStops(tt, L),
        bottom: rigFabricStops(bt, L),
        shoe: rigFabricStops(RIG_SHOE, L),
        lining: rigFabricStops({ ...tt, base: tt.deep, shade: "#000000", hi: tt.shade }, L)
    }), [light, tt, bt]);
    const id = (k) => `rig-${uid}-${k}`;
    const url = (k) => `url(#${id(k)})`;
    const seam = tt.ln || "rgba(255,255,255,.2)";
    const bSeam = bt.ln || "rgba(255,255,255,.2)";
    const stitch = bt.stitch || bSeam;
    const wire = L.wire;
    const glow = xray ? "#7fe9ff" : "";
    const surf = (key, rs, fill, extra, overlay = true) => {
        const d = rigLoft(v, rs);
        if (xray) {
            const lines = [];
            for (let i = 0; i < rs.length; i += 3) {
                lines.push(React.createElement("path", { key: `f${i}`, d: rigRingLine(v, rs[i], 0, 0, RIG_PI * 2, 28), stroke: wire, strokeOpacity: ".55", strokeWidth: ".6", fill: "none" }));
                lines.push(React.createElement("path", { key: `b${i}`, d: rigRingBack(v, rs[i], 24), stroke: wire, strokeOpacity: ".14", strokeWidth: ".5", strokeDasharray: "2 3", fill: "none" }));
            }
            for (let k = 0; k < 12; k++) {
                const deg = k * 30;
                lines.push(React.createElement("path", { key: `m${k}`, d: rigCurve(v, rs, rs.filter((_, i) => i % 2 === 0).map(r => [r.y, deg, 0])), stroke: "#7fe9ff", strokeOpacity: ".42", strokeWidth: ".55", fill: "none" }));
            }
            return (React.createElement("g", { key: key },
                React.createElement("path", { d: d, fill: "rgba(110,220,255,.045)", stroke: "#bfefff", strokeOpacity: ".7", strokeWidth: ".9" }),
                lines,
                extra));
        }
        return (React.createElement("g", { key: key },
            React.createElement("path", { d: d, fill: fill }),
            overlay && React.createElement("path", { d: d, fill: url("vert") }),
            extra));
    };
    /** seam helper: in x-ray the seams glow cyan */
    const S = (d, col, w = 1, dash, op = 1) => xray
        ? React.createElement("g", null,
            React.createElement("path", { d: d, stroke: glow, strokeOpacity: ".25", strokeWidth: w + 3, fill: "none", strokeLinecap: "round" }),
            React.createElement("path", { d: d, stroke: "#dffaff", strokeWidth: Math.max(0.8, w * 0.8), fill: "none", strokeLinecap: "round", strokeDasharray: dash }))
        : React.createElement("path", { d: d, stroke: col, strokeWidth: w, fill: "none", strokeLinecap: "round", strokeDasharray: dash, opacity: op });
    const parts = [];
    const zOf = (ox, oz) => -ox * v.s + oz * v.c;
    /* ---- legs + shoes ---- */
    [0, 1].forEach(i => {
        const m = i === 0 ? 1 : -1;
        const lg = geo.legs[i], sh = geo.shoes[i];
        const outer = m > 0 ? 0 : 180;
        const hemY = lg[lg.length - 1].y;
        const det = [];
        det.push(React.createElement("g", { key: "crease" },
            S(rigCurve(v, lg, rigLine(452, hemY - 16, 90, 0.6)), "rgba(255,255,255,.13)", 1.6),
            S(rigCurve(v, lg, rigLine(452, hemY - 16, 96, 0.4)), "rgba(0,0,0,.35)", 1.2)));
        det.push(React.createElement("g", { key: "side" }, S(rigCurve(v, lg, rigLine(402, hemY - 4, outer, 0.8)), stitch, 0.9, "3 2.4")));
        det.push(React.createElement("g", { key: "inseam" }, S(rigCurve(v, lg, rigLine(430, hemY - 4, 180 - outer, 0.8)), "rgba(0,0,0,.4)", 0.9)));
        det.push(React.createElement("g", { key: "drape" },
            S(rigCurve(v, lg, rigLine(470, 540, t => 74 + t * 22, 0.5)), "rgba(0,0,0,.32)", 2),
            S(rigCurve(v, lg, rigLine(540, 610, t => 106 - t * 20, 0.5)), "rgba(0,0,0,.26)", 2)));
        if (bs.cargo) {
            const c = outer;
            const p = rigPatch(v, lg, [[468, c - 26, 2.5], [468, c + 26, 2.5], [562, c + 28, 3], [566, c, 3.4], [562, c - 28, 3]]);
            det.push(React.createElement("g", { key: "cargo" },
                p.full && !xray && React.createElement("path", { d: p.d, fill: bt.shade, opacity: ".55" }),
                S(p.d, stitch, 0.9, "2.6 2"),
                S(rigCurve(v, lg, rigLine(482, 482, 0).map((_, k) => [482, c - 27 + k * 54 / 14, 3.6])), "rgba(0,0,0,.5)", 1.4)));
            const sn = rigSurfPt(v, lg, 476, c, 4);
            if (sn.f > 0.05)
                det.push(React.createElement("circle", { key: "snap", cx: sn.x, cy: sn.y, r: "2.4", fill: xray ? "#dffaff" : url("chrome") }));
        }
        if (bs.knee) {
            const p = rigPatch(v, lg, [[498, 54, 2], [498, 126, 2], [594, 128, 2], [594, 52, 2]]);
            det.push(React.createElement("g", { key: "knee" },
                p.full && !xray && React.createElement("path", { d: p.d, fill: bt.hi, opacity: ".16" }),
                S(p.d, stitch, 0.9, "2.6 2")));
        }
        if (bs.stripe) {
            det.push(React.createElement("g", { key: "stripe" },
                S(rigCurve(v, lg, rigLine(404, hemY - 6, outer - 6, 1.2)), bt.trim, 2.2),
                S(rigCurve(v, lg, rigLine(404, hemY - 6, outer + 6, 1.2)), bt.trim, 2.2)));
        }
        if (bs.carpenter && m < 0) {
            const p = rigPatch(v, lg, [[466, outer - 8, 2], [466, outer + 8, 2], [536, outer + 8, 2], [536, outer - 8, 2]]);
            det.push(React.createElement("g", { key: "hammer" }, S(p.d, stitch, 1.1, "2.4 2")));
        }
        if (bs.carpenter && m > 0) {
            const p = rigPatch(v, lg, [[452, -14, 2], [452, 30, 2], [520, 30, 2], [520, -14, 2]]);
            det.push(React.createElement("g", { key: "util" }, S(p.d, stitch, 1, "2.4 2")));
        }
        if (bs.toggle) {
            const tg = rigSurfPt(v, lg, hemY - 6, outer + (m > 0 ? 30 : -30), 3);
            if (tg.f > 0.05)
                det.push(React.createElement("g", { key: "toggle" },
                    S(`M${rigF(tg.x)} ${rigF(tg.y)}l${rigF(m * 3)} 16`, bt.trim, 1),
                    React.createElement("rect", { x: tg.x + m * 3 - 3, y: tg.y + 14, width: "6", height: "9", rx: "2", fill: xray ? "#dffaff" : url("chrome") })));
            for (let k = 0; k < 5; k++)
                det.push(React.createElement("g", { key: `crk${k}` }, S(rigCurve(v, lg, rigLine(470 + k * 38, 492 + k * 38, t => 60 + k * 14 + t * 30, 0.6)), "rgba(255,255,255,.1)", 1.2)));
        }
        if (!bs.cuff) {
            const n = Math.max(1, Math.round(geo.stack));
            for (let k = 0; k < n; k++) {
                const y = hemY - 14 - k * (78 / Math.max(2, n));
                const r = rigAt(lg, y);
                det.push(React.createElement("g", { key: `stk${k}` },
                    S(rigRingLine(v, r, 1, 0, RIG_PI * 2, 36, 1.4), "rgba(0,0,0,.45)", 1.8),
                    S(rigRingLine(v, { ...r, y: y - 3 }, 1.4, 0, RIG_PI * 2, 30), "rgba(255,255,255,.1)", 1.2)));
            }
        }
        else {
            const r = rigAt(lg, 674);
            for (let k = 0; k < 18; k++) {
                const ph = (k / 18) * 360;
                det.push(React.createElement("g", { key: `cr${k}` }, S(rigCurve(v, lg, [[668, ph, 0.6], [684, ph, 0.6]]), "rgba(0,0,0,.35)", 0.7)));
            }
            det.push(React.createElement("g", { key: "cuffl" }, S(rigRingLine(v, r, 0.6), "rgba(0,0,0,.45)", 1)));
        }
        det.push(React.createElement("g", { key: "hem" }, S(rigRingLine(v, lg[lg.length - 1], 0.3), "rgba(0,0,0,.55)", 2.2)));
        const shoeNode = (React.createElement("g", { key: "shoe" },
            surf("shoe", sh, url("shoe")),
            !xray && React.createElement("path", { d: rigRingLine(v, rigAt(sh, 712), 0.5, 0, RIG_PI * 2, 40), stroke: RIG_SHOE.trim, strokeWidth: "5", fill: "none", strokeLinecap: "round" }),
            !xray && React.createElement("path", { d: rigRingLine(v, rigAt(sh, 712), 0.5, 0, RIG_PI * 2, 40), stroke: "#ffffff", strokeOpacity: ".5", strokeWidth: "1", fill: "none", transform: "translate(0 -2)" }),
            S(rigCurve(v, sh, rigLine(680, 700, t => 70 + t * 40, 0.5)), "rgba(255,255,255,.18)", 1)));
        parts.push({ key: `leg${i}`, z: -1000 + zOf(m * 42, 0), node: React.createElement("g", { key: `leg${i}` },
                shoeNode,
                surf("leg", lg, url("bottom"), det)) });
    });
    /* ---- pelvis / waistband ---- */
    {
        const pv = geo.pelvis;
        const det = [];
        det.push(React.createElement("g", { key: "wb" },
            S(rigRingLine(v, rigAt(pv, 336), 0.5), "rgba(0,0,0,.5)", 1.6),
            S(rigRingLine(v, rigAt(pv, 324), 0.5), bSeam, 0.8, "2.4 2")));
        det.push(React.createElement("g", { key: "fly" }, S(rigCurve(v, pv, [...rigLine(338, 394, 98, 0.8, 8), [402, 94, 0.8], [406, 90, 0.8]]), stitch, 1, "2.4 2")));
        det.push(React.createElement("g", { key: "pkt" },
            S(rigCurve(v, pv, rigLine(340, 380, t => 40 - t * 18, 0.8)), "rgba(0,0,0,.45)", 1.4),
            S(rigCurve(v, pv, rigLine(340, 380, t => 140 + t * 18, 0.8)), "rgba(0,0,0,.45)", 1.4)));
        if (geo.H < 340) {
            [84, 96].forEach((ph, k) => {
                const a = rigSurfPt(v, pv, 330, ph, 2);
                if (a.f > 0.1)
                    det.push(React.createElement("g", { key: `dc${k}` }, S(`M${rigF(a.x)} ${rigF(a.y)}l${rigF(-sway * 0.6 + (k ? 2 : -2))} 22`, bt.trim, 1.4)));
            });
        }
        parts.push({ key: "pelvis", z: -500, node: surf("pelvis", pv, url("bottom"), det, false) });
    }
    /* ---- arms ---- */
    [0, 1].forEach(i => {
        const m = i === 0 ? 1 : -1;
        const sl = geo.sleeves[i], hd = geo.hands[i];
        const det = [];
        det.push(React.createElement("g", { key: "cap" }, S(rigRingLine(v, rigAt(sl, 182), 0.6), seam, 1, "2.6 2")));
        det.push(React.createElement("g", { key: "cuff" }, S(rigRingLine(v, rigAt(sl, geo.CY - 10), 0.5), "rgba(0,0,0,.5)", 1.5)));
        for (let k = 0; k < 14; k++) {
            const ph = (k / 14) * 360;
            det.push(React.createElement("g", { key: `rb${k}` }, S(rigCurve(v, sl, [[geo.CY - 9, ph, 0.4], [geo.CY - 1, ph, 0.4]]), "rgba(0,0,0,.3)", 0.6)));
        }
        det.push(React.createElement("g", { key: "elb" },
            S(rigCurve(v, sl, rigLine(262, 300, t => 80 + t * 30, 0.6)), "rgba(0,0,0,.34)", 1.8),
            S(rigCurve(v, sl, rigLine(250, 290, t => 70 + t * 24, 0.8)), "rgba(255,255,255,.09)", 1.6)));
        det.push(React.createElement("g", { key: "sleeveSeam" }, S(rigCurve(v, sl, rigLine(176, geo.CY - 12, 270, 0.6)), "rgba(0,0,0,.35)", 0.8)));
        const z = zOf(m * geo.S, 0);
        parts.push({ key: `arm${i}`, z: z > 8 ? 100 + z : -100 + z, node: React.createElement("g", { key: `arm${i}` },
                surf("hand", hd, url("chrome"), undefined, false),
                surf("sleeve", sl, url("top"), det)) });
    });
    /* ---- torso ---- */
    {
        const to = geo.torso, H = geo.H;
        const det = [];
        det.push(React.createElement("g", { key: "ss" },
            S(rigCurve(v, to, rigLine(176, H - 4, 0, 0.6)), "rgba(0,0,0,.4)", 0.9),
            S(rigCurve(v, to, rigLine(176, H - 4, 180, 0.6)), "rgba(0,0,0,.4)", 0.9)));
        det.push(React.createElement("g", { key: "yokeb" }, S(rigRingLine(v, rigAt(to, 176), 0.6, RIG_PI, RIG_PI * 2, 24), seam, 0.9, "2.6 2")));
        det.push(React.createElement("g", { key: "cb" }, S(rigCurve(v, to, rigLine(150, H - 4, 270, 0.6)), "rgba(0,0,0,.28)", 0.8)));
        det.push(React.createElement("g", { key: "fold" },
            S(rigCurve(v, to, rigLine(220, H - 30, t => 58 - t * 6, 0.6)), "rgba(255,255,255,.08)", 2.4),
            S(rigCurve(v, to, rigLine(230, H - 24, t => 126 + t * 6, 0.6)), "rgba(0,0,0,.26)", 2.2)));
        if (ts.yoke)
            det.push(React.createElement("g", { key: "yk" }, S(rigRingLine(v, rigAt(to, 198), 0.8), tt.panel || tt.trim, 2.6)));
        if (ts.ribHem) {
            det.push(React.createElement("g", { key: "rh" }, S(rigRingLine(v, rigAt(to, H - 12), 0.6), "rgba(0,0,0,.5)", 1.4)));
            for (let k = 0; k < 28; k++) {
                const ph = (k / 28) * 360;
                det.push(React.createElement("g", { key: `hr${k}` }, S(rigCurve(v, to, [[H - 11, ph, 0.4], [H - 1, ph, 0.4]]), "rgba(0,0,0,.28)", 0.6)));
            }
        }
        else {
            det.push(React.createElement("g", { key: "hm" }, S(rigRingLine(v, rigAt(to, H - 8), 0.6), seam, 0.9, "2.6 2")));
        }
        if (ts.quilt) {
            for (let y = 171; y < H - 10; y += 42)
                det.push(React.createElement("g", { key: `q${y}` }, S(rigRingLine(v, rigAt(to, y), -1), "rgba(0,0,0,.5)", 1.4)));
        }
        if (ts.pocket === "kangaroo") {
            const y1 = H - 112, y2 = H - 30;
            const outline = [
                ...rigLine(y1, y1, 0, 1.6, 10).map((_, k) => [y1, 64 + (k * 52) / 10, 1.6]),
                [y1 + 40, 126, 1.8], [y2, 132, 1.6],
                ...rigLine(y2, y2, 0, 1.6, 10).map((_, k) => [y2, 132 - (k * 84) / 10, 1.6]),
                [y1 + 40, 54, 1.8]
            ];
            const p = rigPatch(v, to, outline);
            det.push(React.createElement("g", { key: "kp" },
                p.full && !xray && React.createElement("path", { d: p.d, fill: tt.shade, opacity: ".38" }),
                S(p.d, seam, 1, "2.6 2"),
                S(rigCurve(v, to, [[y1, 64, 2], [y1 + 40, 54, 2]]), "rgba(0,0,0,.6)", 2),
                S(rigCurve(v, to, [[y1, 116, 2], [y1 + 40, 126, 2]]), "rgba(0,0,0,.6)", 2)));
        }
        else {
            det.push(React.createElement("g", { key: "wp" },
                S(rigCurve(v, to, rigLine(H - 104, H - 54, t => 54 + t * 8, 1)), "rgba(0,0,0,.55)", 2.2),
                S(rigCurve(v, to, rigLine(H - 104, H - 54, t => 126 - t * 8, 1)), "rgba(0,0,0,.55)", 2.2)));
        }
        if (ts.zip !== "none") {
            const zEnd = ts.zip === "full" ? H - 2 : 214;
            const zd = rigCurve(v, to, rigLine(126, zEnd, 90, 1.4, 24));
            det.push(React.createElement("g", { key: "zip" },
                !xray && React.createElement("path", { d: zd, stroke: "rgba(0,0,0,.65)", strokeWidth: "4.4", fill: "none" }),
                !xray && React.createElement("path", { d: zd, stroke: url("chromeV"), strokeWidth: "2.6", strokeDasharray: "1.3 1.1", fill: "none" }),
                xray && S(zd, "#fff", 1.6)));
            const pull = rigSurfPt(v, to, ts.zip === "full" ? 150 : 140, 90, 2.4);
            if (pull.f > 0.12)
                det.push(React.createElement("g", { key: "pull" },
                    React.createElement("rect", { x: pull.x - 3.2 * pull.f, y: pull.y - 2, width: 6.4 * pull.f, height: "13", rx: "1.6", fill: xray ? "#dffaff" : url("chromeV"), stroke: "rgba(0,0,0,.6)", strokeWidth: ".6" })));
        }
        if (ts.snaps) {
            for (let y = 162; y < H - 20; y += 44) {
                const sp = rigSurfPt(v, to, y, 90, 1.6);
                if (sp.f > 0.1)
                    det.push(React.createElement("ellipse", { key: `sn${y}`, cx: sp.x, cy: sp.y, rx: 3 * sp.f + 0.4, ry: "3", fill: xray ? "#dffaff" : url("chrome") }));
            }
            det.push(React.createElement("g", { key: "placket" }, S(rigCurve(v, to, rigLine(134, H - 4, 96, 1)), seam, 0.9, "2.6 2")));
        }
        const em = rigSurfPt(v, to, 196, 60, 1.4);
        if (em.f > 0.15) {
            const k = em.f;
            det.push(React.createElement("path", { key: "emb", d: `M${rigF(em.x)} ${rigF(em.y - 9)}L${rigF(em.x + 2 * k)} ${rigF(em.y - 2)}L${rigF(em.x + 6 * k)} ${rigF(em.y)}L${rigF(em.x + 2 * k)} ${rigF(em.y + 2)}L${rigF(em.x)} ${rigF(em.y + 13)}L${rigF(em.x - 2 * k)} ${rigF(em.y + 2)}L${rigF(em.x - 6 * k)} ${rigF(em.y)}L${rigF(em.x - 2 * k)} ${rigF(em.y - 2)}Z`, fill: xray ? "none" : tt.trim, stroke: xray ? "#dffaff" : "none", strokeWidth: ".7", opacity: ".9" }));
        }
        det.push(React.createElement("g", { key: "neckline" }, S(rigRingLine(v, to[0], 0.2), "rgba(0,0,0,.55)", 1.6)));
        parts.push({ key: "torso", z: 0, node: surf("torso", to, url("top"), det) });
    }
    /* ---- collar ---- */
    if (geo.collar) {
        const co = geo.collar;
        const det = [];
        if (ts.collar === "rib" || ts.collar === "stand") {
            for (let k = 0; k < 24; k++) {
                const ph = (k / 24) * 360;
                det.push(React.createElement("g", { key: `cr${k}` }, S(rigCurve(v, co, [[co[0].y + 2, ph, 0.3], [co[co.length - 1].y - 2, ph, 0.3]]), "rgba(0,0,0,.3)", 0.6)));
            }
        }
        if (ts.collar === "shirt") {
            [1, -1].forEach(sg => {
                const p = rigPatch(v, geo.torso, [[126, 90 - sg * 6, 3], [128, 90 - sg * 44, 3], [150, 90 - sg * 30, 3.5], [164, 90 - sg * 4, 3.5]]);
                det.push(React.createElement("g", { key: `fl${sg}` },
                    p.full && !xray && React.createElement("path", { d: p.d, fill: tt.hi, opacity: ".85" }),
                    S(p.d, tt.shade, 1)));
            });
        }
        det.push(React.createElement("g", { key: "ce" }, S(rigRingLine(v, co[0], 0.2), "rgba(0,0,0,.6)", 1.4)));
        parts.push({ key: "collar", z: 12, node: surf("collar", co, url("top"), det) });
    }
    /* ---- hood ---- */
    if (geo.hood) {
        const hz = zOf(0, -24);
        const lin = geo.lining;
        const node = (React.createElement("g", { key: "hood" },
            surf("hood", geo.hood, url("top"), React.createElement("g", null, S(rigCurve(v, geo.hood, geo.hood.map(r => [r.y, 270, 0.6])), seam, 1, "2.6 2"))),
            lin && v.c > 0.15 && !xray && React.createElement("path", { d: rigLoft(v, lin), fill: url("lining"), opacity: Math.min(1, v.c * 1.4) })));
        parts.push({ key: "hood", z: hz > 0 ? 60 : -50, node });
    }
    /* ---- drawstrings ---- */
    if (ts.cords) {
        const nodes = [];
        [80, 100].forEach((ph, k) => {
            const a = rigSurfPt(v, geo.torso, 132, ph, 3);
            if (a.f < 0.12)
                return;
            const len = 74;
            const sx = Math.max(-12, Math.min(12, -sway * 1.6));
            const ex = a.x + sx + (k ? 1.5 : -1.5), ey = a.y + len;
            const d = `M${rigF(a.x)} ${rigF(a.y)}Q${rigF(a.x + sx * 0.3)} ${rigF(a.y + len * 0.55)} ${rigF(ex)} ${rigF(ey)}`;
            nodes.push(React.createElement("g", { key: `cd${k}` },
                React.createElement("circle", { cx: a.x, cy: a.y, r: "2.6", fill: xray ? "#dffaff" : url("chrome"), stroke: "rgba(0,0,0,.6)", strokeWidth: ".5" }),
                xray ? S(d, "#fff", 1.4) : React.createElement("path", { d: d, stroke: tt.trim, strokeWidth: "2.6", fill: "none", strokeLinecap: "round" }),
                React.createElement("rect", { x: ex - 2.3, y: ey - 1, width: "4.6", height: "12", rx: "1.4", fill: xray ? "#dffaff" : url("chromeV"), stroke: "rgba(0,0,0,.6)", strokeWidth: ".5" })));
        });
        parts.push({ key: "cords", z: 20, node: React.createElement("g", { key: "cords" }, nodes) });
    }
    /* ---- neck + head (sculpted chrome bust) ---- */
    parts.push({ key: "neck", z: -40, node: surf("neck", geo.neck, url("chrome"), undefined, false) });
    {
        const hd = geo.head;
        const det = [];
        const nose = [];
        for (let k = 0; k <= 10; k++) {
            const y = 40 + k * 3;
            nose.push([y, 90, Math.sin((k / 10) * RIG_PI) * 7]);
        }
        det.push(React.createElement("g", { key: "nose" },
            S(rigCurve(v, hd, nose), "rgba(255,255,255,.55)", 1.2),
            S(rigCurve(v, hd, nose.map(([y, , l]) => [y, 98, (l || 0) * 0.8])), "rgba(0,0,0,.45)", 1.4)));
        det.push(React.createElement("g", { key: "brow" }, S(rigCurve(v, hd, rigLine(42, 42, 0, 1, 12).map((_, k) => [42 - Math.sin((k / 12) * RIG_PI) * 2, 58 + k * 64 / 12, 1.5])), "rgba(0,0,0,.35)", 1.6)));
        det.push(React.createElement("g", { key: "jaw" }, S(rigCurve(v, hd, rigLine(66, 66, 0, 1, 16).map((_, k) => [66 + Math.sin((k / 16) * RIG_PI) * 14, 30 + k * 120 / 16, 0.6])), "rgba(0,0,0,.3)", 1.4)));
        [0, 180].forEach(ph => det.push(React.createElement("g", { key: `ear${ph}` },
            S(rigCurve(v, hd, rigLine(40, 62, ph + (ph ? -6 : 6), 3, 8)), "rgba(0,0,0,.45)", 3),
            S(rigCurve(v, hd, rigLine(42, 60, ph + (ph ? -3 : 3), 4, 8)), "rgba(255,255,255,.4)", 1))));
        parts.push({ key: "head", z: 50, node: surf("head", hd, url("chrome"), det, false) });
    }
    parts.sort((a, b) => a.z - b.z);
    /* ---- measurement callouts (x-ray) ---- */
    const pins = [];
    const labels = [];
    if (callouts && xray) {
        const faceDeg = (yaw + 90 + 3600) % 360;
        const chestA = rigSurfPt(v, geo.torso, 214, faceDeg + 0, 2);
        const nearArm = zOf(geo.S, 0) >= zOf(-geo.S, 0) ? 0 : 1;
        const sh = rigSurfPt(v, geo.sleeves[nearArm], 182, faceDeg - 10, 2);
        const hem = rigSurfPt(v, geo.torso, geo.H - 6, faceDeg + 24, 2);
        const nearLeg = zOf(42, 0) >= zOf(-42, 0) ? 0 : 1;
        const stk = rigSurfPt(v, geo.legs[nearLeg], geo.legs[nearLeg][geo.legs[nearLeg].length - 1].y - 26, faceDeg - 18, 2);
        const knee = rigSurfPt(v, geo.legs[1 - nearLeg], 530, faceDeg + 10, 2);
        const silName = sil < 0.5 ? "CROPPED" : sil < 1.5 ? "BOXY" : "OVERSIZED";
        const chestCm = Math.round(rigTri(sil, [58, 64, 71]));
        const lenCm = Math.round(rigTri(sil, [57, 68, 76]));
        const drop = Math.round(rigTri(sil, [5, 8, 12]));
        const pts = [
            [chestA, 176, 150, "r", `CHEST // ${chestCm}CM`, `${RIG_GSM(top.spec)} DENSITY // ${silName}`],
            [sh, -176, 120, "l", `SHOULDER // +${drop}CM DROP`, "DROPPED SEAM // FLAT-LOCK"],
            [hem, 176, geo.H + 18, "r", `BODY LENGTH // ${lenCm}CM`, ts.ribHem ? "2×2 RIB HEM // 7CM" : "CLEAN HEM // DRAWCORD"],
            [knee, -176, 520, "l", `${RIG_GSM(bottom.spec)} // ${bottom.colorway}`, bottom.spec],
            [stk, 176, 640, "r", `STACK // ${Math.max(1, Math.round(geo.stack))}× BREAK`, `LEG OPENING // ${Math.round(geo.W * 0.62)}CM`]
        ];
        pts.forEach(([p, lx, ly, side, t, s], k) => {
            const ex = lx, elbowX = side === "r" ? Math.max(p.x + 14, lx - 26) : Math.min(p.x - 14, lx + 26);
            pins.push(React.createElement("g", { key: `pin${k}` },
                React.createElement("path", { d: `M${rigF(p.x)} ${rigF(p.y)}L${rigF(elbowX)} ${rigF(ly)}L${rigF(ex)} ${rigF(ly)}`, stroke: "#7fe9ff", strokeOpacity: ".8", strokeWidth: ".8", fill: "none" }),
                React.createElement("circle", { cx: p.x, cy: p.y, r: "7", fill: "none", stroke: "#7fe9ff", strokeOpacity: ".35", strokeWidth: "1" }),
                React.createElement("circle", { cx: p.x, cy: p.y, r: "2.8", fill: "#dffaff" })));
            labels.push({ x: ex, y: ly, side, t, s });
        });
        const cl = rigExtremes(v, rigAt(geo.torso, 214));
        pins.push(React.createElement("g", { key: "chestdim", stroke: "#dffaff", strokeWidth: ".8", opacity: ".85" },
            React.createElement("path", { d: `M${rigF(cl.L.x)} ${rigF(cl.L.y - 30)}L${rigF(cl.R.x)} ${rigF(cl.R.y - 30)}`, strokeDasharray: "3 2" }),
            React.createElement("path", { d: `M${rigF(cl.L.x)} ${rigF(cl.L.y - 36)}v12M${rigF(cl.R.x)} ${rigF(cl.R.y - 36)}v12` })));
    }
    const stops = (k, s) => (React.createElement("linearGradient", { id: id(k), x1: "0", y1: "0", x2: "1", y2: "0" }, s.map((st, i) => React.createElement("stop", { key: i, offset: st.o, stopColor: st.c }))));
    return (React.createElement("div", { className: `rig-fig${className ? ` ${className}` : ""}` },
        React.createElement("svg", { viewBox: `${RIG_VB.x} ${RIG_VB.y} ${RIG_VB.w} ${RIG_VB.h}`, className: "rig-svg", "aria-hidden": "true" },
            React.createElement("defs", null,
                stops("chrome", grads.chrome),
                stops("top", grads.top),
                stops("bottom", grads.bottom),
                stops("shoe", grads.shoe),
                stops("lining", grads.lining),
                React.createElement("linearGradient", { id: id("chromeV"), x1: "0", y1: "0", x2: "0", y2: "1" },
                    React.createElement("stop", { offset: "0", stopColor: "#ffffff" }),
                    React.createElement("stop", { offset: ".35", stopColor: "#c9ced8" }),
                    React.createElement("stop", { offset: ".55", stopColor: "#5d626c" }),
                    React.createElement("stop", { offset: ".8", stopColor: "#e9edf3" }),
                    React.createElement("stop", { offset: "1", stopColor: "#8b909a" })),
                React.createElement("linearGradient", { id: id("vert"), x1: "0", y1: "0", x2: "0", y2: "1" },
                    React.createElement("stop", { offset: "0", stopColor: "#ffffff", stopOpacity: L.top }),
                    React.createElement("stop", { offset: ".3", stopColor: "#ffffff", stopOpacity: "0" }),
                    React.createElement("stop", { offset: ".62", stopColor: "#000000", stopOpacity: "0" }),
                    React.createElement("stop", { offset: "1", stopColor: "#000000", stopOpacity: L.bottom })),
                React.createElement("radialGradient", { id: id("contact") },
                    React.createElement("stop", { offset: "0", stopColor: "#000", stopOpacity: xray ? 0 : 0.75 }),
                    React.createElement("stop", { offset: ".6", stopColor: "#000", stopOpacity: xray ? 0 : 0.28 }),
                    React.createElement("stop", { offset: "1", stopColor: "#000", stopOpacity: "0" }))),
            React.createElement("ellipse", { cx: light === "SHADOW" ? 34 : light === "RIM" ? 0 : 14, cy: "722", rx: light === "SHADOW" ? 150 : 112, ry: "22", fill: url("contact") }),
            parts.map(p => React.createElement(React.Fragment, { key: p.key }, p.node)),
            pins),
        labels.map((l, k) => (React.createElement("div", { key: k, className: `rig-callout ${l.side}`, style: { left: `${((l.x - RIG_VB.x) / RIG_VB.w) * 100}%`, top: `${((l.y - RIG_VB.y) / RIG_VB.h) * 100}%` } },
            React.createElement("b", null, l.t),
            React.createElement("span", null, l.s))))));
}
function useRigTurntable(initialYaw, autoSpin, reduced, initialSil = 1) {
    const st = React.useRef({ yaw: initialYaw, vel: 0, target: null, dragging: false, lastX: 0, lastT: 0, sil: initialSil, silTarget: initialSil });
    const [, force] = React.useReducer((n) => (n + 1) % 1e9, 0);
    const auto = React.useRef(autoSpin);
    auto.current = autoSpin;
    React.useEffect(() => {
        let raf = 0, last = performance.now();
        const tick = (now) => {
            const dt = Math.min(48, now - last) / 16.667;
            last = now;
            const s = st.current;
            let moved = false;
            if (!s.dragging) {
                if (s.target !== null) {
                    const diff = s.target - s.yaw;
                    if (Math.abs(diff) < 0.06 || reduced) {
                        s.yaw = s.target;
                        s.target = null;
                    }
                    else
                        s.yaw += diff * (1 - Math.pow(0.8, dt));
                    s.vel = 0;
                    moved = true;
                }
                else if (auto.current && !reduced) {
                    s.vel += (0.45 - s.vel) * 0.08 * dt;
                    s.yaw += s.vel * dt;
                    moved = true;
                }
                else if (Math.abs(s.vel) > 0.01 && !reduced) {
                    s.yaw += s.vel * dt;
                    s.vel *= Math.pow(0.945, dt);
                    moved = true;
                }
                else if (s.vel !== 0) {
                    s.vel = 0;
                    moved = true;
                }
            }
            if (Math.abs(s.silTarget - s.sil) > 0.002) {
                s.sil = reduced ? s.silTarget : s.sil + (s.silTarget - s.sil) * (1 - Math.pow(0.84, dt));
                moved = true;
            }
            else if (s.sil !== s.silTarget) {
                s.sil = s.silTarget;
                moved = true;
            }
            if (moved)
                force();
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [reduced]);
    const goTo = (deg) => {
        const s = st.current;
        const k = Math.round((s.yaw - deg) / 360);
        s.target = deg + 360 * k;
        s.vel = 0;
        force();
    };
    const setSil = (v, immediate = false) => {
        st.current.silTarget = v;
        if (immediate)
            st.current.sil = v;
        force();
    };
    const handlers = (onGrab) => ({
        onPointerDown: (e) => {
            const s = st.current;
            s.dragging = true;
            s.target = null;
            s.lastX = e.clientX;
            s.lastT = performance.now();
            s.vel = 0;
            try {
                e.currentTarget.setPointerCapture(e.pointerId);
            }
            catch (err) { /* ignore */ }
            onGrab && onGrab();
        },
        onPointerMove: (e) => {
            const s = st.current;
            if (!s.dragging)
                return;
            const now = performance.now();
            const dx = (e.clientX - s.lastX) * 0.55;
            const frames = Math.max(0.5, (now - s.lastT) / 16.667);
            s.yaw += dx;
            s.vel = s.vel * 0.4 + (dx / frames) * 0.6;
            s.lastX = e.clientX;
            s.lastT = now;
            force();
        },
        onPointerUp: (e) => {
            const s = st.current;
            if (!s.dragging)
                return;
            s.dragging = false;
            if (performance.now() - s.lastT > 90)
                s.vel = 0;
            s.vel = Math.max(-14, Math.min(14, s.vel));
            try {
                e.currentTarget.releasePointerCapture(e.pointerId);
            }
            catch (err) { /* ignore */ }
        }
    });
    return { st: st.current, goTo, setSil, handlers };
}
/* ----------------------------------------------------------- floor + dial */
function RigFloor({ yaw }) {
    const ticks = [];
    for (let d = 0; d < 360; d += 5) {
        const r1 = d % 45 === 0 ? 70 : d % 15 === 0 ? 76 : 79;
        const a = (d * RIG_PI) / 180;
        ticks.push(React.createElement("line", { key: d, x1: Math.sin(a) * r1, y1: Math.cos(a) * r1, x2: Math.sin(a) * 82, y2: Math.cos(a) * 82, stroke: "#d9dce3", strokeOpacity: d % 45 === 0 ? 0.9 : 0.4, strokeWidth: d % 45 === 0 ? 0.9 : 0.45 }));
    }
    const labels = [0, 45, 90, 135, 180, 225, 270, 315].map(d => {
        const a = (d * RIG_PI) / 180;
        return React.createElement("text", { key: d, x: Math.sin(a) * 90, y: Math.cos(a) * 90 + 2, textAnchor: "middle", className: "rig-floor-txt" },
            d,
            "\u00B0");
    });
    return (React.createElement("div", { className: "rig-floor", style: { transform: `translate(-50%, -50%) rotateX(72deg) rotateZ(${-yaw}deg)` }, "aria-hidden": "true" },
        React.createElement("div", { className: "rig-floor-grid" }),
        React.createElement("svg", { viewBox: "-100 -100 200 200", className: "rig-floor-svg" },
            React.createElement("circle", { r: "96", fill: "none", stroke: "#d9dce3", strokeOpacity: ".16", strokeWidth: ".4" }),
            React.createElement("circle", { r: "82", fill: "none", stroke: "#d9dce3", strokeOpacity: ".6", strokeWidth: ".6" }),
            React.createElement("circle", { r: "62", fill: "none", stroke: "#d9dce3", strokeOpacity: ".35", strokeWidth: ".5", strokeDasharray: "1.5 2.5" }),
            React.createElement("circle", { r: "44", fill: "none", stroke: "#e9eef8", strokeOpacity: ".24", strokeWidth: "5" }),
            React.createElement("circle", { r: "44", fill: "none", stroke: "#ffffff", strokeOpacity: ".85", strokeWidth: ".9" }),
            React.createElement("circle", { r: "30", fill: "none", stroke: "#d9dce3", strokeOpacity: ".4", strokeWidth: ".5" }),
            ticks,
            labels,
            React.createElement("path", { d: "M0 44L-3.5 51H3.5Z", fill: "#ffffff" }))));
}
function RigDial({ yaw }) {
    return (React.createElement("svg", { viewBox: "-20 -20 40 40", className: "rig-dial", "aria-hidden": "true" },
        React.createElement("circle", { r: "17", fill: "rgba(5,5,7,.6)", stroke: "#d9dce3", strokeOpacity: ".5", strokeWidth: ".8" }),
        [0, 90, 180, 270].map(d => React.createElement("line", { key: d, x1: "0", y1: "-17", x2: "0", y2: "-13", stroke: "#d9dce3", strokeWidth: ".8", transform: `rotate(${d})` })),
        React.createElement("g", { transform: `rotate(${yaw})` },
            React.createElement("path", { d: "M0 -12L3 2H-3Z", fill: "#ffffff" }),
            React.createElement("path", { d: "M0 12L2 2H-2Z", fill: "#5d626c" })),
        React.createElement("circle", { r: "1.6", fill: "#d9dce3" })));
}
/** Drag-to-orbit WebGL mannequin without the lab HUD; used inside the try-on modal. */
export function RigTurntable({ top, bottom, initialYaw = 0, light = "RIM", pose = "RELAXED", className }) {
    const reduced = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = useRigTurntable(initialYaw, false, reduced);
    React.useEffect(() => { t.goTo(initialYaw); }, [initialYaw]);
    return (React.createElement("div", { className: `rig-turntable l-${light}${className ? ` ${className}` : ""}`, ...t.handlers(), role: "img", "aria-label": `Rotatable 3D mannequin wearing ${top.name} with ${bottom.name}, azimuth ${rigNorm(t.st.yaw)} degrees` },
        React.createElement(MannequinStage, { top: top, bottom: bottom, yaw: t.st.yaw, sway: t.st.vel, light: light, pose: pose, quality: "low", fallback: React.createElement(React.Fragment, null,
                React.createElement(RigFloor, { yaw: t.st.yaw }),
                React.createElement(RigFigure, { top: top, bottom: bottom, yaw: t.st.yaw, light: light, sway: t.st.vel, className: "rig-fig-compact" })) }),
        React.createElement("div", { className: "rig-az mono" },
            "AZ // ",
            String(rigNorm(t.st.yaw)).padStart(3, "0"),
            "\u00B0")));
}
const RIG_PRESETS = [
    { label: "FRONT 0°", deg: 0 },
    { label: "3/4 ANGLE 45°", deg: 45 },
    { label: "SIDE PROFILE 90°", deg: 90 },
    { label: "BACK 180°", deg: 180 }
];
const RIG_SILS = ["CROPPED", "BOXY", "OVERSIZED"];
const RIG_POSES = ["RELAXED", "CONTRAPPOSTO", "STRIDE"];
const RIG_BUILDS = ["SLIM", "REGULAR", "ATHLETIC"];
const RIG_FRAMES = ["FULL", "UPPER", "LOWER"];
const RIG_SIZES = ["S", "M", "L"];
const rigFeet = (cm) => { const inch = Math.round(cm / 2.54); return `${Math.floor(inch / 12)}FT ${inch % 12}IN`; };
export function OrbitalFitLab({ tops, bottoms, topIndex, bottomIndex, onTopIndex, onBottomIndex, locked, onLock, sizes = { top: "M", bottom: "M" }, onSize, onSfx, reducedMotion = false }) {
    const [light, setLight] = React.useState("STUDIO");
    const [render, setRender] = React.useState("TEXTURED");
    const [auto, setAuto] = React.useState(!reducedMotion);
    const [silPick, setSilPick] = React.useState(1);
    const [latch, setLatch] = React.useState(0);
    const [pose, setPose] = React.useState("CONTRAPPOSTO");
    const [heightCm, setHeightCm] = React.useState(182);
    const [build, setBuild] = React.useState("ATHLETIC");
    const [framing, setFraming] = React.useState("FULL");
    const [tab, setTab] = React.useState("CAMERA");
    const [fit, setFit] = React.useState(null);
    const t = useRigTurntable(-28, auto, reducedMotion, 1);
    const top = tops[topIndex], bottom = bottoms[bottomIndex];
    const yaw = t.st.yaw, az = rigNorm(yaw);
    const sfx = (k) => onSfx && onSfx(k);
    const silName = RIG_SILS[Math.round(t.st.sil)] || "BOXY";
    const body = React.useMemo(() => ({ heightCm, build }), [heightCm, build]);
    const nearPreset = RIG_PRESETS.find(p => Math.abs(((az - p.deg + 540) % 360) - 180) < 4);
    const cycle = (kind, d) => {
        sfx("swipe");
        if (kind === "top")
            onTopIndex((topIndex + d + tops.length) % tops.length);
        else
            onBottomIndex((bottomIndex + d + bottoms.length) % bottoms.length);
    };
    const pickSil = (v, snap) => {
        const target = snap ? Math.round(v) : v;
        if (snap && target !== silPick)
            sfx("click");
        if (snap)
            setSilPick(target);
        t.setSil(target, !snap);
    };
    const lock = () => {
        if (!locked) {
            sfx("latch");
            setLatch(n => n + 1);
        }
        else
            sfx("click");
        onLock();
    };
    const onKey = (e) => {
        if (e.key === "ArrowLeft") {
            e.preventDefault();
            setAuto(false);
            t.goTo(yaw - 15);
        }
        if (e.key === "ArrowRight") {
            e.preventDefault();
            setAuto(false);
            t.goTo(yaw + 15);
        }
    };
    function seg(label, opts, value, set) {
        return (React.createElement("div", { className: "flab-field" },
            React.createElement("span", { className: "flab-field-k mono" }, label),
            React.createElement("div", { className: "flab-seg", role: "radiogroup", "aria-label": label }, opts.map(o => React.createElement("button", { key: o, role: "radio", "aria-checked": value === o, className: value === o ? "on" : "", onClick: () => { sfx("click"); set(o); } }, o)))));
    }
    return (React.createElement("div", { className: "flab" },
        React.createElement("div", { className: "flab-hud", role: "toolbar", "aria-label": "Studio lighting and render mode" },
            React.createElement("div", { className: "flab-seg", role: "radiogroup", "aria-label": "Lighting rig" }, Object.keys(RIG_LIGHTS).map(k => (React.createElement("button", { key: k, role: "radio", "aria-checked": light === k, className: light === k ? "on" : "", onClick: () => { sfx("click"); setLight(k); } },
                "[ ",
                RIG_LIGHTS[k].label,
                " ]")))),
            React.createElement("div", { className: "flab-seg", role: "radiogroup", "aria-label": "Render mode" },
                React.createElement("button", { role: "radio", "aria-checked": render === "TEXTURED", className: render === "TEXTURED" ? "on" : "", onClick: () => { sfx("click"); setRender("TEXTURED"); } }, "[ TEXTURED ]"),
                React.createElement("button", { role: "radio", "aria-checked": render === "XRAY", className: render === "XRAY" ? "on xr" : "", onClick: () => { sfx("click"); setRender("XRAY"); } }, "[ WIREFRAME / X-RAY ]"))),
        React.createElement("div", { className: `flab-stage l-${light}${render === "XRAY" ? " xray" : ""}`, tabIndex: 0, onKeyDown: onKey, role: "img", "aria-label": `3D try-on mannequin wearing ${top.name} with ${bottom.name}. Azimuth ${az} degrees. Drag or use arrow keys to orbit.`, ...t.handlers(() => setAuto(false)) },
            React.createElement("div", { className: "flab-cone", "aria-hidden": "true" }),
            React.createElement(MannequinStage, { top: top, bottom: bottom, yaw: yaw, sway: t.st.vel, light: light, render: render, sil: t.st.sil, pose: pose, body: body, sizes: sizes, framing: framing, callouts: true, onFit: setFit, fallback: React.createElement(React.Fragment, null,
                    React.createElement(RigFloor, { yaw: yaw }),
                    React.createElement(RigFigure, { top: top, bottom: bottom, yaw: yaw, sil: t.st.sil, light: light, render: render, sway: t.st.vel, callouts: true, className: "flab-fig" })) }),
            render === "XRAY" && React.createElement("div", { className: "flab-scan", "aria-hidden": "true" }),
            React.createElement(GothicChromeAccent, { corners: ["tl", "tr", "bl", "br"] }),
            React.createElement("div", { className: "flab-tl mono" },
                React.createElement("b", null, "SPATIAL GARMENT LAB"),
                React.createElement("span", null,
                    "OBSIDIAN MANNEQUIN // ",
                    heightCm,
                    "CM ",
                    build)),
            React.createElement("div", { className: "flab-tr mono" },
                React.createElement(RigDial, { yaw: yaw }),
                React.createElement("div", null,
                    React.createElement("span", null, "AZIMUTH //"),
                    React.createElement("b", null,
                        String(az).padStart(3, "0"),
                        "\u00B0"),
                    React.createElement("span", null,
                        pose,
                        " \u00B7 ",
                        nearPreset ? nearPreset.label.replace(/ \d+°$/, "") : "FREE ORBIT"))),
            fit && render !== "XRAY" && (React.createElement("div", { className: "flab-bl mono flab-fit" },
                React.createElement("span", null,
                    React.createElement("i", null,
                        "TOP ",
                        sizes.top),
                    fit.chest),
                React.createElement("span", null,
                    React.createElement("i", null, "LEN"),
                    fit.length),
                React.createElement("span", null,
                    React.createElement("i", null,
                        "PANT ",
                        sizes.bottom),
                    fit.pants))),
            React.createElement("div", { className: "flab-br mono" }, auto ? "AUTO-SPIN // 360°" : "DRAG TO ORBIT")),
        React.createElement("div", { className: "flab-tabbar" },
            React.createElement("div", { className: "flab-tabs", role: "tablist", "aria-label": "Lab controls" }, ["CAMERA", "FIT", "PIECES"].map(k => (React.createElement("button", { key: k, role: "tab", "aria-selected": tab === k, className: tab === k ? "on" : "", onClick: () => { sfx("click"); setTab(k); } }, k === "FIT" ? "FIT & BODY" : k)))),
            React.createElement("button", { key: latch, className: `flab-lock${locked ? " locked" : ""}${latch ? " flash" : ""}`, "aria-pressed": locked, onClick: lock },
                React.createElement("span", null, locked ? "✓ COMBO LOCKED" : "LOCK COMBO TO CAPSULE"),
                React.createElement("small", null,
                    "LOT ",
                    top.lot,
                    " \u00D7 LOT ",
                    bottom.lot,
                    " // ",
                    sizes.top,
                    " \u00D7 ",
                    sizes.bottom))),
        React.createElement("div", { className: "flab-panel", role: "tabpanel" },
            tab === "CAMERA" && React.createElement(React.Fragment, null,
                React.createElement("div", { className: "flab-row" },
                    React.createElement("div", { className: "flab-seg flab-presets", role: "group", "aria-label": "Camera angle presets" }, RIG_PRESETS.map(p => (React.createElement("button", { key: p.deg, className: nearPreset === p && !auto ? "on" : "", onClick: () => { sfx("click"); setAuto(false); t.goTo(p.deg); } }, p.label)))),
                    React.createElement("button", { className: `flab-spin${auto ? " on" : ""}`, "aria-pressed": auto, onClick: () => { sfx("click"); setAuto(a => !a); } },
                        React.createElement("i", null),
                        "[ AUTO-SPIN // 360\u00B0 ]")),
                React.createElement("div", { className: "flab-grid2" },
                    seg("POSE", RIG_POSES, pose, setPose),
                    seg("FRAMING", RIG_FRAMES, framing, setFraming))),
            tab === "FIT" && React.createElement(React.Fragment, null,
                React.createElement("div", { className: "flab-sil" },
                    React.createElement("span", { className: "flab-sil-k mono" }, "SILHOUETTE"),
                    React.createElement("div", { className: "flab-sil-track" },
                        React.createElement("input", { type: "range", min: 0, max: 2, step: 0.01, value: t.st.silTarget, "aria-label": "Silhouette: cropped, boxy, oversized", "aria-valuetext": silName, onChange: e => pickSil(Number(e.target.value), false), onPointerUp: e => pickSil(Number(e.target.value), true), onKeyUp: e => pickSil(Number(e.target.value), true) }),
                        React.createElement("div", { className: "flab-sil-labels" }, RIG_SILS.map((s, i) => React.createElement("button", { key: s, className: silPick === i ? "on" : "", onClick: () => pickSil(i, true) }, s))))),
                React.createElement("div", { className: "flab-sil" },
                    React.createElement("span", { className: "flab-sil-k mono" }, "YOUR HEIGHT"),
                    React.createElement("div", { className: "flab-sil-track" },
                        React.createElement("input", { type: "range", min: 160, max: 198, step: 1, value: heightCm, "aria-label": "Your height in centimetres", "aria-valuetext": `${heightCm} centimetres`, onChange: e => setHeightCm(Number(e.target.value)) }),
                        React.createElement("div", { className: "flab-sil-labels" },
                            React.createElement("button", { className: "on" },
                                heightCm,
                                "CM // ",
                                rigFeet(heightCm))))),
                React.createElement("div", { className: "flab-grid3" },
                    seg("YOUR BUILD", RIG_BUILDS, build, setBuild),
                    seg("TOP SIZE", RIG_SIZES, sizes.top, v => onSize && onSize("top", v)),
                    seg("PANT SIZE", RIG_SIZES, sizes.bottom, v => onSize && onSize("bottom", v)))),
            tab === "PIECES" && (React.createElement("div", { className: "flab-swap-rows" }, ["top", "bottom"].map(kind => {
                const g = kind === "top" ? top : bottom;
                const n = kind === "top" ? tops.length : bottoms.length;
                const i = kind === "top" ? topIndex : bottomIndex;
                return (React.createElement("div", { className: "flab-swap-row", key: kind },
                    React.createElement("button", { className: "flab-arrow", "aria-label": `Previous ${kind}`, onClick: () => cycle(kind, -1) }, "\u2039"),
                    React.createElement("div", { className: "flab-swap-meta", "aria-live": "polite" },
                        React.createElement("span", null,
                            kind === "top" ? "TOP" : "BOTTOM",
                            " // LOT ",
                            g.lot,
                            " \u00B7 ",
                            String(i + 1).padStart(2, "0"),
                            "/",
                            String(n).padStart(2, "0"),
                            " \u00B7 ",
                            g.colorway),
                        React.createElement("b", null, g.name)),
                    React.createElement("button", { className: "flab-arrow", "aria-label": `Next ${kind}`, onClick: () => cycle(kind, 1) }, "\u203A")));
            }))))));
}
