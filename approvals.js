/* Your approvals: lists token allowances a wallet has left open to Reef, Reef Lock, Nodal or Handshake on chain 1404,
 * and revokes any of them (approve(spender, 0)). Shared by reefdex.fyi, nodaldex.fyi and handshakeotc.fyi.
 * Read-only until the user presses Revoke; nothing here ever approves anything.
 * An approval that backs open Handshake offers says so, and has to be pressed twice (30 Dec 2026).
 *
 * Tokens checked: every token with a Reef pool (and its LP token), plus tokens the wallet holds and tokens it has
 * sent an approve() for, both from the explorer. A read that fails is reported as "couldn't check", never as zero.
 *
 * window.UWApprovals.mount(el, { ethers, getReadProvider, getSigner, getAccount, app, explorerApi? })
 * getReadProvider and getSigner may return a value or a promise; ethers needs only Contract and formatUnits.
 */
(function () {
  "use strict";
  var FACTORY = "0x9603042044b6B1A1637c508F731ba01219142239";
  var WBDAG = "0x62ba5c4F067989a7f6644488C875bEa69Bfa1FBA";
  var SPENDERS = [
    { address: "0xbd6fbA41Ab84292163A599510a12d6Bf8B7CCc76", app: "Reef", label: "Reef router" },
    { address: "0xd999d2e6efc1d30143e23c3cc736adedff95c2a1", app: "Reef", label: "Reef Lock",
      note: "Reef Lock only needs this while you create a lock. If no lock is in progress, it's safe to revoke." },
    { address: "0xA94718d1C312DC741f2D6eEb27eC037615439662", app: "Nodal", label: "Nodal router" },
    { address: "0x085f21378683Ca64425c39d751ce44DDe890137D", app: "Nodal", label: "Nodal router v2 (retired)",
      note: "Nodal moved to a new router on 27 Dec 2026. The old one isn't used any more, so it's safe to revoke." },
    { address: "0xA06f8a856896aA1836f04F758C1E5Ac5dbe24672", app: "Nodal", label: "Nodal router v1 (retired)",
      note: "Nodal moved to a new router on 22 Dec 2026. The old one isn't used any more, so it's safe to revoke." },
    { address: "0xDf55Ac60F6436CD06b221b4Fd7252990EFC5C040", app: "Handshake", label: "Handshake", offers: true,
      note: "This approval may cover your open Handshake offers. Revoking it means they can't be filled, so cancel those offers first if you no longer want them." },
    { address: "0x7E13D7dC4B35a5a1681Ecb4237580A7d90aeAffe", app: "Handshake", label: "Handshake v4 (retired)" },
    { address: "0xD907701A2D96f7D0E7596b02737C9F36446cf5CA", app: "Handshake", label: "Handshake v3 (retired)" },
  ];
  var MAX_PAIRS = 80, MAX_TOKENS = 300, CHUNK = 20, UNLIMITED = 1n << 200n;
  var EXPLORER_API = "https://explorer.east.bdag-us.org/api/v2";
  var ERC20 = ["function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)",
    "function symbol() view returns (string)", "function decimals() view returns (uint8)"];
  var FACTORY_ABI = ["function allPairsLength() view returns (uint256)", "function allPairs(uint256) view returns (address)"];
  var OFFERS_ABI = ["function committed(address,address) view returns (uint256)"]; // what a maker's open offers promise in one token
  var PAIR_ABI = ["function token0() view returns (address)", "function token1() view returns (address)"];

  var CSS = ".uwa{margin-top:14px;border:1px solid var(--line2,rgba(127,127,127,.25));border-radius:12px;padding:14px 16px;font-size:13.5px}" +
    ".uwa summary{cursor:pointer;font-weight:600;list-style:none;display:flex;align-items:center;gap:8px}.uwa summary::-webkit-details-marker{display:none}" +
    ".uwa summary::after{content:'\\25BE';margin-left:auto;opacity:.6}.uwa[open] summary::after{transform:rotate(180deg)}" +
    ".uwa p{margin:8px 0;color:var(--muted,inherit);opacity:.95;line-height:1.5}" +
    ".uwa .uwa-go{margin-top:4px;padding:8px 14px;border-radius:9px;border:1px solid var(--line2,rgba(127,127,127,.35));background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}" +
    ".uwa .uwa-go:disabled{opacity:.55;cursor:default}" +
    ".uwa ul{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:8px}" +
    ".uwa li{display:grid;grid-template-columns:1fr auto;gap:4px 12px;align-items:center;padding:10px 12px;border-radius:10px;background:rgba(127,127,127,.08)}" +
    ".uwa li b{font-weight:600}.uwa li small{grid-column:1/-1;color:var(--sfwarn,#d9a441);line-height:1.45}" +
    ".uwa li .amt{display:block;color:var(--muted,inherit);font-size:12.5px;margin-top:2px}.uwa li .unl{color:var(--sfwarn,#d9a441)}" +
    ".uwa li button{padding:7px 12px;border-radius:8px;border:1px solid var(--coral,#c23a5e);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}" +
    ".uwa li button:disabled{opacity:.5;cursor:default}.uwa .ok{color:var(--good,#3fbf83)}.uwa .err{color:var(--ember,#e5624a)}";

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  async function inChunks(items, fn) {
    var out = [];
    for (var i = 0; i < items.length; i += CHUNK) out = out.concat(await Promise.all(items.slice(i, i + CHUNK).map(fn)));
    return out;
  }

  // Every token that can be traded on chain 1404's DEX, plus its LP tokens, found from Reef's factory.
  // A pair whose tokens can't be read is counted as a gap, not dropped silently.
  async function discoverTokens(E, ro) {
    var f = new E.Contract(FACTORY, FACTORY_ABI, ro);
    var n = Math.min(MAX_PAIRS, Number(await f.allPairsLength()));
    var idx = []; for (var i = 0; i < n; i++) idx.push(i);
    var pairs = await inChunks(idx, function (i) { return f.allPairs(i); });
    var gaps = 0;
    var sides = await inChunks(pairs, function (p) {
      var c = new E.Contract(p, PAIR_ABI, ro);
      return Promise.all([c.token0(), c.token1()]).catch(function () { gaps++; return []; });
    });
    var seen = {}, list = [];
    function add(a, lp) { var k = a.toLowerCase(); if (!seen[k]) { seen[k] = 1; list.push({ address: a, lp: lp || null }); } }
    add(WBDAG);
    sides.forEach(function (s) { s.forEach(function (a) { add(a); }); });
    pairs.forEach(function (p, i) { add(p, sides[i] && sides[i].length === 2 ? sides[i] : null); });
    return { list: list, add: add, pairGaps: gaps };
  }

  // Tokens outside Reef's pools: ones the wallet holds now, and ones it has sent an approve() to (from the explorer).
  // Returns false if the explorer couldn't be read, so the result can say what wasn't covered.
  async function explorerTokens(api, account, add) {
    function get(path) { return fetch(api + path, { signal: AbortSignal.timeout(12000) }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); }
    async function pages(path, take, maxPages) {
      var q = "", n = 0;
      while (n < maxPages) {
        var j = await get(path + q); (j.items || []).forEach(take); n++;
        if (!j.next_page_params) return true;
        q = (path.indexOf("?") < 0 ? "?" : "&") + new URLSearchParams(j.next_page_params).toString();
      }
      return true;
    }
    var A = account.toLowerCase();
    try {
      await pages("/addresses/" + A + "/tokens?type=ERC-20", function (x) { var t = x.token || {}; var a = t.address_hash || t.address; if (a) add(a); }, 4);
      await pages("/addresses/" + A + "/transactions?filter=from", function (x) {
        var input = String(x.raw_input || "");
        if ((x.method === "approve" || input.slice(0, 10) === "0x095ea7b3") && x.to && (x.to.hash || x.to.address_hash)) add(x.to.hash || x.to.address_hash);
      }, 6);
      return true;
    } catch (e) { return false; }
  }

  async function describe(E, ro, tok) {
    var c = new E.Contract(tok.address, ERC20, ro);
    var sym = function (a) { return new E.Contract(a, ERC20, ro).symbol().catch(function () { return a.slice(0, 6) + "\u2026"; }); };
    var dec = await c.decimals().then(Number).catch(function () { return 18; });
    var name = tok.lp && tok.lp.length === 2 ? "LP " + (await sym(tok.lp[0])) + "/" + (await sym(tok.lp[1])) : await sym(tok.address);
    return { name: name, decimals: dec };
  }

  function mount(el, cfg) {
    if (!el || el.dataset.uwa) return;
    el.dataset.uwa = "1";
    if (!document.getElementById("uwa-css")) { var st = document.createElement("style"); st.id = "uwa-css"; st.textContent = CSS; document.head.appendChild(st); }
    el.innerHTML = '<details class="uwa"><summary>Your approvals</summary>' +
      '<p>Approvals from older versions or other apps can stay open after you trade. Check for any left open to Reef, Reef Lock, Nodal or Handshake, and revoke the ones you don\'t need.</p>' +
      '<button type="button" class="uwa-go">Check my approvals</button><div class="uwa-out" aria-live="polite"></div></details>';
    var btn = el.querySelector(".uwa-go"), out = el.querySelector(".uwa-out");

    async function check() {
      var E = cfg.ethers || window.ethers, account = cfg.getAccount();
      if (!E) { out.innerHTML = '<p class="err">The page is still loading. Try again in a moment.</p>'; return; }
      if (!account) { out.innerHTML = '<p>Connect your wallet first, then check again.</p>'; return; }
      var ro = await Promise.resolve(cfg.getReadProvider()).catch(function () { return null; });
      if (!ro) { out.innerHTML = '<p class="err">Couldn\'t reach the network. Try again in a moment.</p>'; return; }
      btn.disabled = true; btn.textContent = "Checking\u2026"; out.innerHTML = "<p>Reading your allowances from the chain\u2026</p>";
      try {
        var found = await discoverTokens(E, ro);
        var explorerOk = await explorerTokens(cfg.explorerApi || EXPLORER_API, account, found.add);
        var tokens = found.list.slice(0, MAX_TOKENS), cutOff = found.list.length - tokens.length;
        var jobs = [];
        tokens.forEach(function (t) { SPENDERS.forEach(function (s) { jobs.push({ t: t, s: s }); }); });
        var FAIL = {};
        var vals = await inChunks(jobs, function (j) {
          return new E.Contract(j.t.address, ERC20, ro).allowance(account, j.s.address).catch(function (e) {
            // A token that reverts allowance() isn't a working ERC-20 here; anything else (timeouts, node errors) is a gap.
            return e && e.code === "CALL_EXCEPTION" ? 0n : FAIL;
          });
        });
        var failedTokens = {}; jobs.forEach(function (j, i) { if (vals[i] === FAIL) failedTokens[j.t.address.toLowerCase()] = 1; });
        var nFailed = Object.keys(failedTokens).length;
        // What this check did NOT cover, said plainly so a clean result is never read as more than it is.
        var gaps = [];
        if (nFailed) gaps.push(nFailed + " token" + (nFailed > 1 ? "s" : "") + " couldn't be read");
        if (found.pairGaps) gaps.push(found.pairGaps + " Reef pool" + (found.pairGaps > 1 ? "s" : "") + " couldn't be read");
        if (!explorerOk) gaps.push("the explorer didn't answer, so only tokens with a Reef pool were checked");
        if (cutOff > 0) gaps.push(cutOff + " more tokens weren't checked (limit " + MAX_TOKENS + ")");
        var gapTxt = gaps.length ? '<p class="err">Not a full check: ' + esc(gaps.join("; ")) + '. Try again in a moment, or check the token on the explorer.</p>' : "";
        var open = jobs.map(function (j, i) { return { t: j.t, s: j.s, v: vals[i] }; }).filter(function (r) { return r.v !== FAIL && r.v > 0n; });
        if (!open.length) {
          out.innerHTML = gaps.length ? '<p>No open approvals found on the ' + (tokens.length - nFailed) + ' tokens that could be read.</p>' + gapTxt
            : '<p class="ok">\u2713 No approvals left open to Reef, Reef Lock, Nodal or Handshake on the ' + tokens.length + ' tokens checked: every token with a Reef pool, plus tokens this wallet holds or has approved.</p>';
          return;
        }
        var meta = await inChunks(open, function (r) { return describe(E, ro, r.t); });
        // How much of each Handshake approval is promised to open offers. null: couldn't be read, so the general note stays.
        await inChunks(open, async function (r) {
          r.promised = r.s.offers ? await new E.Contract(r.s.address, OFFERS_ABI, ro).committed(account, r.t.address).catch(function () { return null; }) : 0n;
        });
        function num(v, m) { return Number(E.formatUnits(v, m.decimals)).toLocaleString(undefined, { maximumFractionDigits: 6 }) + " " + m.name; }
        function note(r, m) {
          if (!r.s.offers || r.promised === null) return r.s.note || "";
          return r.promised > 0n ? "In use: your open Handshake offers promise " + num(r.promised, m) + ". If you revoke this, nobody can fill them until you approve again."
            : "No open Handshake offer needs this, so it's safe to revoke.";
        }
        out.innerHTML = '<ul>' + open.map(function (r, i) {
          var m = meta[i], unl = r.v >= UNLIMITED;
          var amt = unl ? '<span class="amt unl">Unlimited</span>' : '<span class="amt">' + esc(Number(E.formatUnits(r.v, m.decimals)).toLocaleString(undefined, { maximumFractionDigits: 6 })) + ' ' + esc(m.name) + '</span>';
          return '<li data-i="' + i + '"><div><b>' + esc(m.name) + '</b> \u2192 ' + esc(r.s.label) + amt + '</div><button type="button">Revoke</button>' +
            (note(r, m) ? '<small>' + esc(note(r, m)) + '</small>' : '') + '</li>';
        }).join("") + '</ul><p>Revoking sets the allowance to 0. It costs a little gas and never moves your tokens.</p>' + gapTxt;
        out.querySelectorAll("li button").forEach(function (b) {
          b.onclick = async function () {
            var E = cfg.ethers || window.ethers, r = open[Number(b.parentNode.dataset.i)], signer = await Promise.resolve(cfg.getSigner()).catch(function () { return null; });
            if (!signer) { b.textContent = "Connect wallet"; return; }
            if (r.promised !== 0n && !b.dataset.sure) { // it backs open offers (or we couldn't check): ask once more
              b.dataset.sure = "1"; b.textContent = r.promised ? "Stop my offers and revoke" : "Revoke anyway"; return;
            }
            b.disabled = true; b.textContent = "Confirm in wallet\u2026";
            try {
              var tx = await new E.Contract(r.t.address, ERC20, signer).approve(r.s.address, 0);
              b.textContent = "Revoking\u2026"; await tx.wait();
              b.textContent = "Revoked \u2713"; b.style.borderColor = "var(--good,#3fbf83)";
            } catch (e) { b.disabled = false; b.textContent = "Revoke"; }
          };
        });
      } catch (e) {
        out.innerHTML = '<p class="err">Couldn\'t finish the check (' + esc((e && (e.shortMessage || e.message)) || "network error").slice(0, 120) + '). Try again in a moment.</p>';
      } finally { btn.disabled = false; btn.textContent = "Check again"; }
    }
    btn.onclick = check;
  }
  window.UWApprovals = { mount: mount, SPENDERS: SPENDERS };
})();
