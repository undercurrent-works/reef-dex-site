// node --test scripts/token-card/card.test.mjs   (from contracts/)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateSync, crc32 as nodeCrc } from "node:zlib";
import { openKit, draw, hueOf, adlerJoin, LOGO_SIDE } from "../../../functions/token/draw.js";
import { KNOWN, tokenOf, pick, words, picture, alarm, compact } from "../../../functions/token/about.js";
import { withPreview, onRequestGet as pageFor } from "../../../functions/token/index.js";
import { onRequestGet, onRequestHead } from "../../../functions/token/card.js";

const file = readFileSync(new URL("../../../assets/token-card.bin", import.meta.url));
const kit = openKit(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const T = "0xa5021123782541ba1963b64fc1d27c3d7a7ae3ec", X = "0x" + "ab".repeat(20), Y = "0x" + "cd".repeat(20);

// Reads the picture back the strict way: every checksum, then the pixels.
function read(png) {
  const b = Buffer.from(png); assert.equal(b.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  let o = 8, z = [], pal = null, w = 0, h = 0;
  while (o < b.length) {
    const n = b.readUInt32BE(o), t = b.toString("latin1", o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n);
    if (nodeCrc) assert.equal(nodeCrc(b.subarray(o + 4, o + 8 + n)), b.readUInt32BE(o + 8 + n), t);
    if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); assert.deepEqual([...d.subarray(8)], [8, 3, 0, 0, 0]); }
    if (t === "PLTE") pal = d; if (t === "IDAT") z.push(d);
    o += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(z)); // fails if the joined checksum is wrong
  assert.deepEqual([w, h, raw.length], [1200, 630, 1201 * 630]);
  for (let r = 0; r < h; r++) assert.equal(raw[r * 1201], 0);
  return (x, y) => [...pal.subarray(raw[y * 1201 + 1 + x] * 3, raw[y * 1201 + 1 + x] * 3 + 3)];
}
const card = (o = {}) => ({ symbol: "SHARK", name: "ReefShark", token: T, facts: [{ label: "Price", value: "0.00049", unit: "BDAG" }, { label: "Liquidity", value: "273K", unit: "BDAG" }, { label: "Locked or burned", value: "52%", tone: "green" }], note: "0xa502…e3ec", ...o });
const white = (at, x0, x1, y0, y1) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (Math.min(...at(x, y)) > 225) n++; return n; };

