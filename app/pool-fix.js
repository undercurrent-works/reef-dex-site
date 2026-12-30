"use strict";
// A new pool that somebody "blocked": anyone can create an empty pair, send it a speck of one token and call sync(). The router
// then sees one side at zero and refuses the first real deposit. (Ordinary Uniswap v2 behaviour. Reef's launch contracts seed the
// pair directly, so they aren't affected.) While nobody owns a share of the pool, the way out needs no special contract: send it a
// matching speck of the other token, call sync(), and the router works again at the price the depositor chose.
// Nothing is given away: with no shares yet, whatever is in the pair becomes part of the first deposit.
const PoolFix = (() => {
  const MIN = 1000n;      // the smaller speck, in the token's smallest units: rounding moves the price by 0.05% at most
  const SHARE = 1000n;    // never send more than 1/1000 of what the person is depositing
  const near = (x, y) => { const d = x > y ? x - y : y - x; return d * 500n <= (x > y ? x : y); }; // within 0.2%
  // have: what the pair holds of A and B. want: the deposit, which sets the price. Returns what to send, or { tooMuch: true }.
  function plan(haveA, haveB, wantA, wantB) {
    if (!(wantA > 0n && wantB > 0n) || haveA < 0n || haveB < 0n) throw new Error("amounts");
    if (haveA === 0n && haveB === 0n) return { sendA: 0n, sendB: 0n };
    if (haveA > 0n && haveB > 0n && near(haveA * wantB, haveB * wantA)) return { sendA: 0n, sendB: 0n };
    const round = (n, d) => (n + d / 2n) / d;
    let a = haveA, b = round(haveA * wantB, wantA), made = b;                              // keep A, work out B
    if (haveA === 0n || b < haveB) { b = haveB; a = round(haveB * wantA, wantB); made = a; } // or keep B, work out A
    if (made < MIN || a < haveA || b < haveB) { // too small to hold the price: scale both sides up
      const up = (n, d) => (n + d - 1n) / d, k = [up(MIN * wantA, wantA < wantB ? wantA : wantB), up(MIN * wantB, wantA < wantB ? wantA : wantB)];
      a = k[0]; b = k[1];
      if (a < haveA) { a = haveA; b = round(a * wantB, wantA); }
      if (b < haveB) { b = haveB; a = round(b * wantA, wantB); }
    }
    const sendA = a > haveA ? a - haveA : 0n, sendB = b > haveB ? b - haveB : 0n;
    return sendA * SHARE > wantA || sendB * SHARE > wantB ? { tooMuch: true } : { sendA, sendB };
  }
  // What's left to deposit afterwards, in exactly the pool's own proportion, so the router takes all of it.
  function rest(resA, resB, leftA, leftB) {
    const b = (leftA * resB) / resA;
    return b <= leftB ? [leftA, b] : [(leftB * resA) / resB, leftB];
  }
  return { plan, rest, near };
})();
if (typeof module !== "undefined") module.exports = PoolFix;
