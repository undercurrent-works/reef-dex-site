// Draws a token's share picture (1200 x 630 PNG) without any library, for functions/token/card.js.
//
// Cloudflare's free plan gives a request about 10 ms of processor time, so the picture is made the cheap way. It has 256
// colours. The bottom of it (the reef photo and the wordmark) never changes and arrives already compressed, in
// /assets/token-card.bin, together with the letters. Only the rows above are drawn here, and only the pixels that differ
// from flat background are looked at when they're packed. contracts/scripts/token-card/build.py makes the .bin file.

const LOGO_AT = 160, LOGO_COLOURS = 96, BALL = 72; // palette: 160 fixed colours, then 96 for this token's logo
export const LOGO_SIDE = 140;

export function openKit(buffer) {
  const v = new DataView(buffer);
  if (v.getUint32(0, true) !== 0x32435452) throw new Error("not a card kit"); // "RTC2"
  const n = v.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n)));
  const part = (k) => new Uint8Array(buffer, 8 + n + meta.parts[k][0], meta.parts[k][1]);
  const kit = { ...meta, palette: part("palette"), photo: part("photo"), frame: part("frame"), ball: part("ball"), chords: part("chords"), letters: part("letters") };
  for (const f of Object.values(kit.faces)) {
    f.at = Object.fromEntries([...f.chars].map((c, i) => [c, i])); f.n = f.chars.length;
    f.t = new Int32Array(buffer, kit.letters.byteOffset + f.glyphs, f.n * 6); // per letter: offset, w, h, left, top, advance x 16
    f.k = new Int8Array(buffer, kit.letters.byteOffset + f.kern, f.n * f.n); // kerning x 8
  }
  return kit;
}

// busy: for each row, the stretches that aren't plain background, left to right: [from, to, from, to, ...]
function mark(b, from, to) {
  const n = b.length;
  if (n && from <= b[n - 1]) { if (to > b[n - 1]) b[n - 1] = to; if (from < b[n - 2]) b[n - 2] = from; } else if (to > from) b.push(from, to);
}

// ---- text ----
const known = (f, s) => [...String(s ?? "")].filter((c) => c === " " || f.at[c] !== undefined).join("");
const step = (f, a, b) => (a === " " ? f.space : f.t[f.at[a] * 6 + 5] / 16 + (b && b !== " " ? f.k[f.at[a] * f.n + f.at[b]] / 8 : 0));
function width(f, s) { let w = 0; for (let i = 0; i < s.length; i++) w += step(f, s[i], s[i + 1]); return w; }

// Draws one line and returns where it ended. Text wider than max gets smaller, but never below `least` of its size;
// what still doesn't fit is cut with an ellipsis.
function text(c, face, str, x, y, colour, max = 1e9, least = 1) {
  const f = c.kit.faces[face], px = c.px, S = c.S, bits = c.kit.letters, [from, n] = c.kit.steps[colour], half = n === 12;
  let s = known(f, str), w = width(f, s), k = 1;
  if (w > max) { k = Math.max(least, max / w); if (w * k > max + 0.5) { while (s.length > 1 && width(f, s + "…") * k > max) s = s.slice(0, -1); s = s.trimEnd() + "…"; } }
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== " ") {
      const g = f.at[s[i]] * 6, base = f.bits + f.t[g], gw = f.t[g + 1], gh = f.t[g + 2];
      const X0 = k === 1 ? Math.round(x + f.t[g + 3]) : x + f.t[g + 3] * k, Y0 = y + f.t[g + 4] * k;
      const xa = Math.max(0, Math.floor(X0)), xb = Math.min(S - 1, Math.ceil(X0 + gw * k)), ya = Math.max(0, Math.floor(Y0)), yb = Math.min(c.rows, Math.ceil(Y0 + gh * k));
      for (let Y = ya; Y < yb; Y++) {
        mark(c.busy[Y], xa, xb);
        let at = Y * S + 1 + xa;
        if (k === 1) {
          let q = base + (Y - Y0) * gw;
          for (let X = xa; X < xb; X++, at++, q++) { let v = bits[q]; if (v) { if (half) v = (v + 1) >> 1; px[at] = from + v - 1; } }
        } else for (let X = xa; X < xb; X++, at++) { // smaller than the stored letters: average nine points of each pixel
          let sum = 0;
          for (let b = 0; b < 3; b++) {
            const t = Math.floor((Y + (b + 0.5) / 3 - Y0) / k); if (t < 0 || t >= gh) continue;
            for (let a = 0; a < 3; a++) { const u = Math.floor((X + (a + 0.5) / 3 - X0) / k); if (u >= 0 && u < gw) sum += bits[base + t * gw + u]; }
          }
          let v = Math.round(sum / 9); if (v) { if (half) v = (v + 1) >> 1; px[at] = from + v - 1; }
        }
      }
    }
    x += step(f, s[i], s[i + 1]) * k;
  }
  return x;
}

