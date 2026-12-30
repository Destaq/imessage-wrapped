"use strict";
/* Friends' photos, small enough to travel inside a link. Works like a JPEG: 8 by 8 blocks turned into waves, the faint ones dropped,
   and the rest squeezed by a coder that learns as it goes. Reading one back can only ever give pixels, whatever the link says. */
type Bit = (seen: number, b?: number) => number;
const WAVES = [...Array(64)].map((_, i) => i).sort((a, b) => { const s = (i: number) => (i >> 3) + (i & 7), d = s(a) - s(b); return d || (s(a) % 2 ? a - b : b - a); });
const COS = [...Array(64)].map((_, i) => Math.cos((2 * (i & 7) + 1) * (i >> 3) * Math.PI / 16) * (i >> 3 ? .5 : Math.SQRT1_2 / 2));
const step = (k: number, plane: number, coarse: number) => { const f = (WAVES[k] >> 3) + (WAVES[k] & 7); return coarse * (plane ? .9 + f * .6 : .8 + f * .4); };

/* Walks over every block of one square picture. "bit" either writes the bit it is given or reads the next one. */
function eachWave(size: number, bit: Bit, block: (plane: number, bx: number, by: number, code: (v?: number[]) => number[]) => void) {
  for (const plane of [0, 1, 2]) {
    const n = plane ? size / 16 : size / 8, dc: number[] = [], c = plane ? 600 : 0;
    for (let by = 0; by < n; by++) for (let bx = 0; bx < n; bx++) block(plane, bx, by, v => {
      const out = Array(64).fill(0), near = by && bx ? Math.round((dc[(by - 1) * n + bx] + dc[by * n + bx - 1]) / 2) : bx ? dc[by * n + bx - 1] : by ? dc[(by - 1) * n + bx] : 0;
      for (let k = 0, big = 0; k < 64; k++) {
        const want = v && (k ? v[k] : v[0] - near), at = c + Math.min(k, 40) * 6 + Math.min(big, 2);
        if (k && bit(at, want === undefined ? undefined : +v!.slice(k).every(x => !x))) break;
        for (;; k++) {
          const w = v && (k ? v[k] : v[0] - near), z = c + 250 + Math.min(k, 40) * 6 + Math.min(big, 2);
          if (!bit(z, w === undefined ? undefined : +(w !== 0))) { big = 0; if (!k || k > 62) break; continue; }
          const neg = bit(1200, w === undefined ? undefined : +(w < 0)), m = w === undefined ? undefined : Math.abs(w);
          let a = 1; while (a < 400 && bit(c + 500 + (k ? k < 6 ? 20 : 40 : 0) + Math.min(a, 15), m === undefined ? undefined : +(m > a))) a++;
          out[k] = neg ? -a : a; big = a; break;
        }
      }
      out[0] += near; dc.push(out[0]); return out;
    });
  }
}

/* Two halves of the same coder: each bit narrows a range in proportion to how likely it was. */
function learner() { const p = new Map<number, [number, number]>(); return (seen: number) => { let e = p.get(seen); if (!e) p.set(seen, e = [2048, 0]); const cell = e; return { p: cell[0], learn(b: number) { cell[1]++; cell[0] += ((b ? 4095 : 0) - cell[0]) / Math.min(cell[1] + 1.5, 24); cell[0] = Math.min(4064, Math.max(32, Math.round(cell[0]))); } }; }; }
const middle = (lo: number, hi: number, p: number) => lo + Math.floor((hi - lo) / 4096) * p;

