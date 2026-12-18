import React from "react";
import * as THREE from "three";
import { rigTopStyle, rigBottomStyle } from "./OrbitalFitLab.js";
import type { RigGarment, RigLight, RigRender, TopStyle, BottomStyle } from "./OrbitalFitLab.js";

/**
 * MANNEQUIN GL — procedural WebGL try-on figure.
 *
 * A jointed matte-obsidian mannequin (athletic, anatomically sculpted, faceless)
 * is built entirely from code: every limb is a lofted ring surface hung on a
 * bone hierarchy, so poses blend smoothly. Garments are lofted around the same
 * bones from real size dimensions, which means the fit genuinely changes with
 * the shopper's height, build and chosen size. Lit by a three-mode showroom rig.
 */

export type MannequinPose = "RELAXED" | "CONTRAPPOSTO" | "STRIDE";
export type MannequinBuild = "SLIM" | "REGULAR" | "ATHLETIC";
export type MannequinFraming = "FULL" | "UPPER" | "LOWER";
export type GarmentSize = "S" | "M" | "L";

export interface MannequinBody { heightCm: number; build: MannequinBuild }

export interface FitReport {
  chest: string;
  chestEaseCm: number;
  length: string;
  pants: string;
  stack: number;
}

export interface MannequinStageProps {
  top: RigGarment;
  bottom: RigGarment;
  yaw: number;
  sway?: number;
  light?: RigLight;
  render?: RigRender;
  sil?: number;
  pose?: MannequinPose;
  body?: MannequinBody;
  sizes?: { top: GarmentSize; bottom: GarmentSize };
  framing?: MannequinFraming;
  callouts?: boolean;
  quality?: "high" | "low";
  className?: string;
  onFit?: (fit: FitReport) => void;
  /** Rendered instead when WebGL is unavailable. */
  fallback?: React.ReactNode;
}

/* ------------------------------------------------------------------ utils */

const MQ_TAU = Math.PI * 2;
const mqLerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mqClamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const mqTri = (t: number, v: [number, number, number]): number => (t <= 1 ? mqLerp(v[0], v[1], Math.max(0, t)) : mqLerp(v[1], v[2], Math.min(1, t - 1)));
const mqBuildNum = (b: MannequinBuild): number => (b === "SLIM" ? 0 : b === "REGULAR" ? 0.5 : 1);

type Prof = [number, number][]; // [y, radius], any order

/** Catmull-Rom resample of a [y, r] profile, returned top → bottom. */
function mqResample(keys: Prof, step: number): Prof {
  const k = [...keys].sort((a, b) => b[0] - a[0]);
  const out: Prof = [];
  for (let i = 0; i < k.length - 1; i++) {
    const p0 = k[Math.max(0, i - 1)], p1 = k[i], p2 = k[i + 1], p3 = k[Math.min(k.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.abs(p1[0] - p2[0]) / step));
    for (let s = 0; s < n; s++) {
      const t = s / n, t2 = t * t, t3 = t2 * t;
      const cr = (a0: number, a1: number, a2: number, a3: number) => 0.5 * (2 * a1 + (-a0 + a2) * t + (2 * a0 - 5 * a1 + 4 * a2 - a3) * t2 + (-a0 + 3 * a1 - 3 * a2 + a3) * t3);
      out.push([mqLerp(p1[0], p2[0], t), Math.max(0.0005, cr(p0[1], p1[1], p2[1], p3[1]))]);
    }
  }
  out.push([k[k.length - 1][0], Math.max(0.0005, k[k.length - 1][1])]);
  return out;
}

interface LoftOpts {
  sx?: number;
  sz?: number;
  segs?: number;
  step?: number;
  ox?: number;
  oz?: number;
  wrinkle?: (y: number, th: number, r: number) => number;
  vScale?: number;
}

/** Ring loft around Y. Front of the ring (th = 0) faces +Z. Outward normals. */
function mqLoft(keys: Prof, o: LoftOpts = {}): THREE.BufferGeometry {
  const sx = o.sx ?? 1, sz = o.sz ?? 1, segs = o.segs ?? 40, ox = o.ox ?? 0, oz = o.oz ?? 0;
  const rows = mqResample(keys, o.step ?? 0.012);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let acc = 0;
  rows.forEach(([y, r], i) => {
    if (i > 0) acc += Math.hypot(rows[i - 1][0] - y, rows[i - 1][1] - r);
    for (let j = 0; j <= segs; j++) {
      const th = (j / segs) * MQ_TAU;
      const rr = r + (o.wrinkle ? o.wrinkle(y, th, r) : 0);
      pos.push(ox + Math.sin(th) * rr * sx, y, oz + Math.cos(th) * rr * sz);
      uv.push(j / segs, acc * (o.vScale ?? 6));
    }
  });
  const w = segs + 1;
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * w + j, b = (i + 1) * w + j, c = a + 1, d = b + 1;
      idx.push(a, b, c, c, b, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < rows.length; i++) {
    const a = i * w, b = i * w + segs;
    const x = (n.getX(a) + n.getX(b)) / 2, y = (n.getY(a) + n.getY(b)) / 2, z = (n.getZ(a) + n.getZ(b)) / 2;
    n.setXYZ(a, x, y, z); n.setXYZ(b, x, y, z);
  }
  n.needsUpdate = true;
  return g;
}

/** Rounded capsule-like limb hanging down from its joint (y = 0 → -len). */
function mqLimbKeys(len: number, rA: number, rB: number, bulge = 0, at = 0.4): Prof {
  return [
    [rA * 0.85, 0.001], [rA * 0.6, rA * 0.72], [rA * 0.2, rA * 0.97], [0, rA],
    [-len * at, mqLerp(rA, rB, at) + bulge], [-len * 0.82, rB * 1.04], [-len, rB],
    [-len - rB * 0.55, rB * 0.74], [-len - rB * 0.85, 0.001]
  ];
}

/** Grid patch lying on a loft surface (pockets, panels, stripes). */
function mqPatch(rAt: (y: number) => number, sx: number, sz: number, y0: number, y1: number,
  th: (t: number) => [number, number], off: number, ox = 0, oz = 0, nu = 10, nv = 8): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nv; i++) {
    const t = i / nv, y = mqLerp(y1, y0, t), [a, b] = th(t), r = rAt(y) + off;
    for (let j = 0; j <= nu; j++) {
      const a2 = mqLerp(a, b, j / nu);
      pos.push(ox + Math.sin(a2) * r * sx, y, oz + Math.cos(a2) * r * sz);
      uv.push(j / nu, t);
    }
  }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) {
    const a = i * (nu + 1) + j, b = a + nu + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Interpolated radius lookup for a profile. */
function mqRadius(keys: Prof): (y: number) => number {
  const rows = mqResample(keys, 0.01);
  return (y: number) => {
    if (y >= rows[0][0]) return rows[0][1];
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1];
      if (y <= a[0] && y >= b[0]) return mqLerp(a[1], b[1], (a[0] - y) / (a[0] - b[0] || 1));
    }
    return rows[rows.length - 1][1];
  };
}

/** Seeded pseudo-noise for fabric folds. */
const mqN = (a: number, b: number): number => Math.sin(a * 12.9898 + b * 78.233) * 0.5 + Math.sin(a * 4.1 + b * 2.7) * 0.5;

/* -------------------------------------------------------------- textures */

const MQ_TEX = new Map<string, THREE.CanvasTexture>();
function mqFabricTex(kind: string): THREE.CanvasTexture {
  const hit = MQ_TEX.get(kind);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 118 + Math.random() * 22;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const line = (x1: number, y1: number, x2: number, y2: number, a: number, w: number, col = "#fff") => {
    g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  };
  if (kind === "rib") for (let x = 0; x < 256; x += 8) { line(x + 2, 0, x + 2, 256, 0.5, 3); line(x + 6, 0, x + 6, 256, 0.45, 2, "#000"); }
  else if (kind === "ripstop") { for (let x = 0; x < 256; x += 32) { line(x, 0, x, 256, 0.45, 1.6); line(0, x, 256, x, 0.45, 1.6); } }
  else if (kind === "twill") { for (let x = -256; x < 256; x += 6) line(x, 256, x + 256, 0, 0.32, 1.6); }
  else if (kind === "nylon") { for (let k = 0; k < 140; k++) { const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * MQ_TAU, l = 6 + Math.random() * 22; line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.35, 1.2, Math.random() > 0.5 ? "#fff" : "#000"); } }
  else { for (let y = 0; y < 256; y += 6) for (let x = 0; x < 256; x += 6) { line(x, y, x + 3, y + 5, 0.22, 1.2); line(x + 6, y, x + 3, y + 5, 0.22, 1.2); } }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(kind === "rib" ? 14 : 9, kind === "rib" ? 2 : 9);
  MQ_TEX.set(kind, t);
  return t;
}
function mqFabricKind(spec: string): string {
  const s = spec.toUpperCase();
  if (/RIPSTOP/.test(s)) return "ripstop";
  if (/CANVAS|DUCK|TWILL/.test(s)) return "twill";
  if (/NYLON|TASLAN|TRICOT|CRINKLE/.test(s)) return "nylon";
  return "knit";
}

