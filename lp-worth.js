"use strict";
/* "Am I better off?" (31 Dec 2026): a liquidity position on Reef against simply holding the two tokens that went in.
   Used by the portfolio page and by the Pools tab. Read-only: it never asks a wallet for anything.
   How: the explorer lists when this wallet's LP tokens came and went; each of those transactions says how much of both
   tokens moved. Taking some out takes the same part off everything that was put in, so it is always about what is still
   in the pool. Both sides are valued at the pool's price now. The history has to add up to the LP tokens the wallet really
   has. If it doesn't, or a read fails, it says so and shows no figure. */
(function (root) {
  var API = "https://explorer.east.bdag-us.org/api/v2", LOCK = "0xd999d2e6efc1d30143e23c3cc736adedff95c2a1", ZERO = "0x" + "0".repeat(40);
  var RPCS = ["https://rpc.community.bdag-us.org", "https://rpc.england.bdag-us.org", "https://rpc.capedag.com", "https://rpc.bdagexplorer.com"]; // the first ones also keep old states
  var MINT = "0x4c209b5fc8ad50758f13e2e1088ba56a560dff690a1c6fef26394f4c03821c4f", TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  var SEL = { reserves: "0x0902f1ac", supply: "0x18160ddd", kLast: "0x7464fc3d", balanceOf: "0x70a08231", locksForOwner: "0x2970c1e1", getLock: "0xd68f4dd1" };
  var low = function (a) { return String(a).toLowerCase(); }, word = function (h, i) { return BigInt("0x" + h.slice(2 + i * 64, 2 + (i + 1) * 64)); }, pad = function (a) { return low(a).slice(2).padStart(64, "0"); };
  function sqrt(n) { if (n < 2n) return n; var x = 1n << BigInt((n.toString(2).length + 1) >> 1); for (;;) { var y = (x + n / x) >> 1n; if (y >= x) return x; x = y; } }

  // ------------------------------------------------------------------ the sums (no network in here)
  /* moves, oldest first: { lp, a0, a1, way: "in" | "out" }. now: { r0, r1, supply, kLast }. q: which token (0 or 1) prices it. */
  function settle(moves, now, q) {
    var L = 0n, h0 = 0n, h1 = 0n, S = 0n; // LP held, both tokens behind it, and what they were worth to the pool (√(a·b))
    moves.forEach(function (m) {
      if (m.way === "in") { L += m.lp; h0 += m.a0; h1 += m.a1; S += sqrt(m.a0 * m.a1); return; }
      if (m.lp > L) throw new Error("more LP left than came in");
      var left = L - m.lp; h0 = L ? h0 * left / L : 0n; h1 = L ? h1 * left / L : 0n; S = L ? S * left / L : 0n; L = left;
    });
    if (!(L > 0n)) return null;
    var supply = now.supply; // the pool pays Reef's 0.05% in new LP at the next deposit or withdrawal: count it now
    if (now.kLast > 0n) { var k = sqrt(now.r0 * now.r1), kl = sqrt(now.kLast); if (k > kl) supply += supply * (k - kl) / (k * 5n + kl); }
    var n0 = now.r0 * L / supply, n1 = now.r1 * L / supply, rq = q ? now.r1 : now.r0, rt = q ? now.r0 : now.r1;
    var pool = 2n * (q ? n1 : n0), hold = (q ? h1 : h0) + (q ? h0 : h1) * rq / rt;
    var g = sqrt(n0 * n1), fees = g > S && g > 0n ? pool * (g - S) / g : 0n;
    return { lp: L, put0: h0, put1: h1, now0: n0, now1: n1, pool: pool, hold: hold, diff: pool - hold, fees: fees, move: pool - fees - hold, pct: hold > 0n ? Number((pool - hold) * 1000000n / hold) / 10000 : 0 };
  }

  // ------------------------------------------------------------------ reading
  function ask(calls, urls) {
    var i = 0;
    return (function next(e) {
      if (i >= (urls || RPCS).length) return Promise.reject(e || new Error("no node answered"));
      var url = (urls || RPCS)[i++], c = new AbortController(), t = setTimeout(function () { c.abort(); }, 12000);
      return fetch(url, { method: "POST", headers: { "content-type": "application/json" }, signal: c.signal, body: JSON.stringify(calls.map(function (x, id) { return { jsonrpc: "2.0", id: id, method: x[0], params: x[1] }; })) })
        .then(function (r) { return r.json(); }).then(function (j) {
          clearTimeout(t); var out = []; if (!Array.isArray(j)) throw new Error("not a batch");
          j.forEach(function (x) { if (x.error || x.result == null || x.result === "0x") throw new Error("refused"); out[x.id] = x.result; });
          for (var k = 0; k < calls.length; k++) if (out[k] === undefined) throw new Error("answer missing");
          return out;
        }).catch(function (e) { clearTimeout(t); return next(e); });
    })();
  }
  var chunks = async function (calls) { var out = []; for (var i = 0; i < calls.length; i += 20) out.push.apply(out, await ask(calls.slice(i, i + 20))); return out; };
  var call = function (to, data, block) { return ["eth_call", [{ to: to, data: data }, block || "latest"]]; };

  async function transfers(who, pair) {
    var out = [], more = "";
    for (var page = 0; page < 6; page++) {
      var r = await fetch(API + "/addresses/" + who + "/token-transfers?token=" + pair + more, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error("explorer " + r.status);
      var j = await r.json(); if (!j || !Array.isArray(j.items)) throw new Error("explorer answer");
      j.items.forEach(function (t) { if (low(t.token.address_hash || t.token.address) === low(pair)) out.push({ tx: t.transaction_hash, block: Number(t.block_number), i: Number(t.log_index), at: Date.parse(t.timestamp), from: low(t.from.hash), to: low(t.to.hash), lp: BigInt(t.total.value) }); });
      if (!j.next_page_params) return out.sort(function (a, b) { return a.block - b.block || a.i - b.i; });
      more = "&" + new URLSearchParams(j.next_page_params);
    }
    throw new Error("too long");
  }

  /* Turns the LP transfers into deposits and withdrawals. In one receipt the pair makes the LP, then says what went in (Mint);
     on the way out it takes the LP back, then says what went out (Burn). */
  async function moves(who, pair, list) {
    var me = low(who), P = low(pair), txs = [...new Set(list.filter(function (t) { return t.from === ZERO && t.to === me; }).map(function (t) { return t.tx; }))];
    var recs = await chunks(txs.map(function (h) { return ["eth_getTransactionReceipt", [h]]; })), byTx = {};
    txs.forEach(function (h, i) { byTx[h] = recs[i].logs.filter(function (l) { return low(l.address) === P; }); });
    var out = [], locked = 0n;
    for (var t of list) {
      if (t.from === me && t.to === me) continue;
      if (t.to === LOCK) { locked += t.lp; continue; } // still theirs
      if (t.from === LOCK) { locked -= t.lp; continue; }
      if (t.from === me) { out.push({ way: "out", lp: t.lp, at: t.at }); continue; }
      if (t.from === ZERO) {
        var logs = byTx[t.tx], at = logs.findIndex(function (l) { return Number(l.logIndex) === t.i; });
        if (at < 0) at = logs.findIndex(function (l) { return l.topics[0] === TRANSFER && low(l.topics[2]).endsWith(me.slice(2)) && BigInt(l.data) === t.lp; });
        var m = logs.slice(at + 1).find(function (l) { return l.topics[0] === MINT; }); if (at < 0 || !m) throw new Error("no deposit in that transaction");
        out.push({ way: "in", lp: t.lp, a0: word(m.data, 0), a1: word(m.data, 1), at: t.at }); continue;
      }
      // LP sent by someone else: worth its part of the pool at that moment.
      var b = "0x" + t.block.toString(16), s = await ask([call(pair, SEL.reserves, b), call(pair, SEL.supply, b)]), sup = word(s[1], 0);
      out.push({ way: "in", lp: t.lp, a0: word(s[0], 0) * t.lp / sup, a1: word(s[0], 1) * t.lp / sup, at: t.at, gift: true });
    }
    return { moves: out, locked: locked };
  }
  async function lockedFor(who, pair) {
    var h = (await ask([call(LOCK, SEL.locksForOwner + pad(who))]))[0], ids = Array.from({ length: Number(word(h, 1)) }, function (_, i) { return word(h, 2 + i); }), sum = 0n;
    (await chunks(ids.map(function (id) { return call(LOCK, SEL.getLock + id.toString(16).padStart(64, "0")); }))).forEach(function (l) { if (low("0x" + l.slice(26, 66)) === low(pair) && word(l, 5) === 0n) sum += word(l, 2); });
    return sum;
  }
  /* → { …settle(), since, locked } or null when there is nothing in the pool. Throws when it can't be worked out. */
  async function worth(who, pair, q) {
    var got = await Promise.all([transfers(who, pair), ask([call(pair, SEL.reserves), call(pair, SEL.supply), call(pair, SEL.kLast), call(pair, SEL.balanceOf + pad(who))])]);
    var n = got[1], m = await moves(who, pair, got[0]), locked = m.locked > 0n ? await lockedFor(who, pair) : 0n;
    var r = settle(m.moves, { r0: word(n[0], 0), r1: word(n[0], 1), supply: word(n[1], 0), kLast: word(n[2], 0) }, q);
    if ((r ? r.lp : 0n) !== word(n[3], 0) + locked || locked !== m.locked) throw new Error("the history doesn't add up to the LP held");
    if (!r) return null;
    var first = null, L = 0n; m.moves.forEach(function (x) { if (L === 0n && x.way === "in") first = x.at; L += x.way === "in" ? x.lp : -x.lp; });
    r.since = first; r.locked = locked; return r;
  }

  // ------------------------------------------------------------------ showing
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  function num(v, dec) {
    var neg = v < 0n, x = Number(neg ? -v : v) / Math.pow(10, dec);
    return (neg ? "−" : "") + (x === 0 ? "0" : x < 0.000001 ? "<0.000001" : x.toLocaleString("en-GB", { maximumFractionDigits: x < 1 ? 6 : x < 1000 ? 3 : 0 }));
  }
  /* t0, t1: { sym, dec }. q as above. */
  function view(r, t0, t1, q) {
    var Q = q ? t1 : t0, S = esc(Q.sym), v = function (x) { return num(x, Q.dec) + " " + S; }, same = Math.abs(r.pct) < 0.01, up = r.diff > 0n, top = r.pool > r.hold ? r.pool : r.hold;
    var abs = r.diff < 0n ? -r.diff : r.diff, w = function (x) { return (top > 0n ? Number(x * 1000n / top) / 10 : 0).toFixed(1) + "%"; }, both = function (a, b) { return num(a, t0.dec) + "&nbsp;" + esc(t0.sym) + " +&nbsp;" + num(b, t1.dec) + "&nbsp;" + esc(t1.sym); };
    var head = same ? "About the same as holding" : up ? "Better off by " + v(abs) : "Holding would be " + v(abs) + " better";
    return '<div class="lpw" data-up="' + (same ? "same" : up) + '"><b class="lpw-h">' + head + (same ? "" : " <span>(" + (up ? "+" : "−") + Math.abs(r.pct).toFixed(Math.abs(r.pct) < 1 ? 2 : 1) + "%)</span>") + "</b>" +
      '<div class="lpw-b"><span>In the pool now</span><i><u style="width:' + w(r.pool) + '"></u></i><b>' + v(r.pool) + '</b></div><div class="lpw-b hold"><span>If you\'d just held</span><i><u style="width:' + w(r.hold) + '"></u></i><b>' + v(r.hold) + "</b></div>" +
      '<dl><dt>Fees earned</dt><dd>+' + v(r.fees) + "</dd><dt>Cost of the price moving</dt><dd>" + v(r.move > 0n ? 0n : r.move) + "</dd><dt>You put in</dt><dd>" + both(r.put0, r.put1) + "</dd><dt>It's now</dt><dd>" + both(r.now0, r.now1) + "</dd>" +
      (r.since ? "<dt>Since</dt><dd>" + new Date(r.since).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + "</dd>" : "") + "</dl>" +
      "<small>" + (r.locked > 0n ? "Includes what you have in Reef Lock. " : "") + "At the pool's price now, for the liquidity you still have in. Network fees and rewards aren't counted. Selling a lot of a token moves its price, so the \"held\" figure can be hard to get in practice. Not a forecast.</small></div>";
  }
  var CSS = ".lpw{margin:8px 0 6px;color:var(--text);padding:14px;border:1px solid var(--line2);border-radius:13px;background:var(--raised);font-size:14px;line-height:1.45;white-space:normal;text-align:left}.lpw-h{display:block;font-size:17px;font-weight:600;margin-bottom:10px;color:var(--text)}.lpw-h span{font-weight:500;color:var(--muted)}" +
    ".lpw-b{display:grid;grid-template-columns:128px minmax(30px,1fr) auto;gap:10px;align-items:center;margin:6px 0}.lpw-b span{color:var(--muted)}.lpw-b b{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}.lpw-b i{display:block;height:10px;border-radius:5px;background:var(--line)}.lpw-b u{display:block;height:100%;border-radius:5px;background:#2a93c2}.lpw-b.hold u{background:#7d98a0}" +
    ".lpw dl{display:grid;grid-template-columns:auto minmax(min(130px,52%),1fr);gap:4px 14px;margin:12px 0 10px;font-size:13.5px}.lpw dt{color:var(--muted)}.lpw dd{margin:0;text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.lpw small{display:block;color:var(--muted);font-size:12.5px}@media (max-width:480px){.lpw-b{grid-template-columns:1fr auto;gap:2px 10px}.lpw-b i{grid-column:1/-1;grid-row:2}}";
  function style() { if (typeof document !== "undefined" && !document.getElementById("lpw-css")) { var s = document.createElement("style"); s.id = "lpw-css"; s.textContent = CSS; document.head.appendChild(s); } }
  /* Fills el with the answer, or says plainly that it couldn't be worked out. */
  async function show(el, who, pair, t0, t1, q) {
    style(); var my = el.lpw = (el.lpw || 0) + 1, put = function (h) { if (el.lpw === my) el.innerHTML = h; };
    put('<div class="lpw"><small>Comparing with holding…</small></div>');
    try { var r = await worth(who, pair, q); put(r ? view(r, t0, t1, q) : ""); }
    catch (e) { put('<div class="lpw"><small>We couldn\'t compare this one with holding just now. Your liquidity isn\'t affected.</small></div>'); }
  }
  root.REEF_LP = { settle: settle, worth: worth, view: view, show: show, moves: moves, sqrt: sqrt };
})(typeof window !== "undefined" ? window : globalThis);