function packPhotos(photos: Uint8ClampedArray[], size: number, coarse: number): number[] {
  const out: number[] = [], odds = learner(); let lo = 0, hi = 2 ** 32 - 1;
  const bit: Bit = (seen, b = 0) => { const o = odds(seen), m = middle(lo, hi, o.p); if (b) hi = m; else lo = m + 1; o.learn(b); while (Math.floor(lo / 2 ** 24) === Math.floor(hi / 2 ** 24)) { out.push(Math.floor(hi / 2 ** 24)); lo = lo % 2 ** 24 * 256; hi = hi % 2 ** 24 * 256 + 255; } return b; };
  for (const px of photos) {
    const get = (x: number, y: number, plane: number) => { const i = (y * size + x) * 4, [r, g, b] = [px[i], px[i + 1], px[i + 2]]; return plane === 0 ? .299 * r + .587 * g + .114 * b - 128 : plane === 1 ? -.1687 * r - .3313 * g + .5 * b : .5 * r - .4187 * g - .0813 * b; };
    eachWave(size, bit, (plane, bx, by, code) => {
      const s = [...Array(64)].map((_, i) => { const x = bx * 8 + (i & 7), y = by * 8 + (i >> 3); return plane ? (get(2 * x, 2 * y, plane) + get(2 * x + 1, 2 * y, plane) + get(2 * x, 2 * y + 1, plane) + get(2 * x + 1, 2 * y + 1, plane)) / 4 : get(x, y, 0); });
      const rows = [...Array(64)].map((_, i) => { let t = 0; for (let x = 0; x < 8; x++) t += s[(i & 56) + x] * COS[(i & 7) * 8 + x]; return t; });
      code(WAVES.map((w, k) => { let t = 0; for (let y = 0; y < 8; y++) t += rows[y * 8 + (w & 7)] * COS[(w >> 3) * 8 + y]; const q = t / step(k, plane, coarse); return k ? Math.sign(q) * Math.floor(Math.abs(q) + .36) : Math.round(q); }));
    });
  }
  for (let i = 0; i < 4; i++) { out.push(Math.floor(hi / 2 ** 24)); hi = hi % 2 ** 24 * 256; if (i === 1) break; }
  return out;
}

/* Evens out the seams between blocks, but leaves real edges alone. */
function smooth(p: Float32Array, n: number, coarse: number) {
  for (const [across, along] of [[1, n], [n, 1]]) for (let e = 8; e < n; e += 8) for (let j = 0; j < n; j++) {
    const i = e * across + j * along, d = p[i] - p[i - across];
    if (Math.abs(d) < coarse * 2) { p[i] -= d * .36; p[i - across] += d * .36; p[i + across] -= d * .14; p[i - 2 * across] += d * .14; }
  }
}

/* Draws a plane larger along soft curves. Browsers use straight lines, which leaves steps in a photo this small. */
function enlarge(p: Float32Array, from: number, to: number) {
  const at = new Int32Array(to * 4), by = new Float32Array(to * 4), wide = new Float32Array(from * to), out = new Float32Array(to * to);
  for (let i = 0; i < to; i++) for (let k = 0; k < 4; k++) {
    const where = (i + .5) * from / to - .5, near = Math.floor(where) + k - 1, t = Math.abs(where - near);
    at[i * 4 + k] = clamp(near, 0, from - 1);
    by[i * 4 + k] = t < 1 ? (7 * t ** 3 - 12 * t * t + 16 / 3) / 6 : (-7 / 3 * t ** 3 + 12 * t * t - 20 * t + 32 / 3) / 6;
  }
  for (let y = 0; y < from; y++) for (let x = 0; x < to; x++) {
    const k = x * 4, r = y * from;
    wide[y * to + x] = p[r + at[k]] * by[k] + p[r + at[k + 1]] * by[k + 1] + p[r + at[k + 2]] * by[k + 2] + p[r + at[k + 3]] * by[k + 3];
  }
  for (let y = 0; y < to; y++) {
    const k = y * 4, a = at[k] * to, b = at[k + 1] * to, c = at[k + 2] * to, d = at[k + 3] * to, wa = by[k], wb = by[k + 1], wc = by[k + 2], wd = by[k + 3];
    for (let x = 0; x < to; x++) out[y * to + x] = wide[a + x] * wa + wide[b + x] * wb + wide[c + x] * wc + wide[d + x] * wd;
  }
  return out;
}

