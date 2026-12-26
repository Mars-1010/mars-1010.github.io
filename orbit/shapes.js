// Ten point clouds, one per project. Every cloud stands on y = 0 and fits
// roughly inside x ±1.7, y 0–2.4, z ±1.4, so they can morph into each other.
import { createGeyuan } from '../heritage-models.js';
import { facilities, australia, cave } from './data.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

const CREAM = [.95, .88, .76], EMBER = [1, .48, .2], TEAL = [.34, .66, .72], DEEP = [.12, .22, .36],
  ROSE = [1, .56, .62], WHITE = [.95, .96, 1], VIOLET = [.6, .5, .95], GOLD = [1, .73, .27];

function generator(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

class Cloud {
  constructor(seed = 7) { this.d = []; this.rnd = generator(seed); }
  add(x, y, z, c, k = 1) { this.d.push(x, y, z, c[0] * k, c[1] * k, c[2] * k); }
  line(a, b, c, step = .02, k = 1) {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step));
    for (let i = 0; i <= n; i++) { const t = i / n; this.add(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), c, k); }
  }
  frame(x0, y0, x1, y1, z, c, step, k) {
    this.line([x0, y0, z], [x1, y0, z], c, step, k); this.line([x1, y0, z], [x1, y1, z], c, step, k);
    this.line([x1, y1, z], [x0, y1, z], c, step, k); this.line([x0, y1, z], [x0, y0, z], c, step, k);
  }
  box(x0, y0, z0, x1, y1, z1, c, step, k) {
    this.frame(x0, y0, x1, y1, z0, c, step, k); this.frame(x0, y0, x1, y1, z1, c, step, k);
    for (const x of [x0, x1]) for (const y of [y0, y1]) this.line([x, y, z0], [x, y, z1], c, step, k);
  }
  // Resample to exactly n points in a stable random order.
  finish(n) {
    const count = this.d.length / 6, order = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const p = new Float32Array(n * 3), c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const o = order[i % count] * 6;
      for (let k = 0; k < 3; k++) { p[i * 3 + k] = this.d[o + k]; c[i * 3 + k] = this.d[o + 3 + k]; }
    }
    return { p, c };
  }
}

// 01 — the projected cave, lifted off its own photograph by brightness.
function caveScan() {
  const q = new Cloud(11), raw = atob(cave.rgb), { w, h } = cave;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, r = raw.charCodeAt(i) / 255, g = raw.charCodeAt(i + 1) / 255, b = raw.charCodeAt(i + 2) / 255;
    const l = r * .3 + g * .55 + b * .3;
    if (l < .05 && (x + y) % 3) continue;
    const u = x / (w - 1) * 2 - 1, v = 1 - y / (h - 1);
    // The walls close around the viewer and the floor comes forward.
    const depth = Math.pow(Math.abs(u), 2) * 1.25 + Math.pow(clamp(.32 - v) / .32, 1.4) * .9 + l * .42 - .8;
    q.add(u * 1.95, v * 1.9 + .05, depth, [r * r * 1.7 + .02, g * g * 1.7 + .03, b * b * 1.8 + .06]);
  }
  return q;
}

