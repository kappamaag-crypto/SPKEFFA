/* Generate the public PTM-only projection from a checkout of Calcul/CalccPTMbezOGZ.
 * node scripts/build_ptm_mini_catalog.cjs /path/to/Calcul/CalccPTMbezOGZ
 * Only pass a trusted checkout. Its geometry functions run locally at build time.
 */
"use strict";
const { execFileSync } = require("node:child_process");
const { readFileSync, writeFileSync } = require("node:fs");
const { resolve, join } = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const dir = resolve(process.argv[2] || "");
const csv = join(dir, "data/EFFA_GOST_catalog_v9.csv");
const js = join(dir, "src/app.js");
const faces = join(dir, "data/ognehimzashita_face_perimeters.json");
const rows = JSON.parse(execFileSync("python3", ["-c",
  "import csv,json,sys; print(json.dumps(list(csv.reader(open(sys.argv[1], encoding='utf-8-sig', newline=''), delimiter=';'))))", csv
], { maxBuffer: 8 * 1024 * 1024, encoding: "utf8" }));
const app = readFileSync(js, "utf8");
const ctx = vm.createContext({ SITE_FACE_SOURCE: JSON.parse(readFileSync(faces, "utf8")).rows });
function section(start, end) {
  const a = app.indexOf(start), b = app.indexOf(end, a + 1);
  assert(a >= 0 && b > a, "Upstream code changed; review its geometry before updating");
  return app.slice(a, b);
}
vm.runInContext(
  "const v = id => id === 'catalogMode' ? 'gost' : selectedProfile[id];\n" +
  "const n = id => selectedProfile[{radiusR:'r',radiusR2:'r2'}[id] || id];\n" +
  section("function perimeterEdges()", "function presetIndexSet(") +
  section("function hasFullDimensions(", "const CATALOG_HEADERS") +
  section("function profileRow(", "let embeddedCatalog=") +
  "const derive = row => {globalThis.selectedProfile = profileRow(row); return { edges:perimeterEdges(), groups:faceGroups(selectedProfile.shape) }; };\n" +
  "Object.assign(globalThis, {profileRow, derive, hasFullDimensions, hasSourcedSelectablePerimeter});", ctx);
const headers = rows.shift();
assert.deepEqual(headers, ["ГОСТ","Тип","Профиль","h","b","tw","tf","t","d","A_cm2","P_mm","kg_m","r_mm","r2_mm","slope","source","quality"]);
const metadata = {
  source: Object.fromEntries([["catalog", csv], ["geometry", js], ["faces", faces]].map(([key, path]) =>
    [key, execFileSync("git", ["hash-object", path], { encoding: "utf8" }).trim()])),
  profileCount: rows.length, standardCount: new Set(rows.map(row => row[0])).size
};
const types = Object.create(null), keyset = new Set(), sides = ["top", "right", "bottom", "left"];
const stats = { auto: 0, reference: 0, manual: 0, radiusGuarded: 0 };
const round = n => Number(n.toFixed(7));
for (const row of rows) {
  const x = ctx.profileRow(row), {shape, gost, name, area, mass} = x;
  const key = JSON.stringify([shape, gost, name]);
  assert(!keyset.has(key) && area > 0 && Number.isFinite(mass) && mass > 0 && ["i","u","angle","rhs","pipe","solid"].includes(shape), key);
  keyset.add(key);
  // Known imports omitted a secondary radius. Do not silently interpret it as zero.
  const ignoredRadius = ["angle","u"].includes(shape) && x.source.includes("mikizol.ru/") && !x.r2;
  let p = null, parts = null, reference = false;
  if (ignoredRadius) stats.radiusGuarded++;
  else if (ctx.hasSourcedSelectablePerimeter(x) || ctx.hasFullDimensions(x)) {
    const sourced = ctx.hasSourcedSelectablePerimeter(x);
    try {
      if (shape === "pipe" && !(x.t * 2 < x.d)) throw new Error("invalid pipe wall");
      const {edges, groups} = ctx.derive(row);
      if (edges?.length && edges.every(e => Number.isFinite(e.len) && e.len > 0)) {
        const total = edges.reduce((a,e) => a + e.len, 0);
        const length = group => groups[group].reduce((a,i) => a + edges[i].len, 0);
        if (!groups || (sides.every(k => length(k) > 0) && Math.abs(total - sides.reduce((a,k) => a + length(k), 0)) < 1e-6)) {
          parts = groups ? sides.map(k => round(length(k))) : [round(total)];
          p = round(sourced ? x.p : total);
          reference = sourced;
          assert(Math.abs(parts.reduce((a,b) => a+b, 0)-p) < .011, key);
        }
      }
    } catch (e) {
      if (e.name === "AssertionError") throw e;
      // Guard from upstream geometry: no clickable perimeter for invalid dimensions/radii.
    }
  }
  if (parts) stats.auto++;
  else if (!ignoredRadius && x.pExplicit) { p = x.p; reference = true; stats.reference++; }
  else stats.manual++;
  const groups = types[shape] ||= Object.create(null);
  (groups[gost] ||= []).push([name, area, p, parts, reference ? 1 : 0, mass]);
}
const order = new Intl.Collator("ru", {numeric: true});
for (const groups of Object.values(types)) for (const list of Object.values(groups)) list.sort((a,b) => order.compare(a[0], b[0]));
writeFileSync(resolve(__dirname, "../data/ptm-mini-catalog.json"), JSON.stringify({...metadata, types})+"\n");
console.log({ ...metadata, ...stats });