let MQ_FLOOR_ALPHA: THREE.CanvasTexture | null = null;
function mqFloorAlpha(): THREE.CanvasTexture {
  if (MQ_FLOOR_ALPHA) return MQ_FLOOR_ALPHA;
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  const rg = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  rg.addColorStop(0, "#fff"); rg.addColorStop(0.45, "#bbb"); rg.addColorStop(1, "#000");
  g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
  MQ_FLOOR_ALPHA = new THREE.CanvasTexture(c);
  return MQ_FLOOR_ALPHA;
}

/* ------------------------------------------------------------ dimensions */

interface Dims {
  H: number; b: number;
  ankleH: number; shin: number; thigh: number; legLen: number; hipW: number;
  torsoTop: number; neck: number; shoulderW: number; shoulderX: number; shoulderY: number;
  upperArm: number; forearm: number;
  chestR: number; waistR: number; hipR: number; neckR: number; bodySz: number;
  armR: number; foreR: number; thighR: number; calfR: number;
}

function mqDims(body: MannequinBody): Dims {
  const H = mqClamp(body.heightCm, 150, 205) / 100, b = mqBuildNum(body.build);
  const ankleH = 0.045 * H, shin = 0.236 * H, thigh = 0.244 * H;
  return {
    H, b, ankleH, shin, thigh, legLen: ankleH + shin + thigh, hipW: 0.05 * H,
    torsoTop: 0.25 * H, neck: 0.05 * H,
    shoulderW: (0.112 + 0.016 * b) * H, shoulderX: (0.09 + 0.014 * b) * H, shoulderY: 0.096 * H,
    upperArm: 0.17 * H, forearm: 0.148 * H,
    chestR: (0.095 + 0.016 * b) * H, waistR: (0.076 + 0.006 * b) * H, hipR: (0.088 + 0.005 * b) * H,
    neckR: (0.03 + 0.004 * b) * H, bodySz: 0.62 + 0.05 * b,
    armR: (0.027 + 0.008 * b) * H, foreR: (0.023 + 0.005 * b) * H, thighR: (0.054 + 0.008 * b) * H, calfR: (0.031 + 0.006 * b) * H
  };
}

/* -------------------------------------------------------------- skeleton */

type BoneName = "hips" | "spine" | "chest" | "neck" | "head" | "shA" | "shB" | "elA" | "elB" | "wrA" | "wrB" | "thA" | "thB" | "knA" | "knB" | "anA" | "anB";
type Bones = Record<BoneName, THREE.Group> & { root: THREE.Group };
type PoseTable = Partial<Record<BoneName, [number, number, number]>> & { drop?: number };

const MQ_POSES: Record<MannequinPose, PoseTable> = {
  RELAXED: {
    spine: [0.02, 0, 0], neck: [0.03, 0, 0], head: [-0.04, 0, 0],
    shA: [0.04, 0, 0.21], shB: [0.04, 0, -0.21], elA: [-0.16, 0, 0], elB: [-0.16, 0, 0],
    wrA: [0, 0, -0.04], wrB: [0, 0, 0.04],
    thA: [0, 0, 0.035], thB: [0, 0, -0.035], knA: [0.02, 0, 0], knB: [0.02, 0, 0], anA: [-0.02, 0, -0.035], anB: [-0.02, 0, 0.035]
  },
  CONTRAPPOSTO: {
    hips: [0, 0.1, -0.055], spine: [0.03, -0.08, 0.07], chest: [0, -0.04, 0.02], neck: [0, 0.12, -0.04], head: [-0.06, 0.14, 0.05],
    shA: [-0.16, 0, 0.18], elA: [-0.48, 0, 0], wrA: [0, 0.2, -0.05],
    shB: [0.16, 0, -0.24], elB: [-0.12, 0, 0], wrB: [0, 0, 0.04],
    thA: [-0.16, -0.12, 0.09], knA: [0.34, 0, 0], anA: [-0.14, 0, -0.05],
    thB: [0.03, 0, 0.02], knB: [0.02, 0, 0], anB: [-0.04, 0, 0.05], drop: 0.004
  },
  STRIDE: {
    hips: [0, 0.13, 0], spine: [0.06, -0.13, 0], chest: [0, -0.08, 0], neck: [0, 0.12, 0], head: [-0.05, 0.08, 0],
    shA: [0.36, 0, 0.17], elA: [-0.22, 0, 0], shB: [-0.34, 0, -0.17], elB: [-0.52, 0, 0],
    thA: [-0.36, 0, 0.03], knA: [0.12, 0, 0], anA: [-0.12, 0, 0],
    thB: [0.3, 0, -0.03], knB: [0.42, 0, 0], anB: [0.22, 0, 0], drop: 0.022
  }
};

function mqSkeleton(d: Dims): Bones {
  const G = (): THREE.Group => new THREE.Group();
  const root = G();
  const bones = { root, hips: G(), spine: G(), chest: G(), neck: G(), head: G(), shA: G(), shB: G(), elA: G(), elB: G(), wrA: G(), wrB: G(), thA: G(), thB: G(), knA: G(), knB: G(), anA: G(), anB: G() } as Bones;
  const H = d.H;
  root.add(bones.hips); bones.hips.position.y = d.legLen;
  bones.hips.add(bones.spine); bones.spine.position.y = 0.035 * H;
  bones.spine.add(bones.chest); bones.chest.position.y = 0.13 * H;
  bones.chest.add(bones.neck); bones.neck.position.y = d.torsoTop - 0.13 * H;
  bones.neck.add(bones.head); bones.head.position.y = d.neck;
  ([["shA", "elA", "wrA", 1], ["shB", "elB", "wrB", -1]] as [BoneName, BoneName, BoneName, number][]).forEach(([s, e, w, m]) => {
    bones.chest.add(bones[s]); bones[s].position.set(m * d.shoulderX, d.shoulderY, -0.004 * H);
    bones[s].add(bones[e]); bones[e].position.y = -d.upperArm;
    bones[e].add(bones[w]); bones[w].position.y = -d.forearm;
  });
  ([["thA", "knA", "anA", 1], ["thB", "knB", "anB", -1]] as [BoneName, BoneName, BoneName, number][]).forEach(([t, k, a, m]) => {
    bones.hips.add(bones[t]); bones[t].position.set(m * d.hipW, -0.02 * H, 0);
    bones[t].add(bones[k]); bones[k].position.y = -d.thigh;
    bones[k].add(bones[a]); bones[a].position.y = -d.shin;
  });
  return bones;
}

/* ------------------------------------------------------------------ body */

function mqMesh(geo: THREE.BufferGeometry, mat: THREE.Material, cast = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}
const MQ_SPHERE = new THREE.SphereGeometry(1, 36, 24);
function mqBlob(mat: THREE.Material, rx: number, ry: number, rz: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = mqMesh(MQ_SPHERE, mat);
  m.scale.set(rx, ry, rz); m.position.set(x, y, z);
  m.userData.shared = true;
  return m;
}