// 02 — sampled from the surfaces of the Wenshu Hall model.
function hall(T, seed = 5) {
  const q = new Cloud(seed), model = createGeyuan(T);
  model.updateMatrixWorld(true);
  const tint = { base: [.5, .55, .62], walls: [.86, .2, .13], frame: [.95, .3, .16], brackets: [1, .66, .28], roof: [.78, .84, .95] };
  const tris = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3(), e = new T.Vector3(), m = new T.Matrix4();
  let total = 0;
  model.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    let key = null;
    for (let up = o; up && !key; up = up.parent) {
      const tag = `${up.name || ''} ${up.userData?.part || ''} ${up.userData?.layer || ''}`.toLowerCase();
      key = Object.keys(tint).find(k => tag.includes(k)) || (tag.includes('dougong') ? 'brackets' : tag.includes('timber') ? 'frame' : tag.includes('platform') ? 'base' : null);
    }
    const pos = o.geometry.attributes.position, index = o.geometry.index, count = index ? index.count : pos.count;
    for (let inst = 0; inst < (o.isInstancedMesh ? o.count : 1); inst++) {
      if (o.isInstancedMesh) { o.getMatrixAt(inst, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
      for (let i = 0; i < count; i += 3) {
        const at = k => index ? index.getX(i + k) : i + k;
        a.fromBufferAttribute(pos, at(0)).applyMatrix4(m); b.fromBufferAttribute(pos, at(1)).applyMatrix4(m); c.fromBufferAttribute(pos, at(2)).applyMatrix4(m);
        n.subVectors(b, a).cross(e.subVectors(c, a));
        const area = n.length() / 2;
        if (area < 1e-6) continue;
        n.normalize();
        // Only the outside of the building is sampled.
        const mx = (a.x + b.x + c.x) / 3, my = (a.y + b.y + c.y) / 3, mz = (a.z + b.z + c.z) / 3;
        const shell = key === 'roof' ? n.y > -.2 || Math.abs(mx) > 6.4 || Math.abs(mz) > 6 : (Math.abs(mx) > 5.1 && n.x * mx > -.2) || (Math.abs(mz) > 4.9 && n.z * mz > -.2) || (key === 'base' && n.y > .5);
        if (!shell || (key === 'frame' && my > 4.2)) continue;
        // Roof and brackets carry the silhouette, so they get more points.
        const weight = area * ({ brackets: 2.2, roof: 2, base: .3, walls: .9, frame: 1.4 }[key] || 1);
        total += weight;
        tris.push([total, a.toArray(), b.toArray(), c.toArray(), n.toArray(), tint[key] || CREAM, key]);
      }
    }
  });
  const S = .262, grid = .062;
  const snap = v => Math.round(v / grid) * grid;
  for (let i = 0; i < 46000; i++) {
    const pick = q.rnd() * total;
    let lo = 0, hi = tris.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tris[mid][0] < pick) lo = mid + 1; else hi = mid; }
    const [, A, B, C, N, col, key] = tris[lo];
    let u = q.rnd(), v = q.rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const x = A[0] + (B[0] - A[0]) * u + (C[0] - A[0]) * v, y = A[1] + (B[1] - A[1]) * u + (C[1] - A[1]) * v, z = A[2] + (B[2] - A[2]) * u + (C[2] - A[2]) * v;
    const light = Math.abs(N[0] * -.35 + N[1] * .6 + N[2] * .7);
    const lift = key === 'roof' ? .1 + light * light * 1.15 : .2 + light * .95;
    q.add(snap(x) * S, y * S, snap(z) * S, col, lift);
  }
  return q;
}

// 03 — two ships: the player, and the fellow holding formation beside it.
const SHIP = ['....#....', '....#....', '...###...', '...#o#...', '...###...', '#..###..#', '#.#####.#', '#########', '###.#.###', '##..x..##', '#...x...#'];
const BUG = ['#.....#', '.#.#.#.', '..###..', '.#o#o#.', '#######', '#.###.#', '..#.#..'];
function sprite(q, rows, cx, cy, cz, px, palette, layers = 3) {
  const w = rows[0].length, h = rows.length, sub = px > .05 ? 4 : 2;
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    const colour = palette[ch] || palette['#'];
    for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) for (let l = 0; l < layers; l++)
      q.add(cx + (i - w / 2 + (a + .5) / sub) * px, cy + (h / 2 - j - (b + .5) / sub) * px, cz + (l - layers / 2) * px * .55, colour, l === layers - 1 ? 1 : .4);
  }));
}
function game() {
  const q = new Cloud(17);
  sprite(q, SHIP, -.62, .72, .35, .098, { '#': WHITE, o: [.35, .7, 1], x: EMBER }, 6);
  sprite(q, SHIP, .7, .56, .1, .098, { '#': [.25, .85, .62], o: GOLD, x: EMBER }, 6);
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 260; i++) { const a = i / 260 * TAU; q.add(.7 + Math.cos(a) * (.76 + ring * .03), .56 + Math.sin(a) * (.76 + ring * .03), .1, TEAL, .9 - ring * .25); }
  for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) sprite(q, BUG, -1.5 + i * .5 + (r % 2) * .12, 2.25 - r * .3, -.3 - r * .15, .034, { '#': r ? GOLD : ROSE, o: WHITE }, 3);
  for (let i = 0; i < 5; i++) { q.line([-.62, 1.34 + i * .16, .3], [-.62, 1.41 + i * .16, .3], [.6, .85, 1], .01, 1.6); q.line([.7, 1.4 + i * .16, .1], [.78 + i * .02, 1.47 + i * .16, .1], [.4, 1, .75], .01, 1.6); }
  for (let i = 0; i < 1500; i++) q.add((q.rnd() * 2 - 1) * 2, q.rnd() * 2.5, -.6 - q.rnd() * .9, WHITE, .15 + q.rnd() * .4);
  return q;
}