// ---- the round logo, or a coloured ball with the first letter ----
const hsl = (h, s, l) => { const f = (n) => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)].map((v) => v * 255); };
// The same colour the site gives a token without a logo.
export const hueOf = (addr) => parseInt(String(addr).slice(2, 8), 16) % 360;
function badge(c, pal, card, left, top) {
  const { kit, px, S } = c, D = kit.disc, logo = card.logo && card.logo.length === LOGO_COLOURS * 3 + LOGO_SIDE * LOGO_SIDE ? card.logo : null;
  if (logo) pal.set(logo.subarray(0, LOGO_COLOURS * 3), LOGO_AT * 3);
  else {
    const h = card.hue ?? hueOf(card.token), a = hsl(h, 0.85, 0.85), b = hsl(h, 0.62, 0.48), d = hsl(h, 0.7, 0.16);
    const tone = (t) => (t < 0.62 ? a.map((v, i) => v + ((b[i] - v) * t) / 0.62) : b.map((v, i) => v + ((d[i] - v) * (t - 0.62)) / 0.38));
    const mid = tone(0.42);
    for (let i = 0; i < LOGO_COLOURS; i++) { const v = i < BALL ? tone(i / (BALL - 1)) : mid.map((m) => m + ((255 - m) * (i - BALL + 1)) / 24); for (let q = 0; q < 3; q++) pal[(LOGO_AT + i) * 3 + q] = Math.round(v[q]); }
  }
  const { frame, ball, chords } = kit, art = logo ? logo.subarray(LOGO_COLOURS * 3) : ball, side = logo ? LOGO_SIDE : D, off = logo ? 1 : 0;
  for (let y = 0; y < D; y++) { // whole rows are copied: first the ring, then what shows inside it
    const a = chords[y * 4], b = chords[y * 4 + 1], i = chords[y * 4 + 2], j = chords[y * 4 + 3], at = (top + y) * S + 1 + left;
    if (b <= a) continue;
    mark(c.busy[top + y], left + a, left + b);
    px.set(frame.subarray(y * D + a, y * D + b), at + a);
    if (j > i) px.set(art.subarray((y - off) * side + i - off, (y - off) * side + j - off), at + i);
  }
  return !!logo;
}

// ---- packing: deflate with its fixed codes, plus the two checksums a PNG needs ----
const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; }
export const crc32 = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const MOD = 65521;
export function adlerJoin(a1, a2, len2) { // the checksum of two parts put together
  const n = len2 % MOD, lo = ((a1 & 65535) + (a2 & 65535) + MOD - 1) % MOD, hi = (n * (a1 & 65535) + (a1 >>> 16) + (a2 >>> 16) + MOD - n) % MOD;
  return ((hi << 16) | lo) >>> 0;
}
const flip = (v, n) => { let r = 0; for (let i = 0; i < n; i++) r |= ((v >> i) & 1) << (n - 1 - i); return r; };
const LIT = new Uint16Array(288), LITN = new Uint8Array(288); // code (ready to write) and its length, for every byte and run
for (let i = 0; i < 288; i++) { const [v, n] = i < 144 ? [48 + i, 8] : i < 256 ? [400 + i - 144, 9] : i < 280 ? [i - 256, 7] : [192 + i - 280, 8]; LIT[i] = flip(v, n); LITN[i] = n; }
const LEN = new Uint16Array(259), LENX = new Uint8Array(259), LENV = new Uint8Array(259);
{ let len = 3; for (let c = 257; c < 285; c++) { const x = c < 265 ? 0 : (c - 261) >> 2; for (let k = 0; k < 1 << x && len < 259; k++, len++) { LEN[len] = c; LENX[len] = x; LENV[len] = k; } } LEN[258] = 285; LENX[258] = 0; LENV[258] = 0; }

