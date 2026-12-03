/* PTM-only manual geometry: parallel flanges and right-angle sections. */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ptmMiniGeometry = api;
})(globalThis, () => {
  "use strict";
  const k = 1 - Math.PI / 4;
  const positive = n => Number.isFinite(n) && n > 0;
  const radius = n => Number.isFinite(n) && n >= 0;
  const sum = values => values.reduce((a,b) => a+b, 0);
  const quotient = (a,p) => {
    const n = a / p;
    return positive(n) ? n : null;
  };

  function pack(area, parts) {
    const full = sum(parts);
    return positive(area) && positive(full) && parts.every(positive) && quotient(area, full)
      ? { area: area / 100, full, parts } : null;
  }

  function polygon(p, radii, groups, voidArea = 0) {
    const n = p.length;
    const edge = p.map(([x,y],i) => Math.hypot(p[(i+1)%n][0]-x,p[(i+1)%n][1]-y));
    let area = -voidArea;
    for (let i=0; i<n; i++) {
      const prev = (i+n-1)%n, next = (i+1)%n;
      const [x,y] = p[i], [nx,ny] = p[next], [px,py] = p[prev];
      if (!radius(radii[i]) || radii[i] >= Math.min(edge[prev],edge[i])
          || radii[i]+radii[next] > edge[i]) return null;
      const turn = Math.sign((x-px)*(ny-y)-(y-py)*(nx-x));
      area += (x*ny-y*nx)/2 - turn*k*radii[i]**2;
    }
    const contour = edge.map((length,i) => length-k*(radii[i]+radii[(i+1)%n]));
    return pack(area, groups.map(part => sum(part.map(i => contour[i]))));
  }

  function dimensions(type, dms) {
    const {h,b,tw,tf,t,d,r,r2} = dms;
    if (type === "solid") return positive(d) ? pack(Math.PI*d*d/4,[Math.PI*d]) : null;
    if (type === "pipe") return positive(d) && positive(t) && 2*t < d
      ? pack(Math.PI*t*(d-t),[Math.PI*d]) : null;
    if (type === "i" || type === "u") {
      if (![h,b,tw,tf].every(positive) || !(h>2*tf && b>tw) || !radius(r)) return null;
      if (type === "u") return polygon(
        [[0,0],[b,0],[b,tf],[tw,tf],[tw,h-tf],[b,h-tf],[b,h],[0,h]],
        [0,0,r2,r,r,r2,0,0], [[0],[1,2,3,4,5],[6],[7]]
      );
      const c=(b-tw)/2;
      return polygon(
        [[0,0],[b,0],[b,tf],[c+tw,tf],[c+tw,h-tf],[b,h-tf],[b,h],[0,h],[0,h-tf],[c,h-tf],[c,tf],[0,tf]],
        [0,0,0,r,r,0,0,0,0,r,r,0], [[0],[1,2,3,4,5],[6],[7,8,9,10,11]]
      );
    }
    if (type === "angle") return [h,b,t].every(positive) && h>t && b>t
      ? polygon([[0,0],[t,0],[t,h-t],[b,h-t],[b,h],[0,h]],
        [0,r2,r,r2,0,0], [[0,2],[1,3],[4],[5]]) : null;
    if (type === "rhs") {
      if (![h,b,t].every(positive) || !(2*t<Math.min(h,b)) || !radius(r)) return null;
      const insideR = Math.max(0,r-t);
      const voidArea=(h-2*t)*(b-2*t)-4*k*insideR**2;
      return polygon([[0,0],[b,0],[b,h],[0,h]],[r,r,r,r],[[0],[1],[2],[3]],voidArea);
    }
    return null;
  }

  function sheet(thickness, planes) {
    return positive(thickness) && (planes === 1 || planes === 2) ? quotient(thickness,planes) : null;
  }

  function custom(area, perimeter) {
    return positive(area) && positive(perimeter) ? quotient(area*100,perimeter) : null;
  }

  // Steel density used by the full calculator: 7850 kg/m³.
  const steelDensity = 7850;
  function paintedSurface(perimeterMm, kgPerMeter) {
    if (!radius(perimeterMm)) return [null, null];
    const perMeter = perimeterMm / 1000;
    const perTonne = positive(kgPerMeter) ? perimeterMm / kgPerMeter : null;
    return [perMeter, Number.isFinite(perTonne) ? perTonne : null];
  }
  function sheetSurface(thicknessMm, widthMm, planes) {
    if (![0,1,2].includes(planes)) return [null, null];
    const linear = positive(widthMm) ? planes * (widthMm / 1000) : (planes ? null : 0);
    const kgPerSquareMeter = thicknessMm * (steelDensity / 1000);
    const perTonne = positive(kgPerSquareMeter) ? 1000 * planes / kgPerSquareMeter : null;
    return [linear, Number.isFinite(perTonne) ? perTonne : null];
  }
  const steelLinearMass = areaCm2 => positive(areaCm2) ? areaCm2 * (steelDensity / 10000) : null;

  return { dimensions, sheet, custom, paintedSurface, sheetSurface, steelLinearMass };
});