test("a picture is a valid PNG with the name on it", () => {
  const at = read(draw(kit, card()));
  assert.ok(white(at, 246, 620, 60, 145) > 8000); assert.equal(white(at, 900, 1190, 5, 200), 0);
});
test("odd names never break it", () => {
  for (const symbol of ["", " ", "🦈🦈", "漢字", "W".repeat(60), "a b", "<svg>", "\"'\\", "ÀÉ", "REEF…·–"]) read(draw(kit, card({ symbol, name: symbol.repeat(9) })));
  read(draw(kit, card({ facts: [], note: "", name: null }))); read(draw(kit, card({ facts: [{ label: "x".repeat(99), value: "9".repeat(99), unit: "BDAG" }] })));
});
test("a long name is made to fit", () => {
  const at = read(draw(kit, card({ symbol: "UNITEDBDAGFOREVER" }))); assert.ok(white(at, 246, 1128, 40, 160) > 8000); assert.equal(white(at, 1130, 1200, 40, 160), 0);
});
test("a logo is used when it's the right size, and ignored when it isn't", () => {
  const logo = new Uint8Array(288 + LOGO_SIDE ** 2).fill(163, 288); logo.set([1, 2, 3, 0, 0, 0, 0, 0, 0, 250, 120, 10]);
  assert.deepEqual(read(draw(kit, card({ logo })))(142, 128), [250, 120, 10]);
  assert.notDeepEqual(read(draw(kit, card({ logo: logo.subarray(1) })))(142, 90), [250, 120, 10]);
});
test("checksums join, and a token's colour is the one the site uses", () => {
  const adler = (b) => { let a = 1, d = 0; for (const x of b) { a = (a + x) % 65521; d = (d + a) % 65521; } return ((d << 16) | a) >>> 0; };
  const p = Uint8Array.from({ length: 9000 }, (_, i) => (i * 7) & 255), q = Uint8Array.from({ length: 70001 }, (_, i) => (i * 13) & 255);
  assert.equal(adlerJoin(adler(p), adler(q), q.length), adler(new Uint8Array([...p, ...q]))); assert.equal(hueOf(T), 0xa50211 % 360);
});
test("which token a link means", () => {
  const u = (a) => tokenOf(new URL("https://reefdex.fyi/token/?a=" + encodeURIComponent(a)));
  assert.equal(u(T.toUpperCase().replace("0X", "0x")), T); assert.equal(u("shark"), T); assert.equal(KNOWN[u("reef")], "reef"); assert.equal(u("0x12"), null); assert.equal(u(""), null);
});
const row = (o) => ({ token: X, symbol: "ABC", name: "Abc coin", price: 0.5, liquidityBDAG: 12000, lpLockedPct: 60, ...o });
test("copies and shared names are pointed out", () => {
  assert.equal(pick([row()], Y), null); assert.equal(alarm(pick([row()], X)), null);
  assert.match(alarm(pick([row(), row({ token: Y, symbol: "abc" })], X)), /uses this name/); assert.match(alarm(pick([row({ symbol: "reef" })], X)), /not Reef's REEF/);
  const reef = Object.keys(KNOWN)[0]; assert.equal(alarm(pick([row({ token: reef, symbol: "REEF" }), row({ symbol: "REEF" })], reef)), null); // the real one isn't
  assert.match(alarm(pick([row({ warning: { text: "Liquidity pulled" } })], X)), /^Warning: liquidity pulled/);
});
test("the words and the picture say the same, and only facts", () => {
  const t = pick([row({ lpLockedPct: 0 })], X), w = words(t), p = picture(t, new Date("2026-12-26T20:00:00Z"));
  assert.equal(w.title, "ABC on Reef: price, chart and safety checks"); assert.match(w.text, /none of it locked/); assert.match(w.text, /Not an endorsement/);
  assert.equal(p.facts[2].value, "0%"); assert.equal(p.facts[2].tone, "coral"); assert.match(p.note, /26 Dec 2026/); assert.equal(picture(pick([row({ lpLockedPct: null })], X)).facts.length, 2);
  assert.deepEqual([0.000490107, 272700, 71828929, 160.454, 4.253e-10, 0].map(compact), ["0.00049", "273K", "71.8M", "160.45", "0.000000000425", "0"]);
});
test("a token's name can't put anything into the page", () => {
  const html = readFileSync(new URL("../../../token/index.html", import.meta.url), "utf8"), t = pick([row({ symbol: '"><script>x</script>', name: "$& $1 \u202e<b>" })], X);
  const h = withPreview(html, words(t), "https://reefdex.fyi/token/?a=" + X, "https://reefdex.fyi/token/card?a=" + X + "&d=1");
  assert.ok(!h.includes("<script>x")); assert.ok(!h.includes("\u202e")); assert.ok(h.includes("$&amp; $1"));
  assert.equal(h.length > html.length, true); assert.equal((h.match(/property="og:image" content="https:\/\/reefdex\.fyi\/token\/card/g) || []).length, 1); assert.match(h, /<link rel="canonical" href="https:\/\/reefdex\.fyi\/token\/\?a=0xab/);
});
test("a shared link keeps its day, and the page's own address doesn't", () => {
  const html = readFileSync(new URL("../../../token/index.html", import.meta.url), "utf8"), link = "https://reefdex.fyi/token/?a=" + X;
  const h = withPreview(html, words(pick([row()], X)), link, "https://reefdex.fyi/p.png", link + "&d=26dec");
  assert.ok(h.includes(`property="og:url" content="${link}&amp;d=26dec"`)); assert.ok(h.includes(`rel="canonical" href="${link}"`));
});
test("asking only whether the picture exists gets the same answer as asking for it", async () => {
  const real = globalThis.fetch; let feed = { pools: [row()] };
  globalThis.fetch = async (u) => (String(u).includes("/api/terminal") ? Response.json(feed) : new Response(null, { status: 404 }));
  const ask = (url) => ({ request: new Request(url), env: { ASSETS: { fetch: async () => new Response(file) } }, waitUntil() {} });
  try {
    for (const [url, status] of [["https://reefdex.fyi/token/card?a=" + X, 200], ["https://reefdex.fyi/token/card?a=nothing", 302], ["https://reefdex.fyi/token/card?a=" + Y, 302]]) {
      const get = await onRequestGet(ask(url)), head = await onRequestHead(ask(url));
      assert.equal(get.status, status); assert.equal(head.status, status); assert.equal(head.body, null);
      for (const k of ["content-type", "cache-control", "location"]) assert.equal(head.headers.get(k), get.headers.get(k));
    }
  } finally { globalThis.fetch = real; }
});
test("any app that asks gets the token's own preview, and a person gets the plain page", async () => {
  const real = globalThis.fetch, html = readFileSync(new URL("../../../token/index.html", import.meta.url), "utf8");
  globalThis.fetch = async () => Response.json({ pools: [row()] });
  const ask = async (headers, a = X) => { const r = await pageFor({ request: new Request("https://reefdex.fyi/token/?a=" + a + "&d=26dec", { headers }), next: async () => new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate", etag: '"x"' } }) }); return { r, h: await r.text() }; };
  const chrome = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
  try {
    for (const ua of ["Twitterbot/1.0", "TelegramBot (like TwitterBot)", "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)", "Viber/13.3", "axios/1.7", chrome, ""]) {
      const { r, h } = await ask(ua ? { "user-agent": ua } : {});
      assert.match(h, /<title>ABC on Reef/, ua); assert.equal(r.headers.get("etag"), null); assert.equal(r.headers.get("cache-control"), "public, max-age=0, must-revalidate");
      for (const [k, v] of [["og:title", "ABC on Reef: price, chart and safety checks"], ["twitter:title", "ABC on Reef: price, chart and safety checks"], ["og:image:width", "1200"], ["twitter:card", "summary_large_image"]]) assert.equal((h.match(new RegExp(`(?:name|property)="${k}" content="${v}"`, "g")) || []).length, 1, k);
      const pics = [...h.matchAll(/(?:og|twitter):image" content="([^"]*)"/g)].map((m) => m[1]); assert.equal(pics.length, 2); assert.equal(pics[0], pics[1]); assert.ok(pics[0].startsWith("https://reefdex.fyi/token/card?a=" + X));
    }
    const person = await ask({ "user-agent": chrome, "sec-fetch-dest": "document" }); assert.equal(person.h, html); assert.equal(person.r.headers.get("etag"), '"x"');
    assert.match((await ask({ "user-agent": "Twitterbot/1.0", "sec-fetch-dest": "document" })).h, /<title>ABC on Reef/);
    assert.equal((await ask({ "user-agent": "Twitterbot/1.0" }, Y)).h, html); // not in the feed: the page as it is
  } finally { globalThis.fetch = real; }
});