/* Gives back each photo as a plain bitmap, four times the size it travelled in. */
function unpackPhotos(bytes: Uint8Array, count: number, size: number, coarse: number): string[] {
  const odds = learner(); let at = 0, lo = 0, hi = 2 ** 32 - 1, x = 0;
  const next = () => at < bytes.length ? bytes[at++] : (at++, 0);
  for (let i = 0; i < 4; i++) x = x * 256 + next();
  const bit: Bit = seen => { const o = odds(seen), m = middle(lo, hi, o.p), b = +(x <= m); if (b) hi = m; else lo = m + 1; o.learn(b); while (Math.floor(lo / 2 ** 24) === Math.floor(hi / 2 ** 24)) { lo = lo % 2 ** 24 * 256; hi = hi % 2 ** 24 * 256 + 255; x = x % 2 ** 24 * 256 + next(); } if (at > bytes.length + 8) throw new Error("This photo is cut short."); return b; };
  return [...Array(count)].map(() => {
    const planes = [0, 1, 2].map(p => new Float32Array(p ? size * size / 4 : size * size));
    eachWave(size, bit, (plane, bx, by, code) => {
      const v = Array(64).fill(0), w = plane ? size / 2 : size; code().forEach((q, k) => v[WAVES[k]] = q * step(k, plane, coarse));
      const cols = [...Array(64)].map((_, i) => { let t = 0; for (let y = 0; y < 8; y++) t += v[y * 8 + (i & 7)] * COS[y * 8 + (i >> 3)]; return t; });
      for (let i = 0; i < 64; i++) { let t = 0; for (let u = 0; u < 8; u++) t += cols[(i & 56) + u] * COS[u * 8 + (i & 7)]; planes[plane][(by * 8 + (i >> 3)) * w + bx * 8 + (i & 7)] = t; }
    });
    planes.forEach((p, i) => smooth(p, i ? size / 2 : size, coarse));
    const n = size * 4, [Y, cb, cr] = planes.map((p, i) => enlarge(p, i ? size / 2 : size, n));
    const u32 = (v: number) => [v & 255, v >> 8 & 255, v >> 16 & 255, v >> 24 & 255], bmp = new Uint8Array(54 + n * n * 3);
    bmp.set([66, 77, ...u32(bmp.length), 0, 0, 0, 0, ...u32(54), ...u32(40), ...u32(n), ...u32(n), 1, 0, 24, 0]);   // n is a multiple of 4, so rows need no padding
    const byte = (v: number) => v < 0 ? 0 : v > 255 ? 255 : v;
    for (let y = 0; y < n; y++) for (let x = 0, i = y * n, o = 54 + (n - 1 - y) * n * 3; x < n; x++, i++, o += 3) {
      const l = Y[i] + 128.5, u = cb[i], v = cr[i];
      bmp[o] = byte(l + 1.772 * u); bmp[o + 1] = byte(l - .3441 * u - .7141 * v); bmp[o + 2] = byte(l + 1.402 * v);
    }
    let s = ""; for (let i = 0; i < bmp.length; i += 8192) s += String.fromCharCode(...bmp.subarray(i, i + 8192));
    return "data:image/bmp;base64," + btoa(s);
  });
}

/* The app packs photos as AVIF, which stays sharp at a fraction of the size. Every file it writes starts with the same bytes, so a link leaves them out. */
const AVIF = "AAAAIGZ0eXBhdmlmAAAAAE1pUHJhdmlmbWlhZm1pZjEAAAEhbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAAAOcGl0bQAAAAAAAQAAACNpaW5mAAAAAAABAAAAFWluZmUCAAAAAAEAAGF2MDEAAAAAgWlwcnAAAABgaXBjbwAAABNjb2xybmNseAACAAIABoAAAAAMY2xsaQDLAEAAAAAUaXNwZQAAAAAAAAAAAAAAAAAAAAlpcm90AAAAABBwaXhpAAAAAAMICAgAAAAMYXYxQ4EADAAAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAAVEAAAAAAAAAAW1kYXQAAAAAAAAAAA==";
function avif(body: Uint8Array, size: number) {
  const head = Uint8Array.from(atob(AVIF), c => c.charCodeAt(0)), n = head.length, out = new Uint8Array(n + body.length), at = AVIF_SIZE;
  out.set(head); out.set(body, n); const v = new DataView(out.buffer);
  v.setUint32(at, size); v.setUint32(at + 4, size); v.setUint32(n - 20, body.length); v.setUint32(n - 4, body.length + 16);
  return out;
}
const AVIF_SIZE = 221;
/** The part of a photo a link carries: its side and its own bytes, or all of them if this macOS writes files differently. */
function avifBody(file: Uint8Array) {
  const n = atob(AVIF).length, side = new DataView(file.buffer).getUint32(AVIF_SIZE), body = file.slice(n), again = avif(body, side);
  return again.length === file.length && again.every((b, i) => b === file[i]) ? { side, body } : { side: 0, body: file };
}
