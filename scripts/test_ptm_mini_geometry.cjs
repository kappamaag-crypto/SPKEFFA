const { test } = require("node:test");
const assert = require("node:assert/strict");
const { dimensions, sheet, custom } = require("../js/ptm-mini-geometry.js");
const equal = (value, expected) => assert(Math.abs(value - expected) < 1e-8, value + " != " + expected);
test("sheet uses one or both broad planes, not the narrow edges", () => {
  assert.equal(sheet(10, 2), 5);
  assert.equal(sheet(10, 1), 10);
  assert.equal(sheet(10, 0), null);
  assert.equal(sheet(10, 3), null);
  assert.equal(sheet(-2, 1), null);
});
test("custom section converts cm² to mm²", () => {
  assert.equal(custom(20, 400), 5);
  assert.equal(custom(20, 0), null);
  assert.equal(custom(-20, 400), null);
});
test("planar profiles preserve area and partition the outside outline", () => {
  const cases = [
    ["i", { h:100,b:60,tw:6,tf:8,r:0 }, 1464, 428, 60],
    ["u", { h:100,b:60,tw:6,tf:8,r:0,r2:0 }, 1464, 428, 60],
    ["angle", { h:60,b:40,t:5,r:0,r2:0 }, 475, 200, 40],
    ["rhs", { h:60,b:40,t:5,r:0 }, 900, 200, 40],
  ];
  for (const [type,d,a,p,top] of cases) {
    const g = dimensions(type,d);
    equal(g.area*100,a);
    equal(g.full,p);
    equal(g.parts[0],top);
    equal(g.parts.reduce((sum,n)=>sum+n,0),p);
  }
  const rounded = dimensions("angle", {h:60,b:40,t:5,r:6,r2:2});
  equal(rounded.area*100,475+(1-Math.PI/4)*(36-8));
  equal(rounded.full,200-2*(1-Math.PI/4)*10);
});
test("circular shapes use only the outside circumference", () => {
  const pipe=dimensions("pipe",{d:100,t:5});
  equal(pipe.full,100*Math.PI);
  equal(pipe.area*100,475*Math.PI);
  equal(dimensions("solid",{d:100}).area*100,2500*Math.PI);
});
test("missing, non-finite, zero, and impossible geometry cannot produce a result", () => {
  for (const [type,d] of [
    ["pipe",{d:100,t:50}], ["solid",{d:0}], ["solid",{d:Infinity}],
    ["i",{h:100,b:60,tw:6,tf:8}], ["i",{h:100,b:60,tw:6,tf:8,r:27}],
    ["angle",{h:60,b:40,t:5,r:6,r2:5}], ["rhs",{h:60,b:40,t:21,r:0}],
    ["rhs",{h:60,b:40,t:2,r:22}], ["u",{h:100,b:60,tw:6,tf:8,r:0,r2:-1}]
  ]) assert.equal(dimensions(type,d),null,JSON.stringify(d));
});
test("surface areas use the chosen heated perimeter and linear mass", () => {
  const { paintedSurface, steelLinearMass } = require("../js/ptm-mini-geometry.js");
  const [perM, perT] = paintedSurface(581.122, 25.8);
  equal(perM, .581122);
  equal(perT, 581.122 / 25.8);
  equal(steelLinearMass(20), 15.7);
  assert.deepEqual(paintedSurface(null, 25.8), [null, null]);
  assert.deepEqual(paintedSurface(0, 25.8), [0, 0]);
  assert.deepEqual(paintedSurface(400, null), [0.4, null]);
});
test("sheet surface per tonne does not require the strip width", () => {
  const { sheetSurface } = require("../js/ptm-mini-geometry.js");
  const [perM, perT] = sheetSurface(10, 500, 2);
  equal(perM, 1);
  equal(perT, 2000 / 78.5);
  assert.deepEqual(sheetSurface(10, NaN, 2), [null, perT]);
  assert.deepEqual(sheetSurface(10, 500, 0), [0, 0]);
});