// raw: rows of S bytes (a zero, then the pixels). tone[r] is a row's plain colour and busy[r] its other stretches.
// Returns deflate blocks that can be followed by more, and the checksum of raw. Two plain passes (find what repeats,
// then write the codes) without helper functions inside: that runs several times faster on a cold start.
export function pack(raw, S, rows, tone, busy) {
  const max = 0x8000, tok = new Uint16Array(rows * 12 + busy.reduce((n, b) => { for (let i = 0; i < b.length; i += 2) n += b[i + 1] - b[i] + 12; return n; }, 0));
  let t = 0, A = 1, B = 0;
  for (let r = 0; r < rows; r++) {
    const s = r * S + 1, e = s + S - 1, v = tone[r], b = busy[r], spans = b.length;
    let i = s, fresh = true; // fresh: the pixel before isn't the plain colour
    tok[t++] = 0; B = (B + A) % MOD; // the row's own first byte
    for (let j = 0; j <= spans; j += 2) {
      const from = j < spans ? s + b[j] : e, to = j < spans ? s + b[j + 1] : e;
      let n = from - i;
      if (n > 0) { // plain background: no need to look at it
        B = (B + n * A + v * ((n * (n + 1)) / 2)) % MOD; A = (A + n * v) % MOD;
        if (fresh) { tok[t++] = v; n--; }
        while (n > 2) { let m = n > 258 ? 258 : n; if (n - m > 0 && n - m < 3) m -= 3; tok[t++] = max | m; n -= m; }
        while (n-- > 0) tok[t++] = v;
      }
      i = from;
      while (i < to) {
        const lim = to - i < 258 ? to - i : 258;
        let best = 0, k = 0, above = 0x4000;
        if (r > 0) { const d = i - S; while (best < lim && raw[i + best] === raw[d + best]) best++; }
        if (best < lim && i > s) { const p = raw[i - 1]; while (k < lim && raw[i + k] === p) k++; if (k > best) { best = k; above = 0; } }
        if (best < 4) { best = 1; tok[t++] = raw[i]; } else tok[t++] = max | above | best;
        for (const end = i + best; i < end; i++) { A += raw[i]; B += A; }
        A %= MOD; B %= MOD;
      }
      fresh = raw[i - 1] !== v;
    }
  }
  let dc = 0, db = 1; for (let c = 0, b = 1; c < 30; c++) { const x = c < 4 ? 0 : (c >> 1) - 1; if (S >= b && S < b + (1 << x)) { dc = c; db = b; } b += 1 << x; }
  const up = flip(dc, 5) | ((S - db) << 5), upN = 5 + (dc < 4 ? 0 : (dc >> 1) - 1); // the code for "copy from the row above"
  const out = new Uint8Array(t * 4 + 64);
  let o = 0, bits = 2, n = 3; // starts a block that isn't the last one, with the fixed codes
  for (let q = 0; q < t; q++) {
    const x = tok[q];
    if (x < 256) { bits |= LIT[x] << n; n += LITN[x]; }
    else {
      const len = x & 511, c = LEN[len];
      bits |= LIT[c] << n; n += LITN[c];
      while (n > 7) { out[o++] = bits; bits >>>= 8; n -= 8; }
      bits |= LENV[len] << n; n += LENX[len];
      if (x & 0x4000) { bits |= up << n; n += upN; } else n += 5; // the pixel just before has distance code 0
    }
    while (n > 7) { out[o++] = bits; bits >>>= 8; n -= 8; }
  }
  n += 10; // end of the block, then an empty stored block: that brings the stream back to a whole byte
  while (n > 0) { out[o++] = bits; bits >>>= 8; n -= 8; }
  out.set([0, 0, 255, 255], o);
  return { bytes: out.subarray(0, o + 4), adler: ((B << 16) | A) >>> 0 };
}

