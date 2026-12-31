// Steady reads (31 Dec 2026). Loaded right after ethers on every page that reads the chain.
(function () {
  "use strict";
  const P = window.ethers && window.ethers.JsonRpcProvider && window.ethers.JsonRpcProvider.prototype;
  if (!P || P.steady || typeof P._send !== "function") return;
  P.steady = true;
  // BlockDAG's public nodes answer only so many reads at once. A busy one refuses some of them ("rate limit exceeded"), and a
  // batch bigger than it allows is refused whole. A page then used to leave things out, or say there was nothing there.
  // This splits big batches and asks again for the refused reads only, waiting a little longer each time. A real answer,
  // including a contract saying no, is passed on at once. Only the pages' own reads come through here: a connected wallet
  // has its own provider, and no transaction is ever sent or repeated by this.
  const TRIES = 7, refused = (r) => !!(r && r.error) && (r.error.code === 429 || r.error.code === -32005 || r.error.code === -32029 || /rate limit|too many requests|request limit/i.test(r.error.message || ""))
    && !/more than|results|block range|logs/i.test(r.error.message || "");
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const first = P._send;
  P._send = async function (payload) {
    const all = Array.isArray(payload) ? payload : [payload], got = new Map(), no = new Map();
    let left = all, odd = null, most = 50; // the smallest public limit is 20 (escrowhubs), then 50
    try { if (/escrowhubs/.test(this._getConnection().url)) most = 20; } catch (e) { /* keep 50 */ }
    for (let i = 0; left.length && i < TRIES; i++) {
      if (i) { await wait(200 * 1.7 ** (i - 1) + Math.random() * 200); if (this.destroyed) break; most = Math.min(most, 20); }
      let again = false;
      for (let k = 0; k < left.length; k += most) {
        const part = left.slice(k, k + most); let back;
        try { back = await first.call(this, part.length === 1 ? part[0] : part); } catch (e) {
          const code = e && e.response && e.response.statusCode;
          if (part.length <= 20 || (code !== 400 && code !== 413)) throw e;
          most = 20; again = true; break; // this node takes smaller batches than we thought
        }
        for (const r of back) { if (r && r.id != null) (refused(r) ? no : got).set(r.id, r); else odd = r; }
      }
      left = left.filter((q) => !got.has(q.id));
      if (!again && left.length && !left.some((q) => no.has(q.id))) break; // no answer at all isn't a refusal: let the page's own fallback act
    }
    const out = all.map((q) => got.get(q.id) || no.get(q.id)).filter(Boolean);
    return out.length || !odd ? out : [odd];
  };
})();