// 04 — a blossom, and the three planes that each judge it on their own.
function flower(q, cx, cy, cz, size, tilt, turn, open = 1) {
  const place = (x, y, z) => {
    const y1 = y * Math.cos(tilt) - z * Math.sin(tilt), z1 = y * Math.sin(tilt) + z * Math.cos(tilt);
    return [cx + (x * Math.cos(turn) + z1 * Math.sin(turn)) * size, cy + y1 * size, cz + (-x * Math.sin(turn) + z1 * Math.cos(turn)) * size];
  };
  const dense = Math.round(46 * Math.sqrt(size / .8));
  for (let petal = 0; petal < 5; petal++) {
    const base = petal / 5 * TAU + .3;
    for (let i = 1; i <= dense; i++) for (let j = -dense / 2; j <= dense / 2; j++) {
      const u = i / dense, v = j / (dense / 2), notch = 1 - .07 * Math.exp(-v * v * 30) * u;
      const wide = .56 * Math.pow(Math.sin(Math.PI * Math.pow(u, .8) * .93 + .06), .72);
      const r = (.08 + u * .98) * notch, across = v * wide;
      const x = Math.cos(base) * r - Math.sin(base) * across, y = Math.sin(base) * r + Math.cos(base) * across;
      const z = (Math.pow(u, 1.7) * .5 * open - .1) + v * v * .2 * open + Math.sin(u * 9 + petal) * .015;
      const edge = Math.max(Math.abs(v), u);
      const vein = .82 + .18 * Math.cos(v * 34) * u;
      const colour = edge > .955 ? [.35, .55, 1] : blend([1, .16, .3], [1, .66, .7], Math.pow(u, 1.1) * .7 + Math.abs(v) * .2);
      q.add(...place(x, y, z), colour, edge > .955 ? 1.1 : (.62 + z * 1.1 + u * .2) * vein);
    }
  }
  for (let s = 0; s < 24; s++) {
    const a = s / 24 * TAU + q.rnd() * .2, reach = .28 + q.rnd() * .3, rise = .42 + q.rnd() * .24;
    for (let i = 0; i <= 26; i++) { const t = i / 26; q.add(...place(Math.cos(a) * reach * Math.pow(t, 1.4), Math.sin(a) * reach * Math.pow(t, 1.4), .02 + rise * t), [.75, .82, 1], .85); }
    for (let i = 0; i < 16; i++) { const b = q.rnd() * TAU, c = q.rnd() * Math.PI, k = .032; q.add(...place(Math.cos(a) * reach + Math.cos(b) * Math.sin(c) * k, Math.sin(a) * reach + Math.sin(b) * Math.sin(c) * k, .02 + rise + Math.cos(c) * k), GOLD, 1.25); }
  }
}
function image() {
  const q = new Cloud(23);
  flower(q, -.05, 1.2, 0, .92, -.32, .28);
  flower(q, 1.12, .52, -.35, .4, -.5, .7, 1.5);
  flower(q, -1.12, 1.98, -.5, .33, -.2, -.5, 1.7);
  [[-.75, TEAL], [.05, CREAM], [.85, EMBER]].forEach(([z, c], i) => { const s = 1.42 - i * .05; q.frame(-s, .02, s, 2.4, z, c, .018, .75); for (const x of [-s, s]) for (const y of [.02, 2.4]) q.line([x, y, z], [x - Math.sign(x) * .16, y, z], c, .008, 1.6); });
  return q;
}

