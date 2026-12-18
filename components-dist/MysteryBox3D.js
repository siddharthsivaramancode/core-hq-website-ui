import React from "react";
const MB_SCALE = { S: 0.84, M: 1, L: 1.14 };
const MB_LIGHT = -32;
function mbShade(yaw, faceDeg) {
    const a = ((yaw + faceDeg - MB_LIGHT) * Math.PI) / 180;
    return 0.42 + 0.66 * Math.max(0, Math.cos(a));
}
function MbStar({ size = 46, id }) {
    return (React.createElement("svg", { viewBox: "-50 -50 100 100", width: size, height: size, "aria-hidden": "true", className: "mb-star" },
        React.createElement("defs", null,
            React.createElement("linearGradient", { id: id, x1: "0", y1: "0", x2: "1", y2: "1" },
                React.createElement("stop", { offset: "0", stopColor: "#ffffff" }),
                React.createElement("stop", { offset: ".38", stopColor: "#c9ced8" }),
                React.createElement("stop", { offset: ".6", stopColor: "#5d626c" }),
                React.createElement("stop", { offset: ".82", stopColor: "#f2f4f8" }),
                React.createElement("stop", { offset: "1", stopColor: "#8b909a" }))),
        React.createElement("circle", { r: "44", fill: "none", stroke: `url(#${id})`, strokeWidth: "2" }),
        React.createElement("circle", { r: "36", fill: "none", stroke: `url(#${id})`, strokeWidth: ".8", strokeDasharray: "2 3" }),
        React.createElement("path", { d: "M0 -40L7 -7L40 0L7 7L0 40L-7 7L-40 0L-7 -7Z", fill: `url(#${id})`, stroke: "#0a0a0d", strokeWidth: ".8" }),
        React.createElement("circle", { r: "5", fill: "#0a0a0d", stroke: `url(#${id})`, strokeWidth: "1.4" })));
}
function Cuboid({ w, h, d, yaw, className, style, faces, faceClass = {} }) {
    const spec = [
        { n: "front", fw: w, fh: h, t: `translateZ(${d / 2}px)`, deg: 0 },
        { n: "back", fw: w, fh: h, t: `rotateY(180deg) translateZ(${d / 2}px)`, deg: 180 },
        { n: "right", fw: d, fh: h, t: `rotateY(90deg) translateZ(${w / 2}px)`, deg: 90 },
        { n: "left", fw: d, fh: h, t: `rotateY(-90deg) translateZ(${w / 2}px)`, deg: -90 },
        { n: "top", fw: w, fh: d, t: `rotateX(90deg) translateZ(${h / 2}px)`, deg: null },
        { n: "bottom", fw: w, fh: d, t: `rotateX(-90deg) translateZ(${h / 2}px)`, deg: null }
    ];
    return (React.createElement("div", { className: `mb-cub${className ? ` ${className}` : ""}`, style: { width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2, ...style } }, spec.map(f => {
        const light = f.deg === null ? (f.n === "top" ? 1.12 : 0.28) : mbShade(yaw, f.deg);
        return (React.createElement("div", { key: f.n, className: `mb-face mb-${f.n}${faceClass[f.n] ? ` ${faceClass[f.n]}` : ""}`, style: { width: f.fw, height: f.fh, left: (w - f.fw) / 2, top: (h - f.fh) / 2, transform: f.t, ["--mb-l"]: light.toFixed(3) } }, faces[f.n]));
    })));
}
export function MysteryBox3D({ size, remaining, countdown, openKey = 0, reducedMotion = false }) {
    const uid = React.useId().replace(/:/g, "");
    const st = React.useRef({ yaw: -28, pitch: -20, vel: 0, dragging: false, lastX: 0, lastY: 0, lastT: 0, idle: 0, bob: 0 });
    const [, force] = React.useReducer((n) => (n + 1) % 1e9, 0);
    const [open, setOpen] = React.useState(false);
    const soldOut = remaining <= 0;
    React.useEffect(() => {
        let raf = 0, last = performance.now();
        const tick = (now) => {
            const dt = Math.min(48, now - last) / 16.667;
            last = now;
            const s = st.current;
            if (!s.dragging && !reducedMotion) {
                if (Math.abs(s.vel) > 0.02) {
                    s.yaw += s.vel * dt;
                    s.vel *= Math.pow(0.95, dt);
                }
                else {
                    s.vel = 0;
                    s.idle += dt;
                    if (s.idle > 70)
                        s.yaw += 0.28 * dt;
                }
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
        if (!openKey)
            return;
        setOpen(true);
        const s = st.current;
        const k = Math.round((s.yaw + 20) / 360);
        s.yaw = -20 + 360 * k;
        s.vel = 0;
        s.idle = 0;
        const t = window.setTimeout(() => setOpen(false), 2400);
        return () => window.clearTimeout(t);
    }, [openKey]);
    const down = (e) => {
        const s = st.current;
        s.dragging = true;
        s.vel = 0;
        s.idle = 0;
        s.lastX = e.clientX;
        s.lastY = e.clientY;
        s.lastT = performance.now();
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        }
        catch (err) { /* ignore */ }
    };
    const move = (e) => {
        const s = st.current;
        if (!s.dragging)
            return;
        const now = performance.now();
        const dx = (e.clientX - s.lastX) * 0.6, dy = (e.clientY - s.lastY) * 0.3;
        const frames = Math.max(0.5, (now - s.lastT) / 16.667);
        s.yaw += dx;
        s.pitch = Math.max(-42, Math.min(-4, s.pitch - dy));
        s.vel = s.vel * 0.4 + (dx / frames) * 0.6;
        s.lastX = e.clientX;
        s.lastY = e.clientY;
        s.lastT = now;
    };
    const up = (e) => {
        const s = st.current;
        if (!s.dragging)
            return;
        s.dragging = false;
        if (performance.now() - s.lastT > 90)
            s.vel = 0;
        s.vel = Math.max(-16, Math.min(16, s.vel));
        try {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
        catch (err) { /* ignore */ }
    };
    const onKey = (e) => {
        if (e.key === "ArrowLeft") {
            e.preventDefault();
            st.current.vel = -6;
        }
        if (e.key === "ArrowRight") {
            e.preventDefault();
            st.current.vel = 6;
        }
    };
    const { yaw, pitch, bob } = st.current;
    const W = 170, BH = 132, D = 170, LW = 178, LH = 32, LD = 178;
    const float = reducedMotion ? 0 : Math.sin(bob) * 5;
    const scale = MB_SCALE[size];
    const az = ((Math.round(yaw) % 360) + 360) % 360;
    const strapV = React.createElement("i", { className: "mb-strap v", "aria-hidden": "true" });
    const rivets = React.createElement("span", { className: "mb-rivets", "aria-hidden": "true" },
        React.createElement("i", null),
        React.createElement("i", null),
        React.createElement("i", null),
        React.createElement("i", null));
    const body = (React.createElement(Cuboid, { w: W, h: BH, d: D, yaw: yaw, className: "mb-body", style: { transform: `translateY(${LH / 2}px)` }, faceClass: { top: "mb-inside" }, faces: {
            front: React.createElement(React.Fragment, null,
                rivets,
                strapV,
                React.createElement("div", { className: "mb-front-plate" },
                    React.createElement("span", { className: "mb-k" }, "MYSTERY LOT // DROP XIV"),
                    React.createElement("b", { className: "mb-size" }, size),
                    React.createElement("span", { className: "mb-k" }, soldOut ? "SIZE RUN EXHAUSTED" : `${String(remaining).padStart(2, "0")} SEALED IN SIZE ${size}`)),
                React.createElement("div", { className: "mb-lock", "aria-hidden": "true" },
                    React.createElement("svg", { viewBox: "0 0 40 46", width: "30", height: "35" },
                        React.createElement("path", { d: "M10 20V13a10 10 0 0 1 20 0v7", fill: "none", stroke: `url(#mbl-${uid})`, strokeWidth: "4", strokeLinecap: "round" }),
                        React.createElement("defs", null,
                            React.createElement("linearGradient", { id: `mbl-${uid}`, x1: "0", y1: "0", x2: "1", y2: "1" },
                                React.createElement("stop", { offset: "0", stopColor: "#fff" }),
                                React.createElement("stop", { offset: ".5", stopColor: "#8b909a" }),
                                React.createElement("stop", { offset: "1", stopColor: "#e9edf3" }))),
                        React.createElement("rect", { x: "4", y: "19", width: "32", height: "25", rx: "4", fill: `url(#mbl-${uid})`, stroke: "#0a0a0d", strokeWidth: "1" }),
                        React.createElement("circle", { cx: "20", cy: "29", r: "3.4", fill: "#0a0a0d" }),
                        React.createElement("path", { d: "M20 31v7", stroke: "#0a0a0d", strokeWidth: "2.4", strokeLinecap: "round" })),
                    React.createElement("span", null, countdown))),
            back: React.createElement(React.Fragment, null,
                rivets,
                strapV,
                React.createElement("div", { className: "mb-back-plate" },
                    React.createElement("span", { className: "mb-k" }, "CORE // VAULT"),
                    React.createElement("div", { className: "mb-barcode" }),
                    React.createElement("span", { className: "mb-k" }, "LOT ?? // NO PREVIEW // NO RETURNS"))),
            right: React.createElement(React.Fragment, null,
                rivets,
                React.createElement("div", { className: "mb-side-txt" }, "SEALED // FRI 16:00")),
            left: React.createElement(React.Fragment, null,
                rivets,
                React.createElement("div", { className: "mb-side-txt" }, "SIZE-POOLED STOCK")),
            top: React.createElement("div", { className: "mb-glow-core" },
                React.createElement("span", null, "?")),
            bottom: null
        } }));
    const lid = (React.createElement("div", { className: `mb-lid-hinge${open ? " open" : ""}`, style: { width: LW, height: LH, marginLeft: -LW / 2, marginTop: -LH / 2, transform: `translateY(${-BH / 2}px) rotateX(${open ? 112 : 0}deg)`, transformOrigin: `50% 100% ${-LD / 2}px` } },
        React.createElement(Cuboid, { w: LW, h: LH, d: LD, yaw: yaw, className: "mb-lid", style: { left: "50%", top: "50%" }, faces: {
                front: React.createElement("div", { className: "mb-lid-band" },
                    React.createElement("span", null, "DO NOT OPEN BEFORE 4:00 PM")),
                back: React.createElement("div", { className: "mb-lid-band" }),
                left: React.createElement("div", { className: "mb-lid-band" }),
                right: React.createElement("div", { className: "mb-lid-band" }),
                top: React.createElement("div", { className: "mb-lid-top" },
                    React.createElement(MbStar, { size: 86, id: `mbs-${uid}` }),
                    React.createElement("i", { className: "mb-strap h" }),
                    React.createElement("i", { className: "mb-strap v" })),
                bottom: null
            } })));
    return (React.createElement("div", { className: `mb-scene${soldOut ? " sold" : ""}${open ? " revealing" : ""}`, tabIndex: 0, onKeyDown: onKey, onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, role: "img", "aria-label": `3D sealed mystery crate, size ${size}, ${remaining} remaining. Drag to inspect.` },
        React.createElement("div", { className: "mb-floor", style: { transform: `translate(-50%, -50%) rotateX(78deg) rotateZ(${-yaw}deg)` }, "aria-hidden": "true" },
            React.createElement("svg", { viewBox: "-100 -100 200 200" },
                React.createElement("circle", { r: "96", fill: "none", stroke: "#d9dce3", strokeOpacity: ".18", strokeWidth: ".5" }),
                React.createElement("circle", { r: "78", fill: "none", stroke: "#d9dce3", strokeOpacity: ".55", strokeWidth: ".7" }),
                React.createElement("circle", { r: "60", fill: "none", stroke: "#ffffff", strokeOpacity: ".8", strokeWidth: "1" }),
                React.createElement("circle", { r: "60", fill: "none", stroke: "#e9eef8", strokeOpacity: ".18", strokeWidth: "6" }),
                Array.from({ length: 36 }, (_, i) => {
                    const a = (i * 10 * Math.PI) / 180, r1 = i % 9 === 0 ? 66 : 72;
                    return React.createElement("line", { key: i, x1: Math.sin(a) * r1, y1: Math.cos(a) * r1, x2: Math.sin(a) * 78, y2: Math.cos(a) * 78, stroke: "#d9dce3", strokeOpacity: i % 9 === 0 ? 0.9 : 0.4, strokeWidth: ".6" });
                }))),
        React.createElement("div", { className: "mb-shadow", style: { transform: `translate(-50%, -50%) scale(${(1 - float / 60) * scale})` }, "aria-hidden": "true" }),
        React.createElement("div", { className: "mb-beam", "aria-hidden": "true" }),
        React.createElement("div", { className: "mb-rig", style: { transform: `translateY(${-14 + float}px) rotateX(${pitch}deg) rotateY(${yaw}deg) scale3d(${scale}, ${scale}, ${scale})` } },
            body,
            lid),
        soldOut && React.createElement("div", { className: "mb-sold-stamp" },
            "SOLD OUT // SIZE ",
            size),
        React.createElement("div", { className: "mb-az" },
            "AZ // ",
            String(az).padStart(3, "0"),
            "\u00B0")));
}
