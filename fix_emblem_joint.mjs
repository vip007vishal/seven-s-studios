import fs from 'node:fs';
const root = 'c:/Users/Vishal/seven-s-studios/';
const svg = fs.readFileSync(root + 'assets/img/brand/emblem-source.original.svg', 'utf8');
const d = svg.match(/<path[^>]*\sd="([^"]+)"/)[1];
const toks = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
const ARGS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
let i = 0, cmd = null, x = 0, y = 0, sx = 0, sy = 0, lastC = null, lastQ = null, segs = [];
const num = () => parseFloat(toks[i++]);
while (i < toks.length) {
  if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
  const rel = cmd === cmd.toLowerCase(), c = cmd.toLowerCase();
  if (c === 'z') { segs.push(['Z']); x = sx; y = sy; lastC = lastQ = null; continue; }
  const a = []; for (let k = 0; k < ARGS[c]; k++) a.push(num());
  const ox = rel ? x : 0, oy = rel ? y : 0;
  if (c === 'm') { x = ox + a[0]; y = oy + a[1]; sx = x; sy = y; segs.push(['M', x, y]); cmd = rel ? 'l' : 'L'; lastC = lastQ = null; }
  else if (c === 'l') { x = ox + a[0]; y = oy + a[1]; segs.push(['L', x, y]); lastC = lastQ = null; }
  else if (c === 'h') { x = ox + a[0]; segs.push(['L', x, y]); lastC = lastQ = null; }
  else if (c === 'v') { y = oy + a[0]; segs.push(['L', x, y]); lastC = lastQ = null; }
  else if (c === 'c') { const s = ['C', ox + a[0], oy + a[1], ox + a[2], oy + a[3], ox + a[4], oy + a[5]]; segs.push(s); lastC = [s[3], s[4]]; lastQ = null; x = s[5]; y = s[6]; }
  else if (c === 's') { const c1 = lastC ? [2 * x - lastC[0], 2 * y - lastC[1]] : [x, y]; const s = ['C', c1[0], c1[1], ox + a[0], oy + a[1], ox + a[2], oy + a[3]]; segs.push(s); lastC = [s[3], s[4]]; lastQ = null; x = s[5]; y = s[6]; }
  else if (c === 'q') { const s = ['Q', ox + a[0], oy + a[1], ox + a[2], oy + a[3]]; segs.push(s); lastQ = [s[1], s[2]]; lastC = null; x = s[3]; y = s[4]; }
  else if (c === 't') { const c1 = lastQ ? [2 * x - lastQ[0], 2 * y - lastQ[1]] : [x, y]; const s = ['Q', c1[0], c1[1], ox + a[0], oy + a[1]]; segs.push(s); lastQ = [s[1], s[2]]; lastC = null; x = s[3]; y = s[4]; }
  else throw new Error('unsupported ' + cmd);
}
const counts = {}; segs.forEach(s => counts[s[0]] = (counts[s[0]] || 0) + 1);
// exact bounds via sampling each curve densely
let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, cx = 0, cy = 0;
const upd = (px, py) => { minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py); };
for (const s of segs) {
  if (s[0] === 'M' || s[0] === 'L') { upd(s[1], s[2]); cx = s[s.length - 2]; cy = s[s.length - 1]; continue; }
  if (s[0] === 'Z') continue;
  for (let t = 0; t <= 1; t += 0.05) {
    const u = 1 - t;
    if (s[0] === 'Q') upd(u * u * cx + 2 * u * t * s[1] + t * t * s[3], u * u * cy + 2 * u * t * s[2] + t * t * s[4]);
    else upd(u ** 3 * cx + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t ** 3 * s[5], u ** 3 * cy + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t ** 3 * s[6]);
  }
  cx = s[s.length - 2]; cy = s[s.length - 1];
}
console.log('segments', segs.length, counts, 'bbox', minX, minY, maxX, maxY, 'w', maxX - minX, 'h', maxY - minY);
// normalise exactly as the previous emblem: longest side = 1000, centred at 500,500
const sc = 1000 / Math.max(maxX - minX, maxY - minY), mx = (minX + maxX) / 2, my = (minY + maxY) / 2;
const f = n => +(((n)).toFixed(3));
const nx = v => f((v - mx) * sc + 500), ny = v => f((v - my) * sc + 500);
const out = segs.map(s => s[0] === 'Z' ? ['Z'] : [s[0], ...s.slice(1).map((v, k) => (k % 2 === 0 ? nx(v) : ny(v)))]);