// 05 — four exhibition panels at the prototype's own coordinates. A is protected.
function boundaries() {
  const q = new Cloud(31), at = v => v / 1.75;
  const panels = [['A', -2.6, -.8, CREAM, .3], ['B', -.8, .6, [.62, .7, .8], -.25], ['C', 1.1, -.8, [.62, .7, .8], .2], ['D', 2.8, .7, [.62, .7, .8], -.35]];
  const panel = (x, z, colour, turn, k, h = 1.42, w = .84) => {
    const cs = Math.cos(turn), sn = Math.sin(turn);
    for (let i = 0; i <= 34; i++) for (let j = 0; j <= 54; j++) {
      const u = (i / 34 - .5) * w, y = .1 + j / 54 * h, edge = i === 0 || i === 34 || j === 0 || j === 54;
      const art = .28 + .34 * Math.abs(Math.sin(i * .28 + Math.sin(j * .16 + x * 3) * 1.8));
      for (const t of edge ? [-.03, 0, .03] : [.03]) q.add(at(x) + u * cs + t * sn, y, at(z) - u * sn + t * cs, colour, (edge ? 1 : art) * k);
    }
  };
  for (const [, x, z, colour, turn] of panels) panel(x, z, colour, turn, 1);
  for (let r = 0; r < 2; r++) panel(-.35, 1.25, VIOLET, -.25, .55 - r * .3);
  // The boundary around A.
  const bx = at(-2.6), bz = at(-.8), s = .58;
  for (let k = 0; k < 4; k++) q.box(bx - s, .02 + k * .008, bz - s, bx + s, 1.82 + k * .008, bz + s, EMBER, .022, 1.2);
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) q.add(bx + i / 8 * s, .02, bz + j / 8 * s, EMBER, .7);
  for (let i = -44; i <= 44; i++) for (let j = -26; j <= 26; j++) if (i % 4 === 0 || j % 4 === 0) q.add(i / 44 * 2.1, 0, j / 26 * 1.25, TEAL, .32);
  return q;
}