function mqBuildBody(bones: Bones, d: Dims, skin: THREE.Material, joint: THREE.Material): void {
  const H = d.H, b = d.b;
  // pelvis
  bones.hips.add(mqMesh(mqLoft([[0.05 * H, d.waistR], [0.02 * H, d.hipR * 0.95], [-0.02 * H, d.hipR], [-0.06 * H, d.hipR * 0.9], [-0.085 * H, d.hipR * 0.6], [-0.095 * H, 0.001]], { sz: 0.74 }), skin));
  bones.hips.add(mqBlob(skin, d.hipR * 0.5, 0.05 * H, d.hipR * 0.42, d.hipR * 0.45, -0.05 * H, -d.hipR * 0.3));
  bones.hips.add(mqBlob(skin, d.hipR * 0.5, 0.05 * H, d.hipR * 0.42, -d.hipR * 0.45, -0.05 * H, -d.hipR * 0.3));
  // torso with V-taper
  bones.spine.add(mqMesh(mqLoft([
    [-0.012 * H, d.waistR], [0.04 * H, d.waistR * 1.04], [0.1 * H, d.chestR * 0.93], [0.15 * H, d.chestR],
    [0.2 * H, d.chestR * 0.99], [0.232 * H, d.chestR * 0.88], [0.25 * H, d.neckR * 1.7], [0.262 * H, d.neckR * 1.1], [0.27 * H, 0.001]
  ], { sz: d.bodySz }), skin));
  const front = d.chestR * d.bodySz;
  [1, -1].forEach(m => {
    bones.spine.add(mqBlob(skin, 0.05 * H, (0.032 + 0.006 * b) * H, (0.018 + 0.006 * b) * H, m * 0.044 * H, 0.185 * H, front * 0.8));
    bones.spine.add(mqBlob(skin, 0.042 * H, 0.03 * H, 0.03 * H, m * 0.06 * H, 0.235 * H, -front * 0.15));
    for (let k = 0; k < 3; k++) bones.spine.add(mqBlob(skin, 0.016 * H, 0.016 * H, 0.008 * H, m * 0.018 * H, (0.13 - k * 0.032) * H, d.waistR * d.bodySz * 0.95 + (2 - k) * 0.002 * H));
  });
  bones.chest.add(mqBlob(skin, 0.065 * H, 0.024 * H, 0.04 * H, 0, d.torsoTop - 0.13 * H - 0.004 * H, -0.012 * H));
  const ring = new THREE.TorusGeometry(1, 0.06, 10, 48);
  const neckRing = mqMesh(ring, joint, false); neckRing.scale.set(d.neckR * 1.08, d.neckR * 1.08, d.neckR * 1.08); neckRing.rotation.x = Math.PI / 2; neckRing.position.y = 0.006 * H;
  bones.neck.add(neckRing);
  bones.neck.add(mqMesh(mqLoft([[0.064 * H, d.neckR * 0.9], [0.03 * H, d.neckR * 0.94], [0, d.neckR], [-0.012 * H, d.neckR * 1.15]], { sz: 0.95 }), skin));
  // faceless sculpted head
  const hd = bones.head;
  hd.add(mqBlob(skin, 0.041 * H, 0.064 * H, 0.054 * H, 0, 0.07 * H, 0.002 * H));
  hd.add(mqBlob(skin, 0.032 * H, 0.03 * H, 0.04 * H, 0, 0.032 * H, 0.016 * H));
  hd.add(mqBlob(skin, 0.015 * H, 0.012 * H, 0.014 * H, 0, 0.014 * H, 0.044 * H));
  const nose = mqBlob(skin, 0.0065 * H, 0.016 * H, 0.011 * H, 0, 0.062 * H, 0.054 * H); nose.rotation.x = -0.25; hd.add(nose);
  hd.add(mqBlob(skin, 0.033 * H, 0.008 * H, 0.012 * H, 0, 0.083 * H, 0.045 * H));
  [1, -1].forEach(m => {
    hd.add(mqBlob(skin, 0.013 * H, 0.012 * H, 0.01 * H, m * 0.024 * H, 0.056 * H, 0.043 * H));
    hd.add(mqBlob(skin, 0.006 * H, 0.017 * H, 0.011 * H, m * 0.041 * H, 0.066 * H, -0.002 * H));
  });
  // arms
  ([["shA", "elA", "wrA", 1], ["shB", "elB", "wrB", -1]] as [BoneName, BoneName, BoneName, number][]).forEach(([s, e, w, m]) => {
    bones[s].add(mqBlob(skin, (0.032 + 0.006 * b) * H, (0.034 + 0.005 * b) * H, (0.03 + 0.005 * b) * H, m * 0.004 * H, 0, 0));
    bones[s].add(mqMesh(mqLoft(mqLimbKeys(d.upperArm, d.armR, d.foreR * 1.02, 0.005 * H * b, 0.45), { sz: 0.92 }), skin));
    bones[e].add(mqBlob(skin, d.foreR * 1.02, d.foreR * 1.05, d.foreR * 1.02));
    bones[e].add(mqMesh(mqLoft(mqLimbKeys(d.forearm, d.foreR * 1.08, d.foreR * 0.68, 0.004 * H, 0.22), { sz: 0.85 }), skin));
    const wr = mqMesh(ring, joint, false); wr.scale.set(d.foreR * 0.74, d.foreR * 0.74, d.foreR * 0.74); wr.rotation.x = Math.PI / 2;
    wr.position.y = -d.forearm + 0.004 * H; bones[e].add(wr);
    const hand = bones[w];
    hand.add(mqBlob(skin, 0.0085 * H, 0.027 * H, 0.023 * H, 0, -0.03 * H, 0));
    const capsule = new THREE.CapsuleGeometry(0.0046 * H, 0.014 * H, 4, 10);
    [-0.016, -0.0055, 0.0055, 0.016].forEach((zz, fi) => {
      const len = fi === 0 || fi === 3 ? 0.85 : 1;
      const k1 = new THREE.Group(); k1.position.set(0, -0.056 * H, zz * H); k1.rotation.z = -m * 0.32; k1.rotation.x = zz * 4;
      const s1 = mqMesh(capsule, skin); s1.position.y = -0.011 * H * len; s1.scale.set(1, len, 1); k1.add(s1);
      const k2 = new THREE.Group(); k2.position.y = -0.022 * H * len; k2.rotation.z = -m * 0.48;
      const s2 = mqMesh(capsule, skin); s2.position.y = -0.009 * H * len; s2.scale.set(0.9, len * 0.8, 0.9); k2.add(s2);
      k1.add(k2); hand.add(k1);
    });
    const th = new THREE.Group(); th.position.set(-m * 0.004 * H, -0.018 * H, 0.02 * H); th.rotation.set(-0.55, 0, -m * 0.25);
    const ts = mqMesh(capsule, skin); ts.position.y = -0.012 * H; ts.scale.set(1.1, 1.05, 1.1); th.add(ts); hand.add(th);
  });
  // legs
  ([["thA", "knA", "anA", 1], ["thB", "knB", "anB", -1]] as [BoneName, BoneName, BoneName, number][]).forEach(([t, k, a]) => {
    bones[t].add(mqMesh(mqLoft(mqLimbKeys(d.thigh, d.thighR, d.calfR * 1.08, 0.004 * H, 0.3), { sz: 0.95 }), skin));
    bones[k].add(mqBlob(skin, d.calfR * 1.1, d.calfR * 1.15, d.calfR * 1.12, 0, 0, 0.004 * H));
    bones[k].add(mqMesh(mqLoft(mqLimbKeys(d.shin, d.calfR * 1.05, d.calfR * 0.62, 0.007 * H, 0.3), { sz: 0.95, oz: -0.002 * H }), skin));
    bones[a].add(mqBlob(skin, 0.021 * H, 0.02 * H, 0.06 * H, 0, -d.ankleH * 0.55, 0.03 * H));
  });
}

/* -------------------------------------------------------------- garments */

interface GarmentBuild { objects: [THREE.Object3D, THREE.Object3D][]; anchors: Record<string, THREE.Object3D>; fit: FitReport; materials: THREE.Material[]; cords: THREE.Group | null }

function mqFabric(color: string, kind: string, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}): THREE.MeshPhysicalMaterial {
  const rough = kind === "nylon" ? 0.55 : kind === "ripstop" ? 0.72 : 0.92;
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color), roughness: rough, metalness: 0, side: THREE.DoubleSide,
    bumpMap: mqFabricTex(kind), bumpScale: kind === "rib" ? 1.6 : 0.9,
    sheen: kind === "knit" || kind === "rib" ? 0.9 : 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x8a8f99),
    ...extra
  });
}

function mqSeam(pts: THREE.Vector3[], mat: THREE.LineDashedMaterial): THREE.Line {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  l.computeLineDistances();
  return l;
}

