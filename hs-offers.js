// Open Handshake offers for a pair, compared with what the pool pays for the same amount (27 Dec 2026; the same idea as on
// Nodal). Read-only: an offer is filled in full, on Handshake, by the person who opens it there.
(function (root) {
  "use strict";
  var HANDSHAKE = "0xDf55Ac60F6436CD06b221b4Fd7252990EFC5C040", ZERO = "0x0000000000000000000000000000000000000000";
  var ABI = [
    "function totalOffers() view returns (uint256)", "function paused() view returns (bool)", "function offerReady(uint256 id) view returns (bool)",
    "function getOffer(uint256 id) view returns (tuple(address maker, address taker, address token, uint256 amountNative, uint256 amountToken, bool makerGivesNative, uint8 status, uint64 createdAt, uint64 expiresAt, uint16 feeBpsAtCreation))",
  ];
  var LOOK = 80, KEEP_MS = 45000, cache = null;
  var same = function (a, b) { return String(a).toLowerCase() === String(b).toLowerCase(); };
  // One more try, then it counts as failed: a missing offer mustn't look like there isn't one.
  var twice = function (fn) { return fn().catch(function () { return new Promise(function (r) { setTimeout(r, 900); }).then(fn); }); };

  function load(ethers, ro) {
    if (cache && Date.now() - cache.at <= KEEP_MS) return cache.list;
    var list = Promise.race([read(ethers, ro), new Promise(function (_, no) { setTimeout(function () { no(new Error("timeout")); }, 9000); })])
      .catch(function (e) { cache = null; throw e; }); // a failed answer isn't kept
    cache = { at: Date.now(), list: list };
    return list;
  }
  async function read(ethers, ro) {
    var c = new ethers.Contract(HANDSHAKE, ABI, ro);
    var top = await Promise.all([twice(function () { return c.totalOffers(); }), twice(function () { return c.paused(); })]);
    if (top[1]) return [];
    var total = Number(top[0]), ids = Array.from({ length: Math.min(LOOK, total) }, function (_, i) { return total - i; });
    var rows = await Promise.all(ids.map(function (id) { return twice(function () { return c.getOffer(id); }).then(function (o) { return { id: id, o: o }; }); }));
    var open = rows.filter(function (r) { return Number(r.o.status) === 1; });
    var ready = await Promise.all(open.map(function (r) { return twice(function () { return c.offerReady(r.id); }); })); // backed by the maker, not ended
    return open.filter(function (_, i) { return ready[i]; }).map(function (r) {
      return { id: r.id, maker: r.o.maker, taker: r.o.taker, token: r.o.token, makerGivesNative: r.o.makerGivesNative, amountNative: r.o.amountNative, amountToken: r.o.amountToken, expiresAt: Number(r.o.expiresAt), feeBps: Number(r.o.feeBpsAtCreation) };
    });
  }
  // The offers this person could fill. from / to: a token's address, or null for BDAG. pay and get are what leaves and
  // reaches their wallet; Handshake's fee always comes out of the BDAG side.
  function offersFor(list, q) {
    if (!!q.from === !!q.to) return [];
    var token = q.from || q.to, now = q.now || Date.now() / 1000;
    return list.filter(function (o) {
      return same(o.token, token) && o.makerGivesNative === !!q.from && (same(o.taker, ZERO) || (q.me && same(o.taker, q.me))) && !(q.me && same(o.maker, q.me)) && !(o.expiresAt && o.expiresAt <= now);
    }).map(function (o) {
      return { id: o.id, pay: q.from ? o.amountToken : o.amountNative, get: q.from ? o.amountNative - (o.amountNative * BigInt(o.feeBps)) / 10000n : o.amountToken };
    }).filter(function (o) { return o.pay > 0n && o.get > 0n; });
  }
  // In percent. null: the pool can't fill that size.
  function betterBy(get, pool) { return pool > 0n ? Number((get * 1000000n) / pool - 1000000n) / 10000 : null; }
  // Which one to show. Offers can't be part-filled, so once an amount is typed only the ones near it, or that the wallet can
  // pay for, count. One that's worse than the pool is only worth a word if it's close.
  function pick(rows, amountIn, balance) {
    var score = function (r) { return r.better === null ? Infinity : r.better; };
    return rows.filter(function (r) {
      return (!(amountIn > 0n) || r.pay <= amountIn * 2n || (balance != null && balance >= r.pay)) && (r.better === null || r.better >= 0.1 || (amountIn > 0n && r.better > -5));
    }).sort(function (a, b) { return score(a) === score(b) ? b.id - a.id : score(b) > score(a) ? 1 : -1; })[0] || null;
  }
  root.HSOffers = { load: load, offersFor: offersFor, betterBy: betterBy, pick: pick, url: function (id) { return "https://handshakeotc.fyi/desk/#c=4.1&offer=" + id; } };
})(typeof window !== "undefined" ? window : globalThis);