// 06 — the box, its story cards, and the signal it sends.
function signal() {
  const q = new Cloud(37), turn = -.5, cs = Math.cos(turn), sn = Math.sin(turn);
  const put = (x, y, z, c, k) => q.add(.35 + x * cs + z * sn, y, -x * sn + z * cs, c, k);
  const w = .52, d = .38, h = 1.62;
  for (let i = 0; i <= 44; i++) for (let j = 0; j <= 74; j++) {
    const u = i / 44 * 2 - 1, y = j / 74, x = u * w, yy = y * h + .03;
    const border = Math.abs(u) > .93 || y < .035 || y > .965, inner = Math.abs(Math.abs(u) - .84) < .025 || Math.abs(y - .07) < .008 || Math.abs(y - .93) < .008;
    const rx = u * w, ry = (y - .55) * h, rr = Math.hypot(rx, ry), ang = Math.atan2(ry, rx);
    const rays = rr > .2 && rr < .4 && Math.cos(ang * 16) > .35, disc = Math.abs(rr - .18) < .016 || Math.abs(rr - .42) < .014 || rr < .06;
    put(x, yy, d, border || inner || rays || disc ? GOLD : [.3, .2, .42], border || disc ? 1.15 : rays || inner ? .9 : .42);
  }
  for (let i = 0; i <= 30; i++) for (let j = 0; j <= 74; j++) {
    const u = i / 30 * 2 - 1, y = j / 74, border = Math.abs(u) > .9 || y < .035 || y > .965, dia = Math.abs(Math.abs(u) * .4 + Math.abs(y - .5) - .3) < .02;
    for (const side of [-1, 1]) put(side * w, y * h + .03, u * d, border || dia ? GOLD : [.26, .17, .38], border ? .9 : dia ? .8 : .3);
  }
  for (let i = 0; i <= 40; i++) for (let j = 0; j <= 28; j++) { const e = i < 2 || i > 38 || j < 2 || j > 26, slot = Math.abs(j - 14) < 2 && i > 9 && i < 31; put((i / 20 - 1) * w, h + .04, (j / 14 - 1) * d, slot ? WHITE : e ? GOLD : [.3, .2, .42], slot ? 1.5 : e ? 1 : .5); }
  for (let card = 0; card < 4; card++) {
    const a = -.55 + card * .3, cx = -1.02 + card * .1, cz = .75 - card * .26;
    for (let i = 0; i <= 24; i++) for (let j = 0; j <= 34; j++) {
      const u = (i / 24 - .5) * .5, v = (j / 34 - .5) * .74, edge = i < 1 || i > 23 || j < 1 || j > 33, text = j % 4 === 0 && i > 3 && i < 21 - (j % 3) * 3;
      const x = u * Math.cos(a) - v * Math.sin(a), z = u * Math.sin(a) + v * Math.cos(a);
      q.add(cx + x, .06 + card * .16 + (v + .37) * .34, cz + z * .75, edge ? GOLD : CREAM, edge ? 1 : text ? 1.1 : .3);
    }
  }
  for (let r = 0; r < 6; r++) for (let i = 0; i < 120; i++) { const a = -.95 + i / 119 * 1.9, R = .28 + r * .15; q.add(.35 + Math.sin(a) * R, h + .06 + Math.cos(a) * R * .9, 0, r % 2 ? EMBER : CREAM, 1.05 - r * .14); }
  return q;
}

// 07 — one stride, a sensor on the lower arm and one on the ankle.
function stride() {
  const q = new Cloud(41), y0 = .02;
  const limb = (a, b, r0, r1, colour, k = 1) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), rows = Math.round(len / .021);
    const n = [d[0] / len, d[1] / len, d[2] / len], up = Math.abs(n[2]) > .8 ? [1, 0, 0] : [0, 0, 1];
    const s = [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]], sl = Math.hypot(...s); s.forEach((v, i) => s[i] = v / sl);
    const t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
    for (let i = 0; i <= rows; i++) for (let j = 0; j < 18; j++) {
      const f = i / rows, a1 = j / 18 * TAU, r = mix(r0, r1, f) * (1 + .22 * Math.sin(f * Math.PI)), nx = s.map((v, k2) => v * Math.cos(a1) + t[k2] * Math.sin(a1));
      const light = .28 + .8 * clamp(nx[0] * .45 + nx[1] * .55 + nx[2] * .6);
      q.add(a[0] + d[0] * f + nx[0] * r, a[1] + d[1] * f + nx[1] * r + y0, a[2] + d[2] * f + nx[2] * r, colour, light * k);
    }
  };
  const body = (dx, k, colour) => {
    const o = (x, y, z) => [x + dx, y, z];
    const hip = o(.08, 1.12, 0), neck = o(.3, 1.78, 0), hand1 = o(.86, 1.48, .26), hand2 = o(-.4, 1.3, -.26);
    limb(hip, neck, .125, .165, colour, k); limb(neck, o(.34, 1.9, 0), .06, .055, colour, k);
    for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) { const a = i / 26 * TAU, b = (j + .5) / 26 * Math.PI, n = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]; q.add(.4 + dx + n[0] * .125, 2.06 + n[1] * .16, n[2] * .125, colour, k * (.28 + .8 * clamp(n[0] * .45 + n[1] * .55 + n[2] * .6))); }
    limb(o(.31, 1.7, .17), o(.44, 1.36, .26), .062, .05, colour, k); limb(o(.44, 1.36, .26), hand1, .05, .034, colour, k);
    limb(o(.25, 1.7, -.17), o(-.08, 1.44, -.25), .062, .05, colour, k); limb(o(-.08, 1.44, -.25), hand2, .05, .034, colour, k);
    limb(o(.11, 1.1, .09), o(.55, .8, .1), .105, .07, colour, k); limb(o(.55, .8, .1), o(.42, .3, .1), .07, .042, colour, k); limb(o(.42, .3, .1), o(.63, .27, .1), .045, .03, colour, k);
    limb(o(.05, 1.1, -.09), o(-.2, .64, -.1), .105, .07, colour, k); limb(o(-.2, .64, -.1), o(-.72, .52, -.1), .07, .042, colour, k); limb(o(-.72, .52, -.1), o(-.8, .34, -.1), .045, .03, colour, k);
  };
  body(.25, 1, [.78, .86, 1]);
  const bead = (x, y, z, c) => { for (let i = 0; i < 420; i++) { const a = q.rnd() * TAU, b = Math.acos(q.rnd() * 2 - 1), r = i < 220 ? .085 : .12; q.add(x + Math.cos(a) * Math.sin(b) * r, y + Math.cos(b) * r, z + Math.sin(a) * Math.sin(b) * r, c, i < 220 ? 1.5 : .7); } };
  bead(.96, 1.45, .28, EMBER); bead(.68, .4, .12, GOLD);
  // The traces are illustrative, as in the case study.
  for (let i = 0; i < 1500; i++) {
    const t = i / 1500, x = -2.1 + t * 2.9;
    for (let k = 0; k < 2; k++) { q.add(x, 1.45 + Math.sin(t * 34) * .13 * (.4 + t) + Math.sin(t * 91) * .035, .5 + k * .03, EMBER, .25 + t * .8); q.add(x - .1, .36 + Math.sin(t * 34 + 1.1) * .17 * (.4 + t) + Math.sin(t * 120) * .03, .5 + k * .03, GOLD, .25 + t * .8); }
  }
  return q;
}

