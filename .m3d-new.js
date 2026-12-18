const M3D = (() => {
  const TAU = Math.PI * 2;
  const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
  const clamp01 = n => Math.max(0, Math.min(1, n));
  const lum = c => c.r * .2126 + c.g * .7152 + c.b * .0722;
  const isLight = hex => lum(new THREE.Color(hex)) > .52;
  const mesh = (geo, material, shadow = true) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = shadow; m.receiveShadow = true; return m;
  };

  /* ---------- fabric: woven / brushed / ripstop bump maps ---------- */
  const roughByKind = { fleece: .97, terry: .95, jersey: .93, nylon: .56, ripstop: .7, canvas: .9, denim: .9, tricot: .55, rib: .96, mesh: .8 };
  const texCache = new Map();
  function fabric(kind = "fleece") {
    if (texCache.has(kind)) return texCache.get(kind);
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d");
    const img = g.createImageData(256, 256), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = 116 + Math.random() * 32;
      d[i] = d[i + 1] = d[i + 2] = n; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = "#ffffff"; g.lineCap = "butt";
    const line = (x1, y1, x2, y2, a = .22, w = 1) => {
      g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    };
    if (kind === "ripstop") {
      for (let x = 0; x < 256; x += 32) line(x, 0, x, 256, .32, 1.4);
      for (let y = 0; y < 256; y += 32) line(0, y, 256, y, .32, 1.4);
    } else if (kind === "nylon" || kind === "tricot") {
      for (let x = -256; x < 512; x += 7) line(x, 0, x + 256, 256, kind === "nylon" ? .1 : .15);
    } else if (kind === "canvas") {
      for (let i = 0; i < 128; i += 4) {
        line(i, 0, i, 256, .18, .8); line(0, i, 256, i, .14, .8);
      }
    } else if (kind === "denim") {
      for (let x = -256; x < 512; x += 5) line(x, 0, x + 256, 256, .2, 1);
    } else if (kind === "rib") {
      for (let x = 0; x < 256; x += 9) { line(x, 0, x, 256, .55, 2.2); line(x + 4, 0, x + 4, 256, .18, 1); }
    } else if (kind === "mesh") {
      for (let x = 0; x < 256; x += 10) line(x, 0, x, 256, .3, 1);
      for (let y = 0; y < 256; y += 10) line(0, y, 256, y, .3, 1);
    } else {
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * 256, y = Math.random() * 256;
        line(x, y, x + Math.random() * 8 - 4, y + Math.random() * 8 - 4, .16, 1);
      }
    }
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(kind === "rib" ? 11 : kind === "ripstop" ? 7 : 10, kind === "rib" ? 3 : 10);
    t.anisotropy = 4;
    texCache.set(kind, t);
    return t;
  }
  function cloth(color, kind = "fleece") {
    const tex = fabric(kind), c = new THREE.Color(color), light = lum(c) > .52;
    return new THREE.MeshPhysicalMaterial({
      color: c, roughness: roughByKind[kind] ?? .92, metalness: 0,
      bumpMap: tex, bumpScale: kind === "rib" ? .018 : .04, side: THREE.DoubleSide,
      sheen: light ? .25 : .8, sheenRoughness: .82,
      sheenColor: new THREE.Color(light ? 0x404046 : 0x9b9ba4), envMapIntensity: .32
    });
  }
  const metal = (color = 0xd2d6dd) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), metalness: .92, roughness: .2, envMapIntensity: 1.15 });
  const cordMat = (color = 0x202024) => metal(color, 20);

  /* ---------- geometry: lofted cloth and swept tubes ---------- */
  function loft(rings, radial = 48, o = {}) {
    const pos = [], uv = [], idx = [];
    const count = radial + 1;
    rings.forEach((r, ri) => {
      const v = ri / (rings.length - 1);
      for (let j = 0; j <= radial; j++) {
        const th = j / radial * TAU, cx = Math.cos(th), sz = Math.sin(th);
        const e = r.e || 3.3;
        const sx = Math.sign(cx) * Math.pow(Math.abs(cx), 2 / e);
        const zz = Math.sign(sz) * Math.pow(Math.abs(sz), 2 / e);
        let x = r.w * sx, z = r.d * zz;
        if (o.folds) {
          const amp = (r.a ?? 1) * o.folds;
          const n = Math.sin(th * 5 + v * 9 + (o.seed || 0)) * .6
            + Math.sin(th * 9 - v * 6 + (o.seed || 0) * .7) * .28
            + Math.sin(th * 14 + v * 13) * .12;
          x += sx * n * amp; z += zz * n * amp;
        }
        pos.push(x + (r.x || 0), r.y, z + (r.z || 0));
        uv.push(j / radial, v);
      }
    });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < radial; j++) {
      const a = i * count + j, b = a + count;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const cap = (ri, flip) => {
      const base = pos.length / 3, r = rings[ri];
      pos.push(r.x || 0, r.y, r.z || 0); uv.push(.5, flip ? 0 : 1);
      for (let j = 0; j < radial; j++) {
        const a = ri * count + j, b = a + 1;
        if (flip) idx.push(base, b, a); else idx.push(base, a, b);
      }
    };
    if (o.capBottom) cap(0, true);
    if (o.capTop) cap(rings.length - 1, false);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }

  function sweep(pts, r1, r2, o = {}) {
    const seg = o.seg || 24, radial = o.radial || 14;
    const curve = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2] || 0)));
    const frames = curve.computeFrenetFrames(seg, false);
    const pos = [], uv = [], idx = [];
    const count = radial + 1;
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, p = curve.getPointAt(u);
      let r = r1 + (r2 - r1) * u;
      const n = frames.normals[i], b = frames.binormals[i];
      for (let j = 0; j <= radial; j++) {
        const th = j / radial * TAU;
        let rr = r;
        if (o.folds) rr *= 1 + (Math.sin(th * 4 + u * 9 + (o.seed || 0)) * .5 + Math.sin(th * 7 - u * 5) * .3) * o.folds;
        const q = p.clone().addScaledVector(n, Math.cos(th) * rr).addScaledVector(b, Math.sin(th) * rr);
        pos.push(q.x, q.y, q.z); uv.push(j / radial, u);
      }
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
      const a = i * count + j, b = a + count;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }

  function ellipseTube(rx, rz, tube, y, material, x = 0, z = 0) {
    const pts = [];
    for (let i = 0; i < 64; i++) {
      const a = i / 64 * TAU;
      pts.push(V(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz));
    }
    return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, tube, 8, true), material);
  }
  function band(w, d, y, h, material, radial = 48) {
    const m = mesh(new THREE.CylinderGeometry(1, 1, h, radial, 1, true), material);
    m.scale.set(w, 1, d); m.position.y = y; return m;
  }
  function slab(w, h, d, r, material) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: .004, bevelSize: .004, bevelSegments: 2, curveSegments: 6 });
    geo.translate(0, 0, -d / 2);
    return mesh(geo, material);
  }
  function seam(points, color, opacity = .24, dashed = false) {
    const geo = new THREE.BufferGeometry().setFromPoints(points.map(p => V(p[0], p[1], p[2] || 0)));
    const mat = dashed
      ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: .014, gapSize: .011 })
      : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    const line = new THREE.Line(geo, mat);
    if (dashed) line.computeLineDistances();
    return line;
  }
  function zip(y0, y1, z, tapeMat, metalMat) {
    const g = new THREE.Group();
    const tape = mesh(new THREE.BoxGeometry(.02, y1 - y0, .007), tapeMat, false);
    tape.position.set(0, (y0 + y1) / 2, z);
    g.add(tape);
    const n = Math.floor((y1 - y0) / .017);
    const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(.009, .0075, .008), metalMat, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      m.makeTranslation(i % 2 ? .006 : -.006, y0 + i * .017, z + .003);
      teeth.setMatrixAt(i, m);
    }
    teeth.instanceMatrix.needsUpdate = true;
    teeth.castShadow = false;
    g.add(teeth);
    const slider = mesh(new THREE.BoxGeometry(.024, .032, .014), metalMat, false);
    slider.position.set(0, y1 - .006, z + .006); g.add(slider);
    const pull = mesh(new THREE.TorusGeometry(.011, .0032, 6, 14), metalMat, false);
    pull.position.set(0, y1 - .033, z + .008); g.add(pull);
    return g;
  }
  function snap(x, y, z, mat, r = .011) {
    const s = mesh(new THREE.CylinderGeometry(r, r, .007, 14), mat, false);
    s.rotation.x = Math.PI / 2; s.position.set(x, y, z); return s;
  }
  function cord(x, y, z, len, mat, endMat) {
    const g = new THREE.Group();
    const c = mesh(new THREE.CylinderGeometry(.0045, .0045, len, 6), mat, false);
    c.position.set(x, y - len / 2, z); g.add(c);
    const a = mesh(new THREE.CylinderGeometry(.0065, .0065, .026, 8), endMat, false);
    a.position.set(x, y - len - .004, z); g.add(a);
    return g;
  }

  /* ---------- original silver garment graphics ---------- */
  const graphicCache = new Map();
  function graphicTexture(theme, mode) {
    const key = `${theme}-${mode}`;
    if (graphicCache.has(key)) return graphicCache.get(key);
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(70, 0, 440, 512);
    if (theme === "dark") {
      grad.addColorStop(0, "#1b1b1f"); grad.addColorStop(.35, "#3f3f46"); grad.addColorStop(.62, "#71717a"); grad.addColorStop(1, "#26262b");
    } else {
      grad.addColorStop(0, "#FFFFFF"); grad.addColorStop(.32, "#E4E4E7"); grad.addColorStop(.6, "#A1A1AA"); grad.addColorStop(1, "#F4F4F5");
    }
    g.fillStyle = grad; g.strokeStyle = grad; g.lineCap = "butt"; g.lineJoin = "miter";
    const star = (cx, cy, R, r, points = 8) => {
      g.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const a = -Math.PI / 2 + i * Math.PI / points, rad = i % 2 ? r : R;
        const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath(); g.fill();
    };
    if (mode === "wordmark") {
      g.font = "700 58px Archivo, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      const word = "CORE HQ", step = 74;
      for (let i = 0; i < word.length; i++) g.fillText(word[i], 256 + (i - (word.length - 1) / 2) * step, 92);
      g.lineWidth = 2; g.globalAlpha = .8;
      g.beginPath(); g.moveTo(96, 124); g.lineTo(416, 124); g.stroke();
      g.globalAlpha = 1;
      g.lineWidth = 18;
      g.beginPath(); g.moveTo(256, 164); g.lineTo(256, 354); g.stroke();
      g.beginPath(); g.moveTo(176, 228); g.lineTo(336, 228); g.stroke();
      g.beginPath(); g.moveTo(256, 128); g.lineTo(284, 174); g.lineTo(228, 174); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(176, 228); g.lineTo(148, 206); g.lineTo(148, 250); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(336, 228); g.lineTo(364, 206); g.lineTo(364, 250); g.closePath(); g.fill();
      star(256, 394, 54, 15);
      g.lineWidth = 2; g.globalAlpha = .65;
      g.beginPath(); g.moveTo(122, 456); g.lineTo(390, 456); g.stroke();
      g.globalAlpha = 1;
    } else {
      g.lineWidth = 26;
      g.beginPath(); g.moveTo(256, 122); g.lineTo(256, 332); g.stroke();
      g.lineWidth = 22;
      g.beginPath(); g.moveTo(184, 196); g.lineTo(328, 196); g.stroke();
      g.beginPath(); g.moveTo(256, 78); g.lineTo(292, 132); g.lineTo(220, 132); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(184, 196); g.lineTo(152, 172); g.lineTo(152, 220); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(328, 196); g.lineTo(360, 172); g.lineTo(360, 220); g.closePath(); g.fill();
      star(256, 356, 72, 20);
      g.lineWidth = 2; g.globalAlpha = .6;
      g.beginPath(); g.arc(256, 250, 168, Math.PI * .12, Math.PI * .88); g.stroke();
      g.globalAlpha = 1;
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    graphicCache.set(key, t);
    return t;
  }
  function decal(theme, mode, w, h) {
    const m = new THREE.MeshBasicMaterial({
      map: graphicTexture(theme, mode), transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, side: THREE.FrontSide
    });
    return mesh(new THREE.PlaneGeometry(w, h), m, false);
  }

  /* ---------- mannequin: long-legged atelier form, no face ---------- */
  function figure() {
    const g = new THREE.Group();
    const skin = new THREE.MeshPhysicalMaterial({ color: 0x26262d, roughness: .18, metalness: .92, clearcoat: .6, clearcoatRoughness: .2, envMapIntensity: 1.25 });
    const boot = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: .64, metalness: .08 });
    const knit = cloth("#18181c", "rib");
    const head = mesh(new THREE.SphereGeometry(.092, 32, 24), skin);
    head.position.set(0, 1.65, 0); head.scale.set(.95, 1.04, .98); g.add(head);
    const neck = mesh(new THREE.CylinderGeometry(.05, .062, .1, 20), skin);
    neck.position.y = 1.545; g.add(neck);
    const cap = mesh(new THREE.SphereGeometry(.098, 30, 18, 0, TAU, 0, Math.PI * .54), knit);
    cap.position.set(0, 1.658, 0); cap.scale.set(1.02, .98, 1.03); g.add(cap);
    const brim = band(.097, .09, 1.622, .028, knit, 32); g.add(brim);
    g.add(mesh(loft([
      { y: .89, w: .17, d: .105, e: 3.1 },
      { y: .99, w: .152, d: .098, e: 3.1 },
      { y: 1.09, w: .143, d: .094, e: 3.1 },
      { y: 1.2, w: .158, d: .1, e: 3.2 },
      { y: 1.31, w: .19, d: .112, e: 3.2 },
      { y: 1.4, w: .2, d: .11, e: 3.3 },
      { y: 1.47, w: .122, d: .082, e: 2.8 }
    ], 40), skin));
    [-1, 1].forEach(s => {
      /* legs are fully covered by the bottoms; leaving them out avoids a grey body showing through the inseam gap */
      const sole = mesh(new THREE.BoxGeometry(.096, .028, .215), boot);
      sole.position.set(s * .084, .014, .04); g.add(sole);
      const upper = mesh(new THREE.BoxGeometry(.086, .055, .16), boot);
      upper.position.set(s * .084, .055, .022); g.add(upper);
      const toe = mesh(new THREE.SphereGeometry(.045, 16, 12), boot);
      toe.position.set(s * .084, .042, .105); toe.scale.set(.95, .62, 1.25); g.add(toe);
      g.add(mesh(sweep([[s * .197, 1.425, 0], [s * .236, 1.28, .004], [s * .253, 1.13, .014], [s * .262, .99, .026], [s * .268, .9, .036]], .056, .038, { seg: 14, radial: 12 }), skin));
      const hand = mesh(new THREE.SphereGeometry(.037, 18, 14), skin);
      hand.position.set(s * .262, .87, .04); hand.scale.set(.85, 1.3, .72); g.add(hand);
    });
    return g;
  }

  /* ---------- hood, collars, cuffs ---------- */
  function hood(base, shade, rib, metalMat) {
    const g = new THREE.Group();
    const shell = mesh(new THREE.SphereGeometry(.238, 36, 24, Math.PI * .16, Math.PI * 1.68, 0, Math.PI * .7), base);
    shell.position.set(0, 1.545, -.012); shell.scale.set(1.06, 1.13, 1.08); shell.rotation.x = -.12;
    const liner = mesh(new THREE.SphereGeometry(.228, 30, 20, Math.PI * .18, Math.PI * 1.64, 0, Math.PI * .68), shade);
    liner.position.copy(shell.position); liner.scale.copy(shell.scale); liner.rotation.copy(shell.rotation);
    const rim = mesh(new THREE.TorusGeometry(.147, .017, 8, 40), rib);
    rim.position.set(0, 1.54, .108); rim.scale.set(1.04, 1.17, 1); rim.rotation.x = .08;
    g.add(shell, liner, rim);
    [-1, 1].forEach(s => g.add(cord(s * .052, 1.44, .122, .17, rib, metalMat)));
    return g;
  }
  function cuff(points, r, mat) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => V(p[0], p[1], p[2] || 0)));
    const p = curve.getPointAt(1), dir = curve.getTangentAt(1).normalize();
    const c = mesh(new THREE.CylinderGeometry(r + .008, r + .005, .062, 22, 1, true), mat);
    c.position.copy(p).addScaledVector(dir, -.022);
    c.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
    const rim = mesh(new THREE.TorusGeometry(r + .009, .0026, 6, 22), metal(0xb9bec8), false);
    rim.position.copy(p).addScaledVector(dir, -.053);
    rim.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
    const out = new THREE.Group(); out.add(c, rim);
    return out;
  }

  function top(item) {
    const st = item.svgShape, t = item.tone;
    const hooded = st === SHAPES.hoodie || st === SHAPES.zipHoodie;
    const zipHood = st === SHAPES.zipHoodie;
    const puffer = st === SHAPES.puffer, bomber = st === SHAPES.bomber, coach = st === SHAPES.coach, fleece = st === SHAPES.fleece;
    const kind = puffer ? "ripstop" : (bomber || coach) ? "nylon" : "fleece";
    const base = cloth(t.base, kind), shade = cloth(t.shade, kind), detail = cloth(t.hi, kind);
    const rib = cloth(t.base, "rib"), edge = cloth(t.trim, "rib"), metalMat = metal(), tee = cloth("#d8d3c9", "jersey");
    const light = isLight(t.base), seamCol = light ? 0x1b1b1f : 0xe7e9ee, seamOp = light ? .32 : .2;
    const g = new THREE.Group();
    const cropped = bomber;
    const hem = cropped ? 1.03 : 1.022;
    const W = puffer ? .266 : coach ? .248 : hooded ? .254 : .242;
    const D = puffer ? .18 : .152;
    const seed = Number(item.lot) || 1;
    const body = mesh(loft([
      { y: hem, w: W * .98, d: D * .98, e: 3.3, a: .9 },
      { y: hem + .055, w: W, d: D, e: 3.5, a: .45 },
      { y: 1.18, w: W * .99, d: D * .995, e: 3.7 },
      { y: 1.3, w: W * .96, d: D * .985, e: 3.7 },
      { y: 1.39, w: W * .9, d: D * .93, e: 3.5 },
      { y: 1.452, w: W * .66, d: D * .75, e: 3.1 },
      { y: 1.486, w: W * .43, d: D * .54, e: 2.8 }
    ], 60, { folds: puffer ? 0 : .014, seed }), base);
    g.add(body);

    /* hems + neck */
    if (puffer) {
      g.add(band(W * 1.006, D * 1.006, hem + .025, .045, shade));
    } else if (coach) {
      g.add(band(W * .995, D * .995, hem + .014, .03, detail));
    } else {
      g.add(band(W * .985, D * .985, hem + .032, .066, rib));
    }
    g.add(ellipseTube(W * .3, D * .45, .015, 1.487, rib));
    if (hooded) {
      g.add(ellipseTube(W * .185, D * .32, .011, 1.49, tee));
      g.add(band(W * .855, D * .855, hem - .014, .03, tee));
    }

    /* sleeves: bent, tapered, cuff rib */
    const sleevePts = s => [
      [s * W * .93, 1.39, 0],
      [s * (W * .93 + .012), 1.28, .005],
      [s * (W * .93 + .026), 1.15, .016],
      [s * (W * .93 + .04), 1.0, .032],
      [s * (W * .93 + .046), .9, .045]
    ];
    const r1 = puffer ? .088 : .077, r2 = puffer ? .064 : .052;
    [-1, 1].forEach(s => {
      const pts = sleevePts(s);
      const c0 = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2])));
      const p0 = c0.getPointAt(0), t0 = c0.getTangentAt(0).normalize();
      const capDisc = mesh(new THREE.CircleGeometry(r1 * .99, 22), base);
      capDisc.position.copy(p0); capDisc.quaternion.setFromUnitVectors(V(0, 0, 1), t0); g.add(capDisc);
      g.add(mesh(sweep(pts, r1, r2, { seg: 30, radial: 16, folds: .08, seed: seed + s }), base));
      g.add(cuff(pts, r2, rib));
      g.add(seam([pts[0], [s * (W * .93 + .024), 1.24, .04], [s * (W * .93 + .046), .9, .06]], seamCol, seamOp * 1.25));
      if (puffer) {
        const curve = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2])));
        [.34, .64].forEach(u => {
          const p = curve.getPointAt(u), dir = curve.getTangentAt(u).normalize();
          const ring = mesh(new THREE.TorusGeometry(r1 * .88, .014, 8, 22), shade, false);
          ring.position.copy(p); ring.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
          g.add(ring);
        });
      }
      g.add(seam([[s * W * .96, hem + .05, .02], [s * W * .95, 1.18, .03], [s * W * .88, 1.38, .02]], seamCol, seamOp));
    });
    if (hooded) g.add(seam([[0, hem + .06, -D * .98], [0, 1.2, -D * .98], [0, 1.43, -D * .8]], seamCol, seamOp));

    /* style-specific construction */
    if (hooded) {
      g.add(hood(base, shade, edge, metalMat));
      if (zipHood) {
        g.add(zip(hem + .045, 1.448, D + .002, shade, metalMat));
        [-1, 1].forEach(s => {
          const p = slab(.135, .145, .02, .02, detail);
          p.position.set(s * .077, hem + .16, D * .985); g.add(p);
        });
      } else {
        const pocket = slab(.31, .16, .02, .028, detail);
        pocket.position.set(0, hem + .16, D * .99); g.add(pocket);
        g.add(seam([[-.155, hem + .24, D + .004], [.155, hem + .24, D + .004]], seamCol, seamOp));
      }
      if (fleece) { /* not hooded */ }
    } else if (puffer) {
      [1.085, 1.175, 1.265, 1.355, 1.432].forEach(y => {
        g.add(band(W * 1.005, D * 1.012, y, .022, shade, 56));
      });
      g.add(band(W * .33, D * .49, 1.49, .075, base));
      g.add(zip(hem + .05, 1.448, D * 1.012, shade, metalMat));
      [-1, 1].forEach(s => {
        const w = slab(.15, .024, .012, .008, shade);
        w.position.set(s * .125, 1.09, D * 1.012); g.add(w);
        const pull = mesh(new THREE.BoxGeometry(.018, .006, .006), metalMat, false);
        pull.position.set(s * .125, 1.116, D * 1.018); g.add(pull);
      });
    } else if (bomber) {
      g.add(band(W * .34, D * .5, 1.49, .078, rib));
      g.add(zip(hem + .035, 1.448, D + .002, shade, metalMat));
      const p = slab(.15, .078, .02, .014, detail);
      p.position.set(-W * .36, 1.085, D * .985); g.add(p);
      g.add(snap(-W * .36, 1.085, D * 1.005, metalMat, .009));
      const zline = mesh(new THREE.BoxGeometry(.006, .075, .006), metalMat, false);
      zline.position.set(-W * .34, 1.235, D * .99); zline.rotation.z = -.4; g.add(zline);
      g.add(seam([[-.06, 1.43, D * .72], [-W * .82, 1.395, D * .25]], seamCol, seamOp));
    } else if (coach) {
      g.add(mesh(loft([
        { y: 1.42, w: W * .21, d: D * .34, e: 3 },
        { y: 1.49, w: W * .29, d: D * .44, e: 3 },
        { y: 1.525, w: W * .37, d: D * .52, e: 3 }
      ], 40), base));
      g.add(seam([[0, hem + .02, D + .004], [0, 1.44, D + .004]], seamCol, .3));
      [1.1, 1.19, 1.28, 1.37, 1.445].forEach(y => g.add(snap(.014, y, D + .008, metalMat, .012)));
      [-1, 1].forEach(s => {
        const w = slab(.15, .022, .014, .008, shade);
        w.position.set(s * .125, 1.17, D * .985); g.add(w);
      });
    } else if (fleece) {
      const yoke = mesh(loft([
        { y: 1.335, w: W * 1.004, d: D * 1.005, e: 3.6 },
        { y: 1.41, w: W * .93, d: D * .96, e: 3.4 },
        { y: 1.486, w: W * .44, d: D * .54, e: 2.8 }
      ], 56), cloth(t.panel || t.hi, "nylon"));
      g.add(yoke);
      g.add(band(W * .31, D * .46, 1.487, .08, shade));
      g.add(zip(1.22, 1.455, D * 1.012, shade, metalMat));
      const pocket = slab(.3, .14, .018, .025, detail);
      pocket.position.set(0, hem + .17, D * .99); g.add(pocket);
      g.add(seam([[-W * .98, 1.336, .02], [W * .98, 1.336, .02]], seamCol, .38, true));
    }

    /* chrome-hearts inspired silver garment graphics */
    const chest = decal(light ? "dark" : "silver", "emblem", .16, .16);
    chest.position.set(-W * .38, 1.335, D * .955); g.add(chest);
    if (hooded || coach || fleece) {
      const back = decal(light ? "dark" : "silver", "wordmark", .29, .26);
      back.position.set(0, 1.255, -D * .955); back.rotation.y = Math.PI; g.add(back);
    }
    const tag = mesh(new THREE.BoxGeometry(.042, .02, .008), metalMat, false);
    tag.position.set(-W * .62, hem + .048, D * .985); g.add(tag);
    g.add(seam([[-W * .88, hem + .072, D * .995], [W * .88, hem + .072, D * .995]], seamCol, seamOp * 1.3, true));
    [-1, 1].forEach(s => g.add(seam([[s * W * .42, 1.48, D * .12], [s * W * .62, 1.452, D * .28], [s * W * .72, 1.405, D * .12]], seamCol, seamOp * .85)));
    return g;
  }

  function bottom(item) {
    const st = item.svgShape, t = item.tone;
    const cargo = st === SHAPES.cargo, para = st === SHAPES.parachute, jog = st === SHAPES.jogger;
    const carpenter = st === SHAPES.carpenter, knee = st === SHAPES.doubleKnee, track = st === SHAPES.track;
    const kind = (para || track) ? "tricot" : (carpenter || knee) ? "canvas" : cargo ? "ripstop" : "fleece";
    const base = cloth(t.base, kind), shade = cloth(t.shade, kind), detail = cloth(t.hi, kind);
    const rib = cloth(t.base, "rib"), metalMat = metal(), cordage = cordMat(t.deep);
    const light = isLight(t.base), seamCol = light ? 0x1b1b1f : 0xe7e9ee, seamOp = light ? .3 : .2;
    const stitchCol = carpenter ? (t.stitch ? new THREE.Color(t.stitch).getHex() : (light ? 0x3f3f46 : 0xd6c6a2)) : seamCol;
    const g = new THREE.Group();
    const seed = Number(item.lot) || 1;
    const waistY = .99, x0 = .112;
    const thigh = para ? .134 : cargo ? .122 : jog ? .1 : .102;
    const ankle = para ? .114 : jog ? .058 : track ? .074 : cargo ? .098 : .073;
    const kneeW = (thigh + ankle) * .52 + .01;

    g.add(mesh(loft([
      { y: .9, w: .187, d: .125, e: 3.2 },
      { y: .975, w: .198, d: .132, e: 3.4 },
      { y: 1.025, w: .193, d: .129, e: 3.4 }
    ], 52), base));
    g.add(band(.198, .132, waistY, .042, rib));
    g.add(seam([[0, 1.018, .132], [0, .962, .132]], seamCol, .22));
    const btn = snap(.022, .995, .135, metalMat, .008); g.add(btn);
    g.add(seam([[0, .99, .13], [0, .87, .14]], seamCol, .3));
    [-1, 1].forEach(s => g.add(cord(s * .034, .965, .138, .05, cordage, metalMat)));
    [0, Math.PI, Math.PI / 2, -Math.PI / 2].forEach((a, i) => {
      const l = mesh(new THREE.BoxGeometry(.018, .055, .012), detail, false);
      l.position.set(Math.cos(a) * .195, .995, Math.sin(a) * .129); l.rotation.y = -a; g.add(l);
    });

    const legRings = (s) => [
      { y: .115, x: s * x0, w: ankle, d: ankle * .66, e: 3.1, a: 1.15 },
      { y: .2, x: s * x0, w: ankle * 1.03, d: ankle * .72, e: 3.1, a: 1 },
      { y: .34, x: s * x0, w: ankle * 1.14 + .014, d: ankle * .8, e: 3.2, a: .7 },
      { y: .5, x: s * x0, w: kneeW, d: kneeW * .76, e: 3.3, a: .9 },
      { y: .64, x: s * x0, w: kneeW + (thigh - kneeW) * .55, d: (kneeW + (thigh - kneeW) * .55) * .78, e: 3.3, a: .6 },
      { y: .79, x: s * x0, w: thigh, d: thigh * .82, e: 3.4, a: .45 },
      { y: .93, x: s * x0, w: thigh * .97, d: thigh * .82, e: 3.4, a: .35 }
    ];
    [-1, 1].forEach(s => {
      g.add(mesh(loft(legRings(s), 52, { folds: para ? .018 : jog ? .012 : .014, seed: seed + s }), base));
      const outer = s * (x0 + thigh);
      g.add(seam([[outer, .18, .01], [s * (x0 + kneeW), .5, .02], [outer, .9, .015]], seamCol, seamOp));
      if (jog) g.add(band(ankle + .012, ankle * .8, .135, .09, rib));
      if (para) {
        g.add(band(ankle + .006, ankle * .7, .14, .05, rib));
        const toggle = mesh(new THREE.BoxGeometry(.03, .04, .016), metalMat, false);
        toggle.position.set(s * (x0 + ankle * .92), .16, .055); g.add(toggle);
      }
      if (track) {
        const pts = [
          [s * (x0 + thigh * .99), .92, 0],
          [s * (x0 + thigh * .95), .72, .005],
          [s * (x0 + kneeW * .95), .5, .01],
          [s * (x0 + ankle * .95), .17, .015]
        ];
        g.add(mesh(sweep(pts, .009, .007, { seg: 18, radial: 6 }), detail));
        g.add(seam([[s * (x0 + ankle * .55), .27, .07], [s * (x0 + ankle * .55), .15, .07]], seamCol, .4, true));
      }
      if (cargo) {
        const pocket = slab(.115, .16, .03, .018, shade);
        pocket.position.set(s * (x0 + thigh * .8), .63, .058); pocket.rotation.y = s * .42; g.add(pocket);
        const flap = slab(.122, .046, .014, .01, detail);
        flap.position.set(s * (x0 + thigh * .8), .725, .062); flap.rotation.y = s * .42; g.add(flap);
        const stud = mesh(new THREE.SphereGeometry(.009, 10, 8), metalMat, false);
        stud.position.set(s * (x0 + thigh * .8), .715, .078); g.add(stud);
        g.add(seam([[s * .05, .56, .09], [s * .05, .34, .08]], seamCol, .22, true));
      }
      if (carpenter) {
        const ruler = slab(.08, .13, .018, .012, shade);
        ruler.position.set(s * (x0 + thigh * .55), .7, .095); g.add(ruler);
        g.add(seam([[s * (x0 + thigh * .42), .94, .07], [s * (x0 + thigh * .42), .16, .05]], stitchCol, .55, true));
        g.add(seam([[s * (x0 + thigh * .62), .94, .06], [s * (x0 + thigh * .62), .16, .045]], stitchCol, .45, true));
        if (s < 0) {
          const loop = mesh(new THREE.TorusGeometry(.036, .007, 6, 18), detail, false);
          loop.position.set(-(x0 + thigh + .004), .72, .02); loop.rotation.y = Math.PI / 2; loop.scale.y = 1.6; g.add(loop);
        }
      }
      if (knee) {
        const kp = mesh(new THREE.CylinderGeometry(1, 1, 1, 26, 1, true, Math.PI / 2 - 1.05, 2.1), shade);
        kp.position.set(s * x0, .46, 0);
        kp.scale.set(kneeW * 1.035, .18, kneeW * .8);
        g.add(kp);
        [.372, .548].forEach(y => g.add(seam([[s * x0 - kneeW * .78, y, kneeW * .82], [s * x0 + kneeW * .78, y, kneeW * .82]], seamCol, .32, true)));
        [-.04, .04].forEach(dx => {
          const r = mesh(new THREE.SphereGeometry(.007, 9, 7), metalMat, false);
          r.position.set(s * x0 + dx, .56, kneeW * .82); g.add(r);
        });
      }
      g.add(seam([[s * (x0 - ankle * .92), .16, .01], [s * (x0 - kneeW * .92), .5, .012], [s * (x0 - thigh * .92), .9, .01]], seamCol, .3));
      g.add(seam([[s * (x0 - ankle * .6), .142, .058], [s * (x0 + ankle * .6), .142, .058]], seamCol, .26, true));
      if (!jog && !para) g.add(band(ankle * 1.01, ankle * .72, .121, .022, base, 36));
    });

    /* back pockets + hip hardware */
    [-1, 1].forEach(s => {
      const p = slab(.088, .088, .012, .012, shade);
      p.position.set(s * x0, .86, -(thigh * .8) - .004); p.rotation.y = Math.PI; g.add(p);
      g.add(seam([[s * (x0 - .042), .9, -(thigh * .8) - .005], [s * (x0 + .042), .9, -(thigh * .8) - .005]], seamCol, .26));
      g.add(seam([[s * .05, 1.0, .128], [s * .148, .93, .102]], seamCol, .28));
    });
    const patch = decal(light ? "dark" : "silver", "emblem", .085, .085);
    patch.position.set(.105, .9, .128); g.add(patch);
    g.add(seam([[0, 1.02, -.128], [0, .9, -.128]], seamCol, .2));
    return g;
  }

  return { figure, top, bottom, mat: cloth, metal };
})();
