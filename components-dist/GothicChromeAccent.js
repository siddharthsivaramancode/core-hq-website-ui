import React from "react";
const ALL = ["tl", "tr", "bl", "br"];
export function GothicChromeAccent({ corners = "all", className }) {
    const list = corners === "all" ? ALL : corners;
    const uid = React.useId().replace(/:/g, "");
    return (React.createElement("div", { className: `gca${className ? ` ${className}` : ""}`, "aria-hidden": "true" }, list.map(corner => {
        const g = `gca-${uid}-${corner}`;
        return (React.createElement("svg", { key: corner, className: `gca-corner ${corner}`, viewBox: "0 0 100 100", fill: "none", shapeRendering: "geometricPrecision" },
            React.createElement("defs", null,
                React.createElement("linearGradient", { id: g, x1: "0", y1: "0", x2: "1", y2: "1" },
                    React.createElement("stop", { offset: "0", stopColor: "#FFFFFF" }),
                    React.createElement("stop", { offset: ".34", stopColor: "#D4D4D8" }),
                    React.createElement("stop", { offset: ".62", stopColor: "#71717A" }),
                    React.createElement("stop", { offset: ".84", stopColor: "#27272A" }),
                    React.createElement("stop", { offset: "1", stopColor: "#D4D4D8", stopOpacity: ".85" })),
                React.createElement("linearGradient", { id: `${g}-hl`, x1: "0", y1: "0", x2: "0", y2: "1" },
                    React.createElement("stop", { offset: "0", stopColor: "#FFFFFF", stopOpacity: ".95" }),
                    React.createElement("stop", { offset: "1", stopColor: "#FFFFFF", stopOpacity: "0" }))),
            React.createElement("path", { d: "M1 99V22Q1 1 22 1H99", stroke: `url(#${g})`, strokeWidth: "2.6" }),
            React.createElement("path", { d: "M8 99V26Q8 8 26 8H99", stroke: `url(#${g})`, strokeWidth: "1", opacity: ".65" }),
            React.createElement("path", { d: "M2 96V22Q2 2 22 2H96", stroke: `url(#${g}-hl)`, strokeWidth: ".7" }),
            React.createElement("path", { d: "M26 74V35Q26 25 36 25H74", stroke: `url(#${g})`, strokeWidth: "1.8" }),
            React.createElement("path", { d: "M52 25Q66 28 71 41Q66 55 52 57", stroke: `url(#${g})`, strokeWidth: "1.1", opacity: ".8" }),
            React.createElement("path", { d: "M26 52Q28 66 41 71Q55 66 57 52", stroke: `url(#${g})`, strokeWidth: "1.1", opacity: ".8" }),
            React.createElement("path", { d: "M17 49Q17 17 49 17", stroke: `url(#${g})`, strokeWidth: ".8", opacity: ".55" }),
            React.createElement("path", { d: "M37 27Q31 43 40 54Q49 43 44 27Q40 36 37 27Z", fill: `url(#${g})`, opacity: ".75" }),
            React.createElement("path", { d: "M27 37Q43 31 54 40Q43 49 27 44Q36 40 27 37Z", fill: `url(#${g})`, opacity: ".75" }),
            React.createElement("path", { d: "M26 10L29.6 22.4L42 26L29.6 29.6L26 42L22.4 29.6L10 26L22.4 22.4Z", fill: `url(#${g})` }),
            React.createElement("circle", { cx: "26", cy: "26", r: "2", fill: "#050507" }),
            React.createElement("circle", { cx: "26", cy: "26", r: ".9", fill: `url(#${g}-hl)` }),
            React.createElement("circle", { cx: "41", cy: "41", r: "1.8", fill: `url(#${g})` }),
            React.createElement("circle", { cx: "57", cy: "26", r: "1.4", fill: `url(#${g})`, opacity: ".85" }),
            React.createElement("circle", { cx: "26", cy: "57", r: "1.4", fill: `url(#${g})`, opacity: ".85" })));
    })));
}
/** A sharp, symmetric divider: two tapered blades meeting a dagger-star. */
export function DaggerStarDivider({ className, variant = "blade" }) {
    const id = `dsd-${React.useId().replace(/:/g, "")}`;
    const links = Array.from({ length: 12 }, (_, i) => i);
    return (React.createElement("div", { className: `dagger-divider${className ? ` ${className}` : ""}`, "aria-hidden": "true" },
        React.createElement("svg", { viewBox: "0 0 280 24", preserveAspectRatio: "none" },
            React.createElement("defs", null,
                React.createElement("linearGradient", { id: id, x1: "0", y1: "0", x2: "1", y2: "0" },
                    React.createElement("stop", { offset: "0", stopColor: "#27272A", stopOpacity: "0" }),
                    React.createElement("stop", { offset: ".18", stopColor: "#71717A", stopOpacity: ".8" }),
                    React.createElement("stop", { offset: ".44", stopColor: "#D4D4D8" }),
                    React.createElement("stop", { offset: ".5", stopColor: "#FFFFFF" }),
                    React.createElement("stop", { offset: ".56", stopColor: "#D4D4D8" }),
                    React.createElement("stop", { offset: ".82", stopColor: "#71717A", stopOpacity: ".8" }),
                    React.createElement("stop", { offset: "1", stopColor: "#27272A", stopOpacity: "0" }))),
            React.createElement("path", { d: "M0 12H124M156 12H280", stroke: `url(#${id})`, strokeWidth: "1" }),
            variant === "chain" && (React.createElement("g", { stroke: `url(#${id})`, strokeWidth: "1.4", fill: "none" },
                links.map(i => {
                    const x = 10 + i * 8.8;
                    return (React.createElement("g", { key: i },
                        React.createElement("ellipse", { cx: x, cy: "12", rx: "4.1", ry: "3.1" }),
                        React.createElement("ellipse", { cx: x + 4.7, cy: "12", rx: "4.1", ry: "3.1", opacity: ".7" })));
                }),
                links.map(i => {
                    const x = 170 + i * 8.8;
                    return (React.createElement("g", { key: `r${i}` },
                        React.createElement("ellipse", { cx: x, cy: "12", rx: "4.1", ry: "3.1" }),
                        React.createElement("ellipse", { cx: x + 4.7, cy: "12", rx: "4.1", ry: "3.1", opacity: ".7" })));
                }))),
            React.createElement("path", { d: "M124 12L138 10.4V13.6Z", fill: `url(#${id})` }),
            React.createElement("path", { d: "M156 12L142 10.4V13.6Z", fill: `url(#${id})` }),
            React.createElement("path", { d: "M140 1L143.4 8.6L151 12L143.4 15.4L140 23L136.6 15.4L129 12L136.6 8.6Z", fill: `url(#${id})` }),
            React.createElement("circle", { cx: "140", cy: "12", r: "1.5", fill: "#050507" }))));
}