// 08 — sixteen characters leave the phone and are kept.
function token() {
  const q = new Cloud(43), lean = .24, px = -.98;
  const put = (x, y, z, c, k) => q.add(px + x * Math.cos(lean) + z * Math.sin(lean), y, -x * Math.sin(lean) + z * Math.cos(lean), c, k);
  const w = .52, h = 1.06, r = .14;
  for (let layer = 0; layer < 7; layer++) for (let i = 0; i < 420; i++) {
    const a = i / 420 * TAU, ca = Math.cos(a), sa = Math.sin(a), n = 7;
    const s = Math.pow(Math.pow(Math.abs(ca), n) + Math.pow(Math.abs(sa), n), -1 / n);
    put(ca * s * w, 1.2 + sa * s * h, (layer / 6 - .5) * .13, layer === 6 ? WHITE : TEAL, layer === 6 ? 1.1 : .5);
  }
  for (let i = -23; i <= 23; i++) for (let j = -49; j <= 49; j++) {
    const x = i / 24 * w * .93, y = j / 50 * h * .94;
    const field = Math.abs(x) < .35 && (Math.abs(y - .1) < .075 || Math.abs(y + .14) < .075), button = Math.abs(x) < .35 && Math.abs(y + .42) < .085, head = Math.hypot(x, y - .52) < .155;
    put(x, 1.2 + y, .07, button ? EMBER : head ? CREAM : field ? TEAL : DEEP, button ? 1.1 : head ? .9 : field ? .75 : .5);
  }
  for (let k = 0; k < 16; k++) {
    const t = k / 15, x = -.42 + t * 1.42, y = 1.02 + Math.sin(t * Math.PI) * .72, z = .12, s = .036;
    const bits = 1 + Math.floor(q.rnd() * 30);
    for (let a = 0; a < 6; a++) for (let b = 0; b < 8; b++) for (let c = 0; c < 2; c++) { const on = a === 0 || a === 5 || b === 0 || b === 7 || (bits >> ((a + b * 2) % 5)) & 1; q.add(x + (a - 2.5) * s * .42, y + (b - 3.5) * s * .5, z + c * .05, on ? EMBER : GOLD, on ? 1.2 : .35); }
  }
  for (let ring = 0; ring <= 40; ring++) for (let i = 0; i < 110; i++) { const a = i / 110 * TAU, band = ring % 13 < 2 || ring === 40; q.add(1.3 + Math.cos(a) * .47, .1 + ring / 40 * 1.12, Math.sin(a) * .47, band ? WHITE : TEAL, band ? 1 : .2 + .38 * clamp(Math.sin(a + .5))); }
  for (let ring = 1; ring < 13; ring++) for (let i = 0; i < ring * 9; i++) { const a = i / (ring * 9) * TAU; q.add(1.3 + Math.cos(a) * ring / 13 * .47, 1.22, Math.sin(a) * ring / 13 * .47, TEAL, .7); }
  return q;
}

