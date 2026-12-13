/* Your approvals: lists token allowances a wallet has left open to Reef, Nodal or Handshake on chain 1404,
 * and revokes any of them (approve(spender, 0)). Shared by reefdex.fyi, nodaldex.fyi and handshakeotc.fyi.
 * Read-only until the user presses Revoke; nothing here ever approves anything.
 *
 * window.UWApprovals.mount(el, { ethers, getReadProvider, getSigner, getAccount, app })
 * getReadProvider and getSigner may return a value or a promise; ethers needs only Contract and formatUnits.
 */
(function () {
  "use strict";
  var FACTORY = "0x9603042044b6B1A1637c508F731ba01219142239";
  var WBDAG = "0x62ba5c4F067989a7f6644488C875bEa69Bfa1FBA";
  var SPENDERS = [
    { address: "0xbd6fbA41Ab84292163A599510a12d6Bf8B7CCc76", app: "Reef", label: "Reef router" },
    { address: "0xA06f8a856896aA1836f04F758C1E5Ac5dbe24672", app: "Nodal", label: "Nodal router" },
    { address: "0xDf55Ac60F6436CD06b221b4Fd7252990EFC5C040", app: "Handshake", label: "Handshake",
      note: "This approval may cover your open Handshake offers. Revoking it means they can't be filled, so cancel those offers first if you no longer want them." },
    { address: "0x7E13D7dC4B35a5a1681Ecb4237580A7d90aeAffe", app: "Handshake", label: "Handshake v4 (retired)" },
    { address: "0xD907701A2D96f7D0E7596b02737C9F36446cf5CA", app: "Handshake", label: "Handshake v3 (retired)" },
  ];
  var MAX_PAIRS = 80, CHUNK = 20, UNLIMITED = 1n << 200n;
  var ERC20 = ["function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)",
    "function symbol() view returns (string)", "function decimals() view returns (uint8)"];
  var FACTORY_ABI = ["function allPairsLength() view returns (uint256)", "function allPairs(uint256) view returns (address)"];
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
  async function discoverTokens(E, ro) {
    var f = new E.Contract(FACTORY, FACTORY_ABI, ro);
    var n = Math.min(MAX_PAIRS, Number(await f.allPairsLength()));
    var idx = []; for (var i = 0; i < n; i++) idx.push(i);
    var pairs = await inChunks(idx, function (i) { return f.allPairs(i); });
    var sides = await inChunks(pairs, function (p) {
      var c = new E.Contract(p, PAIR_ABI, ro);
      return Promise.all([c.token0(), c.token1()]).catch(function () { return []; });
    });
    var seen = {}, list = [];
    function add(a, lp) { var k = a.toLowerCase(); if (!seen[k]) { seen[k] = 1; list.push({ address: a, lp: lp || null }); } }
    add(WBDAG);
    sides.forEach(function (s) { s.forEach(function (a) { add(a); }); });
    pairs.forEach(function (p, i) { add(p, sides[i]); });
    return list;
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
      '<p>Approvals from older versions or other apps can stay open after you trade. Check for any left open to Reef, Nodal or Handshake, and revoke the ones you don\'t need.</p>' +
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
        var tokens = await discoverTokens(E, ro);
        var jobs = [];
        tokens.forEach(function (t) { SPENDERS.forEach(function (s) { jobs.push({ t: t, s: s }); }); });
        var vals = await inChunks(jobs, function (j) {
          return new E.Contract(j.t.address, ERC20, ro).allowance(account, j.s.address).catch(function () { return 0n; });
        });
        var open = jobs.map(function (j, i) { return { t: j.t, s: j.s, v: vals[i] }; }).filter(function (r) { return r.v > 0n; });
        if (!open.length) { out.innerHTML = '<p class="ok">\u2713 No approvals left open to Reef, Nodal or Handshake. Checked ' + tokens.length + ' tokens and LP tokens.</p>'; return; }
        var meta = await inChunks(open, function (r) { return describe(E, ro, r.t); });
        out.innerHTML = '<ul>' + open.map(function (r, i) {
          var m = meta[i], unl = r.v >= UNLIMITED;
          var amt = unl ? '<span class="amt unl">Unlimited</span>' : '<span class="amt">' + esc(Number(E.formatUnits(r.v, m.decimals)).toLocaleString(undefined, { maximumFractionDigits: 6 })) + ' ' + esc(m.name) + '</span>';
          return '<li data-i="' + i + '"><div><b>' + esc(m.name) + '</b> \u2192 ' + esc(r.s.label) + amt + '</div><button type="button">Revoke</button>' +
            (r.s.note ? '<small>' + esc(r.s.note) + '</small>' : '') + '</li>';
        }).join("") + '</ul><p>Revoking sets the allowance to 0. It costs a little gas and never moves your tokens.</p>';
        out.querySelectorAll("li button").forEach(function (b) {
          b.onclick = async function () {
            var E = cfg.ethers || window.ethers, r = open[Number(b.parentNode.dataset.i)], signer = await Promise.resolve(cfg.getSigner()).catch(function () { return null; });
            if (!signer) { b.textContent = "Connect wallet"; return; }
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