/* One-off, local correction of the authoritative artwork.
   The upper arm's inner corner (C ... 764.453 303.828 -> Q 766.625 294.208 767.961 285.523) is a ~102 degree cusp: two
   tangents that do not meet. The three tiny segments around it are replaced by one cubic whose end tangents are exactly the
   neighbouring tangents (G1), so the inner contour flows round the turn. Every other segment is copied through unchanged.
   Reads emblem-source.original.svg (the untouched Illustrator export) and writes the corrected emblem-source.svg;
   then run gen_emblem.mjs to rebuild the dependent assets. */
const k = out.findIndex(s => s[0] === 'C' && Math.abs(s[5] - 764.453) < 0.01 && Math.abs(s[6] - 303.828) < 0.01);
if (k < 0 || out[k + 1][0] !== 'Q') throw new Error('corner not found');
// The sharp start of the upper arm (the cusp at k) is kept exactly as drawn. Only the inner curve that follows it is rounded:
// segments k+2 .. k+1+N are replaced by ONE cubic that leaves the end of segment k+1 and joins segment k+1+N with the
// same tangents on both ends (G1), with handles measured to the point where those tangents meet.
const N = +(process.env.N || 12), H = +(process.env.H || 0.5523);   // 0.5523 = circular quarter arc; larger = fuller
const a = out[k + 1], b = out[k + 1 + N];
const P0 = [a[a.length - 2], a[a.length - 1]], P3 = [b[b.length - 2], b[b.length - 1]];
const unit = v => { const l = Math.hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; };
const t0 = unit([P0[0] - a[a.length - 4], P0[1] - a[a.length - 3]]), t3 = unit([P3[0] - b[b.length - 4], P3[1] - b[b.length - 3]]);
const det = t0[0] * t3[1] - t0[1] * t3[0], dx = P3[0] - P0[0], dy = P3[1] - P0[1];
const sA = (dx * t3[1] - dy * t3[0]) / det, uB = (t0[0] * dy - t0[1] * dx) / det;
console.log('tangent-meet distances', sA.toFixed(1), uB.toFixed(1), 'end angle', (Math.atan2(t3[1], t3[0]) * 180 / Math.PI).toFixed(0));
if (sA <= 0 || uB <= 0) throw new Error('tangents do not meet ahead; change N');
const c1 = [P0[0] + t0[0] * sA * H, P0[1] + t0[1] * sA * H], c2 = [P3[0] - t3[0] * uB * H, P3[1] - t3[1] * uB * H];
{ let minR = 1e9; for (let t = 0.01; t < 1; t += 0.01) { const u = 1 - t, d1 = i => 3*u*u*(c1[i]-P0[i]) + 6*u*t*(c2[i]-c1[i]) + 3*t*t*(P3[i]-c2[i]), d2 = i => 6*u*(c2[i]-2*c1[i]+P0[i]) + 6*t*(P3[i]-2*c2[i]+c1[i]); minR = Math.min(minR, Math.hypot(d1(0), d1(1))**3 / Math.abs(d1(0)*d2(1) - d1(1)*d2(0))); } console.log('min radius', minR.toFixed(1)); }
out.splice(k + 2, N, ['C', c1[0], c1[1], c2[0], c2[1], P3[0], P3[1]].map((v, i) => i ? f(v) : v));
const ux = v => f((v - 500) / sc + mx), uy = v => f((v - 500) / sc + my);
const sd = out.map(s => s[0] === 'Z' ? 'Z' : s[0] + s.slice(1).map((v, i) => i % 2 === 0 ? ux(v) : uy(v)).join(' ')).join('');
const NL = String.fromCharCode(10);
fs.writeFileSync(root + 'assets/img/brand/emblem-source.svg', ['<?xml version="1.0" encoding="UTF-8"?>', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2160 2160">',
  '  <!-- corrected from emblem-source.original.svg by fix_emblem_joint.mjs: one tangent-continuous fillet on the upper inner corner -->',
  '  <path fill="#231f20" d="' + sd + '"/>', '</svg>', ''].join(NL));
console.log('source corrected; segments', out.length);