// 09 — a 28 × 28 tissue patch, raised by stain density (procedural).
function tissue() {
  const q = new Cloud(47), cells = Array.from({ length: 15 }, () => [q.rnd() * 28, q.rnd() * 28, .7 + q.rnd() * .6]), S = 3.0 / 28;
  for (let i = 0; i < 28; i++) for (let j = 0; j < 28; j++) {
    let near = 9, next = 9;
    for (const [x, y, k] of cells) { const d = Math.hypot(i - x, j - y) * k; if (d < near) { next = near; near = d; } else if (d < next) next = d; }
    const wall = Math.exp(-Math.pow(next - near, 2) * .5), core = Math.exp(-near * near * .35), density = clamp(core * 1.05 + wall * .5 + q.rnd() * .12);
    const height = .12 + density * 1.05, x = (i - 13.5) * S, z = (j - 13.5) * S * .84;
    const colour = blend([1, .62, .74], [.42, .24, .82], clamp(density * 1.25));
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) q.add(x + (a - 2) * S * .19, height + .25, z + (b - 2) * S * .16, colour, .8 + density * .4);
    for (let k = 0; k < 15; k++) q.add(x + (k % 5 - 2) * S * .19, .25 + height * (k + .5) / 15, z + S * .36, colour, .12 + k / 15 * .3);
  }
  q.box(-1.56, .2, -1.32, 1.56, 1.5, 1.32, TEAL, .03, .5);
  return q;
}

// 10 — Australia, with the replay's 356 facilities where they stand.
function inside(x, y, ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit; }
  return hit;
}
function electricity() {
  const q = new Cloud(53), X = lon => (lon - 134.5) * .087, Z = lat => -(lat + 27) * .1;
  for (const ring of australia) for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 9) q.line([X(a[0]), .13, Z(a[1])], [X(b[0]), .13, Z(b[1])], TEAL, .018, 1.05); }
  for (let lon = 112.5; lon < 154.5; lon += .42) for (let lat = -44; lat < -10; lat += .37) if (australia.some(r => inside(lon, lat, r))) q.add(X(lon), .1, Z(lat), [.35, .5, .62], .36);
  for (const [lon, lat] of facilities) {
    const x = X(lon), z = Z(lat), top = .34;
    for (let i = 0; i < 12; i++) q.add(x, .12 + top * i / 12, z, blend(TEAL, EMBER, i / 11), .25 + i / 11 * .75);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; q.add(x + Math.cos(a) * .014, .12 + top + Math.sin(a) * .014, z, GOLD, 1.3); }
  }
  // Tip the map towards the reader.
  const cs = Math.cos(.95), sn = Math.sin(.95);
  for (let i = 0; i < q.d.length; i += 6) { const y = q.d[i + 1], z = q.d[i + 2]; q.d[i + 1] = 1.28 + y * cs - z * sn; q.d[i + 2] = y * sn + z * cs; }
  return q;
}

const makers = {
  immersive: caveScan, heritage: hall, game, capstone: image, boundaries,
  'signal-box': signal, mhealth: stride, 'android-security': token, pathmnist: tissue, 'electricity-replay': electricity,
};
const cache = new Map();
export function shape(id, count, T) {
  const key = `${id}/${count}`;
  if (!cache.has(key)) cache.set(key, makers[id](T).finish(count));
  return cache.get(key);
}
