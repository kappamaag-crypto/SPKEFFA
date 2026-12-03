const { test } = require("node:test");
const assert = require("node:assert/strict");
const catalog = require("../data/ptm-mini-catalog.json");
const rows = Object.entries(catalog.types).flatMap(([type, standards]) =>
  Object.entries(standards).flatMap(([standard, profiles]) =>
    profiles.map(data => [type, standard, ...data])));

test("PTM projection includes the entire upstream snapshot without duplicate keys", () => {
  assert.deepEqual(Object.keys(catalog.types).sort(), ["angle","i","pipe","rhs","solid","u"]);
  assert.equal(rows.length, catalog.profileCount);
  assert.equal(rows.length, 6674);
  assert.equal(new Set(rows.map(row => row[1])).size, catalog.standardCount);
  assert.equal(catalog.standardCount, 22);
  assert.equal(new Set(rows.map(row => JSON.stringify(row.slice(0, 3)))).size, rows.length);
  for (const [type, standard, name, area, p, parts, , mass] of rows) {
    assert(standard && name && Number.isFinite(area) && area > 0);
    assert(Number.isFinite(mass) && mass > 0);
    if (p !== null) assert(Number.isFinite(p) && p > 0);
    if (parts) {
      assert.equal(parts.length, ["solid", "pipe"].includes(type) ? 1 : 4);
      assert(parts.every(n => Number.isFinite(n) && n > 0));
      assert(Math.abs(parts.reduce((a,b) => a+b, 0) - p) < 0.011);
    }
  }
});

test("18М retains its reference faces, and incomplete angle geometry never becomes clickable", () => {
  assert.deepEqual(rows.find(r => r[1] === "ГОСТ 19425-74" && r[2] === "18М").slice(3), [
    32.9, 671.122, [90, 245.561, 90, 245.561], 1, 25.8
  ]);
  assert.equal(rows.find(r => r[1] === "DIN EN 10056-1:1998" && r[2] === "20 x 20 x 3")[5], null);
});