function mqBuildGarments(bones: Bones, d: Dims, top: RigGarment, bottom: RigGarment, ts: TopStyle, bs: BottomStyle,
  sil: number, sizes: { top: GarmentSize; bottom: GarmentSize }): GarmentBuild {
  const H = d.H;
  const objects: [THREE.Object3D, THREE.Object3D][] = [];
  const anchors: Record<string, THREE.Object3D> = {};
  const add = (parent: THREE.Object3D, o: THREE.Object3D) => { objects.push([parent, o]); };
  const anchor = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
    const o = new THREE.Object3D(); o.position.set(x, y, z); add(parent, o); anchors[name] = o;
  };

  const tk = mqFabricKind(top.spec), bk = mqFabricKind(bottom.spec);
  const topMat = mqFabric(top.tone.base, tk);
  const topRib = mqFabric(top.tone.shade, "rib");
  const topPanel = mqFabric(top.tone.panel || top.tone.shade, tk);
  const lining = mqFabric(top.tone.deep, "knit", { sheen: 0.2 });
  const botMat = mqFabric(bottom.tone.base, bk);
  const botPanel = mqFabric(bottom.tone.shade, bk);
  const trim = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(top.tone.trim), roughness: 0.6, sheen: 0.4 });
  const stripe = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(bottom.tone.trim), roughness: 0.4, side: THREE.DoubleSide });
  const metal = new THREE.MeshStandardMaterial({ color: 0xe3e6ec, metalness: 1, roughness: 0.18 });
  const shoeMat = new THREE.MeshPhysicalMaterial({ color: 0x15161a, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const soleMat = new THREE.MeshPhysicalMaterial({ color: 0xe6e8ec, roughness: 0.62 });
  const seamTop = new THREE.LineDashedMaterial({ color: new THREE.Color(top.tone.hi), dashSize: 0.007, gapSize: 0.005, transparent: true, opacity: 0.75 });
  const seamBot = new THREE.LineDashedMaterial({ color: new THREE.Color(bottom.tone.stitch || bottom.tone.hi), dashSize: 0.007, gapSize: 0.005, transparent: true, opacity: 0.8 });
  const materials: THREE.Material[] = [topMat, topRib, topPanel, lining, botMat, botPanel, trim, stripe, metal, shoeMat, soleMat, seamTop, seamBot];

  /* ---- TOP: real dimensions per size ---- */
  const silW = mqTri(sil, [0.95, 1, 1.12]), silL = mqTri(sil, [0.84, 1, 1.12]);
  const gChest = ({ S: 0.205, M: 0.225, L: 0.248 } as Record<GarmentSize, number>)[sizes.top] * silW;
  const easeRaw = gChest - d.chestR;
  const ease = Math.max(0.014, easeRaw);
  const R = d.chestR + ease;
  const gLen = ({ S: 0.64, M: 0.68, L: 0.72 } as Record<GarmentSize, number>)[sizes.top] * silL;
  const shY = d.torsoTop;
  const hemY = shY - gLen + 0.02 * H;
  const sw = d.shoulderW + ease * 0.8 + Math.max(0, sil - 1) * 0.03;
  const frontMax = d.chestR * d.bodySz * 0.8 + (0.024 + 0.006 * d.b) * H;
  const tSz = mqClamp((frontMax + 0.012 + ease * 0.4) / R, 0.7, 0.86);
  const hemR = ts.ribHem ? R * 0.93 : R * 0.995;
  const torsoKeys: Prof = [
    [shY + 0.022 * H, d.neckR + 0.012 * H], [shY + 0.012 * H, d.neckR + 0.03 * H], [shY - 0.002 * H, sw * 0.84],
    [shY - 0.03 * H, Math.max(R, sw) * 0.99], [shY - 0.1 * H, R], [hemY + 0.08 * H, R * 1.0],
    [hemY + 0.03 * H, R * 0.99], [hemY + (ts.ribHem ? 0.012 : 0.004) * H, ts.ribHem ? R * 0.975 : R * 0.995], [hemY, hemR]
  ];
  const torsoR = mqRadius(torsoKeys);
  const torsoWrinkle = (y: number, th: number, r: number): number => {
    const fromHem = (y - hemY) / (0.25 * H);
    let w = 0;
    if (fromHem < 1 && fromHem > 0.06) w += 0.004 * H * Math.max(0, 1 - fromHem) * Math.sin(th * 7 + mqN(y * 3, th) * 1.5);
    w += 0.0016 * H * Math.sin(th * 13 + y * 60) * (fromHem < 0.5 ? 1 : 0.4);
    if (ts.quilt && y < shY - 0.01 * H && y > hemY + 0.015 * H) w += 0.009 * H * Math.abs(Math.sin((Math.PI * (y - hemY)) / (0.06 * H)));
    if (Math.abs(Math.sin(th)) > 0.9) w -= 0.002 * H;
    return w * (r / R);
  };
  add(bones.spine, mqMesh(mqLoft(torsoKeys, { sz: tSz, wrinkle: torsoWrinkle, segs: 56, step: 0.008 }), topMat));
  if (ts.ribHem) {
    add(bones.spine, mqMesh(mqLoft([[hemY + 0.014 * H, R * 0.985], [hemY + 0.004 * H, R * 0.94], [hemY - 0.001 * H, R * 0.93]], { sz: tSz, segs: 56, step: 0.004, vScale: 2 }), topRib));
  }
  // dropped-shoulder sleeves
  const sr = d.armR + 0.03 * H + ease * 0.32 + Math.max(0, sil - 1) * 0.012 * H;
  const sleeveExtra = (sizes.top === "L" ? 0.02 : sizes.top === "S" ? -0.015 : 0) * H + Math.max(0, sil - 1) * 0.03 * H;
  ([["shA", "elA", 1], ["shB", "elB", -1]] as [BoneName, BoneName, number][]).forEach(([s, e, m]) => {
    const up = mqLoft([[0.045 * H, sr * 0.55], [0.03 * H, sr * 1.08], [0.008 * H, sr * 1.12], [-0.4 * d.upperArm, sr * 1.02], [-d.upperArm, sr * 0.97], [-d.upperArm - 0.02 * H, sr * 0.96]],
      { sz: 0.92, segs: 36, ox: m * 0.008 * H, wrinkle: (y, th) => 0.0022 * H * Math.sin(th * 5 + y * 40) + (y < -d.upperArm * 0.7 ? 0.003 * H * Math.sin(th * 4 + 1.3) : 0) });
    add(bones[s], mqMesh(up, topMat));
    const cuffY = -d.forearm - sleeveExtra;
    const lowKeys: Prof = [[0.03 * H, sr * 0.97], [0, sr * 0.95], [-0.5 * d.forearm, sr * 0.9], [cuffY + 0.03 * H, sr * 0.86], [cuffY + 0.008 * H, sr * 0.84], [cuffY, sr * 0.82]];
    add(bones[e], mqMesh(mqLoft(lowKeys, { sz: 0.9, segs: 36, wrinkle: (y, th) => (y < cuffY + 0.07 * H ? 0.0045 * H * Math.abs(Math.sin((y - cuffY) * 160)) : 0) + 0.0018 * H * Math.sin(th * 6 + y * 30) }), topMat));
    add(bones[e], mqMesh(mqLoft([[cuffY + 0.004 * H, sr * 0.8], [cuffY - 0.005 * H, sr * 0.62], [cuffY - 0.034 * H, sr * 0.58], [cuffY - 0.036 * H, sr * 0.5]], { sz: 0.9, segs: 32, step: 0.004, vScale: 2 }), topRib));
    add(bones[s], mqSeam(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * MQ_TAU; return new THREE.Vector3(m * 0.008 * H + Math.sin(a) * sr * 1.125, 0.012 * H, Math.cos(a) * sr * 1.03); }), seamTop));
    if (m === 1) anchor("shoulder", bones[s], m * 0.008 * H + sr * 0.3, 0.035 * H, sr * 0.6);
  });
  // collar / hood
  const collarY = shY + 0.02 * H;
  if (ts.hood) {
    const hood = mqMesh(new THREE.SphereGeometry(1, 40, 24, Math.PI * 0.62, Math.PI * 1.76, 0.18, 2.2), topMat);
    hood.scale.set(0.078 * H, 0.062 * H, 0.066 * H); hood.position.set(0, collarY + 0.018 * H, -0.04 * H); hood.rotation.x = 0.35;
    add(bones.spine, hood);
    const hin = mqMesh(new THREE.SphereGeometry(1, 40, 24, Math.PI * 0.62, Math.PI * 1.76, 0.18, 2.2), lining);
    hin.scale.set(0.071 * H, 0.056 * H, 0.06 * H); hin.position.copy(hood.position); hin.rotation.x = 0.35;
    add(bones.spine, hin);
    const roll = mqMesh(new THREE.TorusGeometry(1, 0.32, 16, 48), topMat);
    roll.scale.set(d.neckR + 0.024 * H, d.neckR + 0.024 * H, (d.neckR + 0.024 * H) * 0.92); roll.rotation.x = Math.PI / 2 - 0.12; roll.position.set(0, collarY, -0.004 * H);
    add(bones.spine, roll);
  } else {
    const ch = ts.collar === "funnel" ? 0.06 : ts.collar === "stand" ? 0.04 : 0.022;
    const cr = d.neckR + (ts.collar === "funnel" ? 0.022 : 0.014) * H;
    add(bones.spine, mqMesh(mqLoft([[collarY + ch * H, cr * 0.95], [collarY + ch * H * 0.5, cr], [collarY - 0.004 * H, cr * 1.12]], { sz: 0.95, segs: 40, step: 0.004, vScale: 2 }), ts.collar === "funnel" ? topMat : topRib));
    if (ts.collar === "shirt") {
      [1, -1].forEach(m => {
        const flap = mqMesh(new THREE.BoxGeometry(0.05 * H, 0.004 * H, 0.04 * H), topPanel);
        flap.position.set(m * 0.03 * H, collarY - 0.006 * H, d.neckR * 0.9 + 0.012 * H); flap.rotation.set(0.7, m * 0.5, m * 0.35);
        add(bones.spine, flap);
      });
    }
  }
  // zipper
  if (ts.zip !== "none") {
    const yTop = collarY + (ts.collar === "funnel" ? 0.055 : 0) * H, yEnd = ts.zip === "full" ? hemY + 0.002 * H : shY - 0.13 * H;
    const zf = (y: number) => (y > shY ? (d.neckR + 0.014 * H) * 1.02 : torsoR(y) * tSz) + 0.0035 * H;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 30; i++) { const y = mqLerp(yTop, yEnd, i / 30); pts.push(new THREE.Vector3(0, y, zf(y))); }
    add(bones.spine, mqMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0035 * H, 6), new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.5 })));
    const nTeeth = 80;
    const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.009 * H, 0.0022 * H, 0.0028 * H), metal, nTeeth);
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < nTeeth; i++) { const y = mqLerp(yTop, yEnd, i / (nTeeth - 1)); mtx.makeTranslation((i % 2 ? 1 : -1) * 0.0012 * H, y, zf(y) + 0.0012 * H); teeth.setMatrixAt(i, mtx); }
    add(bones.spine, teeth);
    const py = ts.zip === "full" ? shY - 0.04 * H : shY - 0.02 * H;
    const pull = mqMesh(new THREE.BoxGeometry(0.008 * H, 0.022 * H, 0.0035 * H), metal);
    pull.position.set(0, py - 0.012 * H, zf(py) + 0.006 * H); pull.rotation.x = -0.15; add(bones.spine, pull);
  }
  // drawstrings
  let cords: THREE.Group | null = null;
  if (ts.cords) {
    cords = new THREE.Group(); cords.position.set(0, collarY - 0.005 * H, 0);
    [1, -1].forEach(m => {
      const x0 = m * 0.022 * H, z0 = d.neckR + 0.03 * H;
      const pts = [new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x0 + m * 0.004 * H, -0.04 * H, z0 + 0.012 * H), new THREE.Vector3(x0 + m * 0.002 * H, -0.1 * H, torsoR(collarY - 0.12 * H) * tSz + 0.008 * H), new THREE.Vector3(x0, -0.15 * H, torsoR(collarY - 0.17 * H) * tSz + 0.006 * H)];
      cords!.add(mqMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0032 * H, 8), trim));
      const ag = mqMesh(new THREE.CylinderGeometry(0.0038 * H, 0.0038 * H, 0.02 * H, 12), metal);
      ag.position.copy(pts[3]).add(new THREE.Vector3(0, -0.009 * H, 0)); cords!.add(ag);
      const eye = mqMesh(new THREE.TorusGeometry(0.005 * H, 0.0014 * H, 8, 16), metal); eye.position.set(x0, 0.002 * H, z0 + 0.002 * H); cords!.add(eye);
    });
    add(bones.spine, cords);
  }
  // pockets
  if (ts.pocket === "kangaroo") {
    const y0 = hemY + (ts.ribHem ? 0.02 : 0.01) * H, y1 = y0 + 0.12 * H;
    add(bones.spine, mqMesh(mqPatch(torsoR, 1, tSz, y0, y1, t => [mqLerp(-0.6, -0.78, t), mqLerp(0.6, 0.78, t)], 0.0035 * H), topPanel));
    add(bones.spine, mqSeam(Array.from({ length: 21 }, (_, i) => { const a = mqLerp(-0.6, 0.6, i / 20); const r = torsoR(y1) + 0.004 * H; return new THREE.Vector3(Math.sin(a) * r, y1, Math.cos(a) * r * tSz); }), seamTop));
  } else {
    [1, -1].forEach(m => {
      const pts = [0, 1].map(t => { const y = mqLerp(hemY + 0.03 * H, hemY + 0.11 * H, t), a = m * mqLerp(0.95, 0.8, t), r = torsoR(y) + 0.003 * H; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r * tSz); });
      add(bones.spine, mqMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 4, 0.0028 * H, 6), topPanel));
    });
  }
  if (ts.snaps) for (let y = shY - 0.04 * H; y > hemY + 0.03 * H; y -= 0.075 * H) {
    const s = mqMesh(new THREE.CylinderGeometry(0.006 * H, 0.006 * H, 0.003 * H, 16), metal);
    s.rotation.x = Math.PI / 2; s.position.set(0, y, torsoR(y) * tSz + 0.003 * H); add(bones.spine, s);
  }
  if (ts.yoke) add(bones.spine, mqMesh(mqLoft([[shY - 0.002 * H, sw * 0.845], [shY - 0.03 * H, Math.max(R, sw) * 0.995], [shY - 0.08 * H, R * 1.003]], { sz: tSz + 0.004, segs: 56, step: 0.006 }), topPanel));
  // side seams
  [Math.PI / 2, -Math.PI / 2].forEach(a => add(bones.spine, mqSeam(Array.from({ length: 16 }, (_, i) => { const y = mqLerp(shY - 0.06 * H, hemY + 0.015 * H, i / 15); const r = torsoR(y) + 0.001 * H; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r * tSz); }), seamTop)));
  // emblem
  const em = mqMesh(new THREE.CircleGeometry(0.012 * H, 4), metal);
  const emY = shY - 0.075 * H, emA = 0.42; em.position.set(Math.sin(emA) * (torsoR(emY) + 0.0025 * H), emY, Math.cos(emA) * (torsoR(emY) + 0.0025 * H) * tSz); em.rotation.y = emA * 0.8; em.scale.set(0.55, 1, 1);
  add(bones.spine, em);
  anchor("chest", bones.spine, 0, shY - 0.09 * H, torsoR(shY - 0.09 * H) * tSz + 0.01 * H);
  anchor("hem", bones.spine, 0.06 * H, hemY + 0.006 * H, torsoR(hemY) * tSz);

  /* ---- BOTTOM ---- */
  const pLen = ({ S: 0.93, M: 0.97, L: 1.01 } as Record<GarmentSize, number>)[sizes.bottom];
  const extra = pLen - d.legLen;
  const hemLift = Math.max(0, -extra);
  const stack = extra > 0 ? mqClamp(Math.round(extra / 0.022) + (sil > 1.5 ? 1 : 0) + (bs.cuff ? -9 : 0), 0, 5) : 0;
  const bEase = ({ S: 0.014, M: 0.026, L: 0.04 } as Record<GarmentSize, number>)[sizes.bottom];
  const W = Math.max(d.calfR + 0.02 * H, (bs.cuff ? 0.07 : 0.104) * bs.wide * mqTri(sil, [0.92, 1, 1.12]) * (H / 1.8));
  const seatR = d.hipR + bEase + 0.006 * H;
  const seatKeys: Prof = [[0.052 * H, d.waistR + bEase * 0.6 + 0.006 * H], [0.03 * H, seatR * 0.97], [0, seatR], [-0.05 * H, seatR * 1.01], [-0.085 * H, seatR * 0.92], [-0.1 * H, seatR * 0.55], [-0.105 * H, 0.002]];
  const seatR2 = mqRadius(seatKeys);
  add(bones.hips, mqMesh(mqLoft(seatKeys, { sz: 0.8, segs: 48, wrinkle: (y, th) => 0.0012 * H * Math.sin(th * 9 + y * 50) }), botMat));
  add(bones.hips, mqMesh(mqLoft([[0.058 * H, d.waistR + bEase * 0.6 + 0.008 * H], [0.04 * H, d.waistR + bEase * 0.6 + 0.009 * H]], { sz: 0.8, segs: 48, step: 0.004 }), botPanel));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * MQ_TAU + 0.3, r = d.waistR + bEase * 0.6 + 0.011 * H;
    const loop = mqMesh(new THREE.BoxGeometry(0.008 * H, 0.024 * H, 0.003 * H), botPanel);
    loop.position.set(Math.sin(a) * r, 0.048 * H, Math.cos(a) * r * 0.8); loop.rotation.y = a; add(bones.hips, loop);
  }
  add(bones.hips, mqSeam([...Array.from({ length: 10 }, (_, i) => { const y = mqLerp(0.04 * H, -0.04 * H, i / 9); return new THREE.Vector3(0.016 * H, y, seatR2(y) * 0.8 + 0.001 * H); }), new THREE.Vector3(0.004 * H, -0.05 * H, seatR2(-0.05 * H) * 0.8)], seamBot));
  ([["thA", "knA", "anA", 1], ["thB", "knB", "anB", -1]] as [BoneName, BoneName, BoneName, number][]).forEach(([t, k, a, m]) => {
    const thighKeys: Prof = [[0.03 * H, d.thighR + 0.03 * H], [0, Math.max(d.thighR + 0.026 * H, W * 0.96)], [-d.thigh * 0.55, Math.max(d.thighR + 0.012 * H, W * 0.97)], [-d.thigh, W], [-d.thigh - 0.03 * H, W]];
    const thR = mqRadius(thighKeys);
    add(bones[t], mqMesh(mqLoft(thighKeys, { segs: 40, wrinkle: (y, th) => 0.0018 * H * Math.sin(th * 6 + y * 25) + (y > -0.05 * H && Math.cos(th) > 0.3 ? 0.003 * H * Math.sin(th * 10 + y * 90) : 0) }), botMat));
    const bot = -(d.shin + d.ankleH) + hemLift + 0.004 * H;
    let shinKeys: Prof;
    if (bs.cuff) shinKeys = [[0.035 * H, W], [0, W * 0.96], [-d.shin * 0.5, W * 0.82], [bot + 0.05 * H, Math.max(d.calfR * 0.8, 0.034 * H)], [bot + 0.03 * H, 0.03 * H], [bot, 0.028 * H]];
    else if (bs.balloon) shinKeys = [[0.035 * H, W], [0, W], [-d.shin * 0.55, W * 1.08], [bot + 0.05 * H, W * 1.1], [bot + 0.015 * H, W * 0.82], [bot, W * 0.74]];
    else shinKeys = [[0.035 * H, W], [0, W], [-d.shin * 0.6, W * 1.01], [bot + 0.03 * H, W * 1.03], [bot, W * 1.04]];
    const shR = mqRadius(shinKeys);
    add(bones[k], mqMesh(mqLoft(shinKeys, {
      segs: 40, wrinkle: (y, th) => 0.0016 * H * Math.sin(th * 5 + y * 30) + (stack > 0 && y < bot + 0.11 * H ? 0.006 * H * Math.abs(Math.sin(((y - bot) / (0.11 * H)) * stack * Math.PI)) * (0.7 + 0.3 * Math.sin(th * 3 + y * 80)) : 0)
    }), botMat));
    for (let s = 0; s < stack; s++) {
      const ry = bot + 0.012 * H + s * (0.1 * H / Math.max(1, stack));
      const torus = mqMesh(new THREE.TorusGeometry(1, 0.06, 8, 40), botMat);
      const rr = shR(ry) + 0.003 * H;
      torus.scale.set(rr, rr, rr * 0.92); torus.rotation.set(Math.PI / 2 + Math.sin(s * 2.1) * 0.08, 0, Math.cos(s * 1.7) * 0.06); torus.position.y = ry;
      add(bones[k], torus);
    }
    if (bs.cuff) add(bones[k], mqMesh(mqLoft([[bot + 0.03 * H, 0.031 * H], [bot, 0.029 * H]], { segs: 32, step: 0.003, vScale: 2 }), mqFabric(bottom.tone.shade, "rib")));
    const outer = m * Math.PI / 2;
    [thR, shR].forEach((rf, pi) => {
      const parent = pi === 0 ? bones[t] : bones[k];
      const y0 = pi === 0 ? 0.02 * H : 0.03 * H, y1 = pi === 0 ? -d.thigh : bot + 0.01 * H;
      add(parent, mqSeam(Array.from({ length: 14 }, (_, i) => { const y = mqLerp(y0, y1, i / 13); const r = rf(y) + 0.001 * H; return new THREE.Vector3(Math.sin(outer) * r, y, Math.cos(outer) * r); }), seamBot));
      add(parent, mqSeam(Array.from({ length: 14 }, (_, i) => { const y = mqLerp(y0, y1, i / 13); const r = rf(y) + 0.001 * H; return new THREE.Vector3(0, y, r); }), seamBot));
      if (bs.stripe) add(parent, mqMesh(mqPatch(rf, 1, 1, y1, y0, () => [outer - 0.1, outer + 0.1], 0.0015 * H, 0, 0, 3, 10), stripe));
    });
    if (bs.cargo || (bs.carpenter && m > 0)) {
      const y1 = -0.07 * H, y0 = y1 - 0.11 * H;
      add(bones[t], mqMesh(mqPatch(thR, 1, 1, y0, y1, () => [outer - 0.48, outer + 0.48], 0.006 * H), botPanel));
      add(bones[t], mqMesh(mqPatch(thR, 1, 1, y1 - 0.03 * H, y1 + 0.004 * H, () => [outer - 0.52, outer + 0.52], 0.0095 * H), botMat));
      const sn = mqMesh(new THREE.CylinderGeometry(0.0045 * H, 0.0045 * H, 0.003 * H, 14), metal);
      const sr2 = thR(y1 - 0.018 * H) + 0.011 * H; sn.position.set(Math.sin(outer) * sr2, y1 - 0.018 * H, 0); sn.rotation.z = Math.PI / 2; add(bones[t], sn);
    }
    if (bs.knee) add(bones[k], mqMesh(mqPatch(shR, 1, 1, -0.08 * H, 0.03 * H, () => [-0.85, 0.85], 0.004 * H), botPanel));
    if (bs.carpenter && m < 0) { const lp = mqMesh(new THREE.BoxGeometry(0.004 * H, 0.06 * H, 0.016 * H), botPanel); lp.position.set(Math.sin(outer) * (thR(-0.1 * H) + 0.004 * H), -0.1 * H, 0); add(bones[t], lp); }
    if (bs.toggle) { const tg = mqMesh(new THREE.CylinderGeometry(0.004 * H, 0.004 * H, 0.014 * H, 10), metal); tg.position.set(Math.sin(outer) * (shR(bot) + 0.01 * H), bot - 0.008 * H, 0.01 * H); add(bones[k], tg); }
    if (m === 1) { anchor("knee", bones[k], 0, 0, shR(0) + 0.004 * H); anchor("pantsHem", bones[k], 0, bot + 0.02 * H, shR(bot) + 0.004 * H); }

    // chunky sneaker
    const L = 0.15 * H, Wd = 0.056 * H;
    const shape = new THREE.Shape();
    const rr = Wd * 0.48, f = L * 0.62, bk = L * 0.38;
    shape.moveTo(-Wd / 2, bk - rr); shape.quadraticCurveTo(-Wd / 2, bk, -Wd / 2 + rr, bk); shape.lineTo(Wd / 2 - rr, bk); shape.quadraticCurveTo(Wd / 2, bk, Wd / 2, bk - rr);
    shape.lineTo(Wd / 2 + 0.002 * H, -f + rr); shape.quadraticCurveTo(Wd / 2, -f, 0, -f - 0.004 * H); shape.quadraticCurveTo(-Wd / 2, -f, -Wd / 2 - 0.002 * H, -f + rr); shape.lineTo(-Wd / 2, bk - rr);
    const sole = new THREE.ExtrudeGeometry(shape, { depth: 0.024 * H, bevelEnabled: true, bevelThickness: 0.003 * H, bevelSize: 0.003 * H, bevelSegments: 3, curveSegments: 10 });
    sole.rotateX(-Math.PI / 2);
    const soleM = mqMesh(sole, soleMat); soleM.position.set(0, -d.ankleH + 0.002 * H, 0.03 * H); add(bones[a], soleM);
    add(bones[a], mqBlob(shoeMat, Wd * 0.47, 0.026 * H, L * 0.4, 0, -d.ankleH + 0.04 * H, 0.03 * H));
    add(bones[a], mqBlob(shoeMat, Wd * 0.46, 0.017 * H, L * 0.2, 0, -d.ankleH + 0.032 * H, 0.03 * H + L * 0.36));
    const collar = mqMesh(new THREE.TorusGeometry(0.026 * H, 0.008 * H, 10, 28), shoeMat); collar.rotation.x = Math.PI / 2 + 0.25; collar.position.set(0, -d.ankleH + 0.062 * H, -0.004 * H); add(bones[a], collar);
    for (let l = 0; l < 4; l++) {
      const lace = mqMesh(new THREE.BoxGeometry(Wd * 0.62, 0.003 * H, 0.004 * H), trim);
      lace.position.set(0, -d.ankleH + 0.063 * H - l * 0.006 * H, 0.03 * H + L * (0.07 + l * 0.07)); lace.rotation.x = -0.55; add(bones[a], lace);
    }
    const st = mqMesh(new THREE.BoxGeometry(0.002 * H, 0.008 * H, L * 0.5), metal); st.position.set(m * Wd * 0.47, -d.ankleH + 0.034 * H, 0.03 * H); add(bones[a], st);
  });

  /* ---- fit report ---- */
  const easeCm = Math.round(easeRaw * 2 * 100);
  const chest = easeRaw < 0.012 ? "TIGHT ACROSS CHEST" : easeRaw < 0.03 ? "TRUE TO SIZE" : easeRaw < 0.055 ? "RELAXED FIT" : "OVERSIZED DRAPE";
  const hemVsHip = hemY + 0.035 * H;
  const length = hemVsHip > 0.03 * H ? "CROPPED ABOVE WAIST" : hemVsHip > -0.06 * H ? "HITS AT HIP" : "LONG // BELOW SEAT";
  const pants = stack > 0 ? `${stack}× STACK BREAK` : hemLift > 0.005 ? `CROPPED // ${Math.round(hemLift * 100)}CM ABOVE SHOE` : "CLEAN BREAK";
  return { objects, anchors, materials, cords, fit: { chest, chestEaseCm: easeCm, length, pants, stack } };
}