const chunk = (type, data, crc) => {
  const b = new Uint8Array(12 + data.length), v = new DataView(b.buffer);
  v.setUint32(0, data.length); for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
  b.set(data, 8); v.setUint32(8 + data.length, crc ?? crc32(b.subarray(4, 8 + data.length)));
  return b;
};

// card: { symbol, name, token, logo?, facts: [{ label, value, unit?, tone? }], note, noteTone? }
// logo: 96 colours (288 bytes), then 140 x 140 pixels numbered from 160, as logos.reefdex.fyi/logo/1404/<token>/card gives it.
export function draw(kit, card) {
  const W = kit.w, S = W + 1, rows = kit.split, px = new Uint8Array(S * rows), pal = new Uint8Array(768);
  const c = { kit, px, S, rows, busy: Array.from({ length: rows }, () => []) }, tone = new Uint8Array(rows), mix = [0.5, 0, 0.75, 0.25];
  pal.set(kit.palette);
  for (let r = 0; r < rows; r++) { // darker with depth; rows between two tones take turns, so no bands show
    const v = Math.pow(1 - r / rows, 1.15) * (kit.grad - 1), t = Math.floor(v);
    tone[r] = Math.min(kit.grad - 1, v - t > mix[r & 3] ? t + 1 : t);
    px.fill(tone[r], r * S + 1, (r + 1) * S);
  }
  const big = kit.faces.big, sym = known(big, card.symbol).trim() || "?";
  if (!badge(c, pal, card, 71, 57)) { // no logo: its first letter, in steps from the ball's own colour to white
    const g = big.at[sym[0]] * 6, k = 0.7, was = kit.steps.white;
    kit.steps.white = [LOGO_AT + BALL, 24];
    text(c, "big", sym[0], 142 - (big.t[g + 3] + big.t[g + 1] / 2) * k, 128 - (big.t[g + 4] + big.t[g + 2] / 2) * k, "white", (big.t[g + 5] / 16) * k, k);
    kit.steps.white = was;
  }
  text(c, "big", sym, 246, 142, "white", 882, 0.42);
  text(c, "mid", card.name, 249, 194, "muted", 880);
  for (let y = 236; y < 238; y++) { px.fill(kit.steps.muted[0] + 1, y * S + 73, y * S + 1129); mark(c.busy[y], 72, 1128); }
  (card.facts || []).slice(0, 3).forEach((f, i) => {
    const x = [72, 442, 812][i], room = i < 2 ? 340 : 316, unit = f.unit ? width(kit.faces.txt, f.unit) + 12 : 0;
    text(c, "txt", f.label, x, 288, "muted", room, 0.8);
    const end = text(c, "num", f.value, x, 348, f.tone || "white", room - unit, 0.45);
    if (f.unit) text(c, "txt", f.unit, end + 12, 348, "muted");
  });
  text(c, "txt", card.note, 72, 408, card.noteTone || "muted", 1056, 0.8);

  const { bytes, adler } = pack(px, S, rows, tone, c.busy), idat = new Uint8Array(2 + bytes.length); idat.set([0x78, 0x01]); idat.set(bytes, 2);
  const head = new Uint8Array(13), hv = new DataView(head.buffer); hv.setUint32(0, W); hv.setUint32(4, kit.h); head[8] = 8; head[9] = 3;
  const sum = new Uint8Array(4); new DataView(sum.buffer).setUint32(0, adlerJoin(adler, kit.photoAdler, kit.photoBytes));
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("PLTE", pal), chunk("IDAT", idat), chunk("IDAT", kit.photo, kit.photoCrc), chunk("IDAT", sum), chunk("IEND", new Uint8Array(0))];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0;
  for (const p of parts) { png.set(p, o); o += p.length; }
  return png;
}
