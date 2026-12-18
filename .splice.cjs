const fs = require("fs");
let idx = fs.readFileSync("index.html", "utf8");
const m3d = fs.readFileSync(".m3d-new.js", "utf8").trim();
const feat = fs.readFileSync(".features.js", "utf8").trim();
const css = fs.readFileSync(".features.css", "utf8").trim();

const m3dRe = /const M3D = \(\(\) => \{[\s\S]*?\n\}\)\(\);/;
if (!m3dRe.test(idx)) throw new Error("M3D block not found");
idx = idx.replace(m3dRe, m3d);

const feedAnchor = "function FeedCard({ set, i, h, total }) {";
if (!idx.includes(feedAnchor)) throw new Error("FeedCard anchor not found");
idx = idx.replace(feedAnchor, feat + "\n\n" + feedAnchor);

const styleCount = (idx.match(/<\/style>/g) || []).length;
if (styleCount !== 1) throw new Error("expected 1 style close, got " + styleCount);
idx = idx.replace("</style>", css + "\n</style>");

fs.writeFileSync("index.html", idx);
fs.writeFileSync(".check.mjs", idx.slice(idx.indexOf('<script type="module">') + '<script type="module">'.length, idx.indexOf("</script>", idx.indexOf('<script type="module">'))));
console.log("spliced", idx.length, "bytes; module", fs.statSync(".check.mjs").size, "bytes");