/* ---------------------------------------------------------------- engine */

interface EngineState {
  top: RigGarment; bottom: RigGarment; sil: number; body: MannequinBody; sizes: { top: GarmentSize; bottom: GarmentSize };
}

const MQ_LIGHTS: Record<RigLight, { key: number; keyCol: number; keyPos: [number, number, number]; fill: number; rim: number; rimCol: number; hemi: number; env: number; exp: number; ring: number }> = {
  STUDIO: { key: 3.1, keyCol: 0xfff4e6, keyPos: [1.8, 3.6, 2.6], fill: 1.0, rim: 2.2, rimCol: 0xffffff, hemi: 0.55, env: 0.55, exp: 1.08, ring: 0.85 },
  RIM: { key: 0.7, keyCol: 0xcfe4ff, keyPos: [0.6, 3.2, 2.4], fill: 0.18, rim: 7.5, rimCol: 0x9fdcff, hemi: 0.14, env: 0.32, exp: 1.02, ring: 1 },
  SHADOW: { key: 5.2, keyCol: 0xffe7cc, keyPos: [-3.2, 1.6, 0.9], fill: 0.04, rim: 0.7, rimCol: 0xd9dce3, hemi: 0.05, env: 0.18, exp: 0.98, ring: 0.45 }
};

class MqEngine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(27, 1, 0.05, 40);
  turn = new THREE.Group();
  model = new THREE.Group();
  skin: THREE.MeshPhysicalMaterial;
  joint: THREE.MeshStandardMaterial;
  bones: Bones | null = null;
  dims: Dims | null = null;
  garments: GarmentBuild | null = null;
  key: THREE.DirectionalLight; fill: THREE.DirectionalLight; rimA: THREE.DirectionalLight; rimB: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  rings: THREE.Mesh[] = [];
  envRT: THREE.WebGLRenderTarget;
  host: HTMLElement;
  raf = 0;
  yaw = 0; yawTarget = 0; sway = 0;
  pose: MannequinPose = "RELAXED";
  cur: Record<string, [number, number, number]> = {};
  drop = 0;
  framing: MannequinFraming = "FULL";
  camPos = new THREE.Vector3(); camTgt = new THREE.Vector3(); camPosGoal = new THREE.Vector3(); camTgtGoal = new THREE.Vector3();
  xray = false;
  wireBody: THREE.MeshBasicMaterial; wireCloth: THREE.MeshBasicMaterial;
  t0 = performance.now();
  onFrame: (() => void) | null = null;
  bodyKey = ""; garmentKey = "";
  ro: ResizeObserver;

  constructor(host: HTMLElement, quality: "high" | "low") {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === "high" ? 2 : 1.5));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);

    const pm = new THREE.PMREMGenerator(this.renderer);
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x111216);
    const panel = (x: number, y: number, z: number, c: number, w: number, h: number) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      p.position.set(x, y, z); p.lookAt(0, 1, 0); env.add(p);
    };
    panel(3, 4, 3, 0xffffff, 3, 4); panel(-4, 2, -2, 0xaac8ff, 1.2, 5); panel(4, 2, -2, 0xaac8ff, 1.2, 5); panel(0, 6, 0, 0xdddddd, 4, 4);
    this.envRT = pm.fromScene(env, 0.03);
    pm.dispose();
    this.scene.environment = this.envRT.texture;

    this.skin = new THREE.MeshPhysicalMaterial({ color: 0x0c0d10, roughness: 0.42, metalness: 0.08, clearcoat: 0.7, clearcoatRoughness: 0.38, envMapIntensity: 1 });
    this.joint = new THREE.MeshStandardMaterial({ color: 0xe6e9ef, metalness: 1, roughness: 0.16 });
    this.wireBody = new THREE.MeshBasicMaterial({ color: 0x7fe9ff, wireframe: true, transparent: true, opacity: 0.22 });
    this.wireCloth = new THREE.MeshBasicMaterial({ color: 0xdffaff, wireframe: true, transparent: true, opacity: 0.5 });

    this.key = new THREE.DirectionalLight(0xffffff, 3); this.key.castShadow = true;
    this.key.shadow.mapSize.set(quality === "high" ? 2048 : 1024, quality === "high" ? 2048 : 1024);
    const sc = this.key.shadow.camera; sc.left = -1.3; sc.right = 1.3; sc.top = 2.3; sc.bottom = -0.4; sc.near = 0.5; sc.far = 12;
    this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.02; this.key.shadow.radius = 4;
    this.fill = new THREE.DirectionalLight(0xffffff, 1); this.fill.position.set(-2.4, 1.8, 2.6);
    this.rimA = new THREE.DirectionalLight(0xffffff, 2); this.rimA.position.set(2.6, 2.2, -2.8);
    this.rimB = new THREE.DirectionalLight(0xffffff, 2); this.rimB.position.set(-2.6, 2.2, -2.8);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x1a1a1f, 0.5);
    this.scene.add(this.key, this.key.target, this.fill, this.rimA, this.rimB, this.hemi);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 96), new THREE.MeshStandardMaterial({ color: 0x0a0a0d, roughness: 0.32, metalness: 0.55, transparent: true, alphaMap: mqFloorAlpha() }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.scene.add(floor);
    [[0.46, 0.468, 0.9], [0.62, 0.624, 0.45], [0.8, 0.803, 0.22]].forEach(([a, b, o]) => {
      const r = new THREE.Mesh(new THREE.RingGeometry(a, b, 128), new THREE.MeshBasicMaterial({ color: 0xe6ebf5, transparent: true, opacity: o, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.y = 0.002; this.turn.add(r); this.rings.push(r);
    });
    const ticks = new THREE.Group();
    for (let i = 0; i < 72; i++) {
      const big = i % 9 === 0;
      const t = new THREE.Mesh(new THREE.PlaneGeometry(big ? 0.008 : 0.004, big ? 0.07 : 0.035), new THREE.MeshBasicMaterial({ color: 0xd9dce3, transparent: true, opacity: big ? 0.8 : 0.35, depthWrite: false }));
      const a = (i / 72) * MQ_TAU; t.rotation.x = -Math.PI / 2; t.rotation.z = -a; t.position.set(Math.sin(a) * 0.72, 0.003, Math.cos(a) * 0.72);
      ticks.add(t);
    }
    this.turn.add(ticks);
    this.turn.add(this.model);
    this.scene.add(this.turn);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  resize(): void {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frame(true);
  }

  frame(snap = false): void {
    const H = this.dims ? this.dims.H : 1.8;
    const aspect = this.camera.aspect;
    const vfov = (this.camera.fov * Math.PI) / 180;
    const fitH = (h: number) => (h / 2) / Math.tan(vfov / 2);
    const fitW = (w: number) => (w / 2) / (Math.tan(vfov / 2) * aspect);
    let tgtY: number, dist: number;
    if (this.framing === "UPPER") { tgtY = 0.76 * H; dist = Math.max(fitH(0.62 * H), fitW(0.72)); }
    else if (this.framing === "LOWER") { tgtY = 0.3 * H; dist = Math.max(fitH(0.7 * H), fitW(0.75)); }
    else { tgtY = 0.5 * H; dist = Math.max(fitH(1.16 * H), fitW(1.15)); }
    this.camTgtGoal.set(0, tgtY, 0);
    this.camPosGoal.set(0, tgtY + dist * 0.12 + 0.05, dist);
    if (snap) { this.camPos.copy(this.camPosGoal); this.camTgt.copy(this.camTgtGoal); }
  }

  setFraming(f: MannequinFraming): void { if (f !== this.framing) { this.framing = f; this.frame(); } }

  setLight(l: RigLight): void {
    const L = MQ_LIGHTS[l];
    this.key.intensity = L.key; this.key.color.setHex(L.keyCol); this.key.position.set(...L.keyPos);
    this.fill.intensity = L.fill;
    this.rimA.intensity = this.rimB.intensity = L.rim; this.rimA.color.setHex(L.rimCol); this.rimB.color.setHex(L.rimCol);
    this.hemi.intensity = L.hemi;
    this.scene.environmentIntensity = L.env;
    this.renderer.toneMappingExposure = L.exp;
    this.rings.forEach((r, i) => { (r.material as THREE.MeshBasicMaterial).opacity = [0.9, 0.45, 0.22][i] * L.ring; (r.material as THREE.MeshBasicMaterial).color.setHex(l === "RIM" ? 0x9fe8ff : 0xe6ebf5); });
  }

  setRender(r: RigRender): void {
    const x = r === "XRAY";
    if (x === this.xray) return;
    this.xray = x;
    this.applyMaterials();
  }

  applyMaterials(): void {
    this.model.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.userData.orig === undefined) m.userData.orig = m.material;
      m.material = this.xray ? (m.userData.cloth ? this.wireCloth : this.wireBody) : m.userData.orig;
      m.castShadow = !this.xray;
    });
    this.model.traverse(o => { const l = o as THREE.Line; if (l.isLine) l.visible = true; });
  }

  setPose(p: MannequinPose): void { this.pose = p; }

  build(st: EngineState): FitReport | null {
    const bodyKey = `${st.body.heightCm}|${st.body.build}`;
    const garmentKey = `${bodyKey}|${st.top.id}|${st.bottom.id}|${st.sil.toFixed(2)}|${st.sizes.top}|${st.sizes.bottom}`;
    if (garmentKey === this.garmentKey) return this.garments ? this.garments.fit : null;
    if (bodyKey !== this.bodyKey || !this.bones || !this.dims) {
      this.clearGarments();
      if (this.bones) { this.model.remove(this.bones.root); this.disposeTree(this.bones.root); }
      this.dims = mqDims(st.body);
      this.bones = mqSkeleton(this.dims);
      mqBuildBody(this.bones, this.dims, this.skin, this.joint);
      this.model.add(this.bones.root);
      this.bodyKey = bodyKey;
      this.cur = {};
      this.frame(true);
    } else this.clearGarments();
    const g = mqBuildGarments(this.bones, this.dims, st.top, st.bottom, rigTopStyle(st.top), rigBottomStyle(st.bottom), st.sil, st.sizes);
    g.objects.forEach(([p, o]) => { o.traverse(c => { c.userData.cloth = true; }); p.add(o); });
    this.garments = g;
    this.garmentKey = garmentKey;
    this.applyMaterials();
    this.applyPose(1);
    return g.fit;
  }

  clearGarments(): void {
    if (!this.garments) return;
    this.garments.objects.forEach(([p, o]) => { p.remove(o); this.disposeTree(o, false); });
    this.garments.materials.forEach(m => m.dispose());
    this.garments = null;
  }

  disposeTree(o: THREE.Object3D, mats = false): void {
    o.traverse(c => {
      const m = c as THREE.Mesh;
      if (m.geometry && !m.userData.shared && m.geometry !== MQ_SPHERE) m.geometry.dispose();
      if (mats && m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => x.dispose());
    });
  }

  applyPose(k: number): void {
    if (!this.bones || !this.dims) return;
    const P = MQ_POSES[this.pose];
    const names: BoneName[] = ["hips", "spine", "chest", "neck", "head", "shA", "shB", "elA", "elB", "wrA", "wrB", "thA", "thB", "knA", "knB", "anA", "anB"];
    names.forEach(n => {
      const goal = P[n] || [0, 0, 0];
      const c = this.cur[n] || [0, 0, 0];
      const nx: [number, number, number] = [mqLerp(c[0], goal[0], k), mqLerp(c[1], goal[1], k), mqLerp(c[2], goal[2], k)];
      this.cur[n] = nx;
      this.bones![n].rotation.set(nx[0], nx[1], nx[2]);
    });
    this.drop = mqLerp(this.drop, P.drop || 0, k);
  }

  loop(now: number): void {
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden) return;
    const t = (now - this.t0) / 1000;
    this.applyPose(0.08);
    if (this.bones && this.dims) {
      const H = this.dims.H;
      this.bones.hips.position.y = this.dims.legLen - this.drop * H;
      const br = Math.sin(t * 1.6);
      this.bones.chest.scale.set(1 + br * 0.006, 1 + br * 0.004, 1 + br * 0.01);
      this.bones.head.rotation.x += Math.sin(t * 0.8) * 0.01;
      if (this.garments && this.garments.cords) {
        const sw = mqClamp(this.sway, -12, 12);
        this.garments.cords.rotation.z = mqLerp(this.garments.cords.rotation.z, sw * 0.012, 0.15);
        this.garments.cords.rotation.x = Math.sin(t * 1.6) * 0.01;
      }
    }
    this.yaw = this.yawTarget;
    this.turn.rotation.y = (this.yaw * Math.PI) / 180;
    this.camPos.lerp(this.camPosGoal, 0.08);
    this.camTgt.lerp(this.camTgtGoal, 0.08);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTgt);
    this.key.target.position.set(0, 0.9, 0);
    this.renderer.render(this.scene, this.camera);
    if (this.onFrame) this.onFrame();
  }

  project(o: THREE.Object3D): { x: number; y: number; front: boolean } {
    const v = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    const p = v.clone().project(this.camera);
    const camDir = new THREE.Vector3().subVectors(this.camera.position, v);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(this.turn.quaternion);
    return { x: (p.x * 0.5 + 0.5) * 100, y: (-p.y * 0.5 + 0.5) * 100, front: camDir.dot(n) > -0.2 };
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.clearGarments();
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.geometry && m.geometry !== MQ_SPHERE) m.geometry.dispose();
      if (m.material && !m.userData.cloth) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => x.dispose());
    });
    this.skin.dispose(); this.joint.dispose(); this.wireBody.dispose(); this.wireCloth.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch (e) { /* ignore */ }
    if (this.renderer.domElement.parentNode === this.host) this.host.removeChild(this.renderer.domElement);
  }
}

/* --------------------------------------------------------- react wrapper */

const MQ_CALLOUTS: { key: string; side: "l" | "r"; y: number }[] = [
  { key: "shoulder", side: "l", y: 22 }, { key: "chest", side: "r", y: 28 }, { key: "hem", side: "r", y: 46 },
  { key: "knee", side: "l", y: 62 }, { key: "pantsHem", side: "r", y: 80 }
];

export function MannequinStage({
  top, bottom, yaw, sway = 0, light = "STUDIO", render = "TEXTURED", sil = 1, pose = "RELAXED",
  body = { heightCm: 182, build: "REGULAR" }, sizes = { top: "M", bottom: "M" }, framing = "FULL", callouts = false,
  quality = "high", className, onFit, fallback
}: MannequinStageProps): React.ReactElement {
  const host = React.useRef<HTMLDivElement | null>(null);
  const eng = React.useRef<MqEngine | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [fit, setFit] = React.useState<FitReport | null>(null);
  const pinRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const lineRefs = React.useRef<(SVGPathElement | null)[]>([]);
  const calloutsRef = React.useRef(callouts);
  calloutsRef.current = callouts;

  React.useEffect(() => {
    if (!host.current) return;
    let e: MqEngine;
    try { e = new MqEngine(host.current, quality); } catch (err) { setFailed(true); return; }
    eng.current = e;
    e.onFrame = () => {
      if (!calloutsRef.current || !e.garments) return;
      MQ_CALLOUTS.forEach((c, i) => {
        const a = e.garments!.anchors[c.key], pin = pinRefs.current[i], line = lineRefs.current[i];
        if (!a || !pin || !line) return;
        const p = e.project(a);
        pin.style.left = `${p.x}%`; pin.style.top = `${p.y}%`; pin.style.opacity = p.front ? "1" : ".35";
        const lx = c.side === "l" ? 17 : 83;
        line.setAttribute("d", `M${p.x} ${p.y}L${(p.x + lx) / 2} ${c.y}L${lx} ${c.y}`);
      });
    };
    return () => { e.dispose(); eng.current = null; };
  }, []);

  React.useEffect(() => {
    const e = eng.current; if (!e) return;
    const f = e.build({ top, bottom, sil: Math.round(sil * 20) / 20, body, sizes });
    if (f) { setFit(f); onFit && onFit(f); }
  }, [top, bottom, Math.round(sil * 20), body.heightCm, body.build, sizes.top, sizes.bottom]);

  React.useEffect(() => { eng.current && eng.current.setLight(light); }, [light]);
  React.useEffect(() => { eng.current && eng.current.setRender(render); }, [render]);
  React.useEffect(() => { eng.current && eng.current.setPose(pose); }, [pose]);
  React.useEffect(() => { eng.current && eng.current.setFraming(framing); }, [framing]);
  if (eng.current) { eng.current.yawTarget = yaw; eng.current.sway = sway; }

  if (failed) return <>{fallback || null}</>;
  const showCallouts = callouts && render === "XRAY" && fit;
  const labels: Record<string, [string, string]> = fit ? {
    shoulder: [`SHOULDER // ${sizes.top}`, "DROPPED SEAM // FLAT-LOCK"],
    chest: [`CHEST EASE // ${fit.chestEaseCm >= 0 ? "+" : ""}${fit.chestEaseCm}CM`, fit.chest],
    hem: ["BODY LENGTH", fit.length],
    knee: [`${bottom.spec}`.slice(0, 26), `${bottom.colorway} // SIZE ${sizes.bottom}`],
    pantsHem: ["HEM // BREAK", fit.pants]
  } : {};
  return (
    <div className={`mq-stage${className ? ` ${className}` : ""}`}>
      <div className="mq-canvas" ref={host}></div>
      {showCallouts && (
        <div className="mq-callouts" aria-hidden="true">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            {MQ_CALLOUTS.map((c, i) => <path key={c.key} ref={el => { lineRefs.current[i] = el; }} fill="none" stroke="#7fe9ff" strokeOpacity=".75" strokeWidth=".25" vectorEffect="non-scaling-stroke" />)}
          </svg>
          {MQ_CALLOUTS.map((c, i) => <div key={c.key} className="mq-pin" ref={el => { pinRefs.current[i] = el; }}></div>)}
          {MQ_CALLOUTS.map(c => (
            <div key={c.key} className={`rig-callout ${c.side}`} style={{ left: c.side === "l" ? "17%" : "83%", top: `${c.y}%` }}>
              <b>{labels[c.key][0]}</b><span>{labels[c.key][1]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
