/* Reef's header on every page outside the app (22 Dec 2026): logo menu, theme switch and network status. */
(function () {
  var btn = document.getElementById("brandBtn"), menu = document.getElementById("appMenu");
  var close = function () { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute("aria-expanded", menu.hidden ? "false" : "true"); });
  document.addEventListener("click", function (e) { if (!menu.hidden && !menu.contains(e.target)) close(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  var root = document.documentElement, tb = document.getElementById("themeBtn"), mq = matchMedia("(prefers-color-scheme: light)");
  var SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
  var now = function () { return root.dataset.theme || (mq.matches ? "light" : "dark"); };
  var paint = function () { var l = now() === "light"; tb.innerHTML = l ? MOON : SUN; tb.setAttribute("aria-label", l ? "Switch to dark mode" : "Switch to light mode"); };
  tb.addEventListener("click", function () { var n = now() === "light" ? "dark" : "light"; root.dataset.theme = n; try { localStorage.setItem("theme", n); } catch (e) {} paint(); });
  if (mq.addEventListener) mq.addEventListener("change", paint);
  paint();
})();
(function () {
  var badge = document.getElementById("rpcBadge"), txt = document.getElementById("rpcTxt");
  var FALLBACK = ["https://rpc.community.bdag-us.org", "https://rpc.capedag.com", "https://rpc.bdagexplorer.com"];
  function block(url) {
    var c = new AbortController(); setTimeout(function () { c.abort(); }, 5000);
    return fetch(url, { method: "POST", headers: { "content-type": "application/json" }, signal: c.signal,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }) })
      .then(function (r) { return r.json(); }).then(function (j) { var n = parseInt(j.result, 16); if (!(n > 0)) throw 0; return n; });
  }
  function show(ok, usable, total, n) {
    badge.classList.toggle("ok", ok); badge.classList.toggle("bad", !ok);
    badge.title = "BlockDAG network status: tap to see every public RPC"; txt.textContent = ok ? (total ? usable + "/" + total + " RPCs" : "RPC live") : "RPC slow";
  }
  var c = new AbortController(); setTimeout(function () { c.abort(); }, 5000);
  fetch("https://www.nodaldex.fyi/api/rpcs", { headers: { accept: "application/json" }, signal: c.signal })
    .then(function (r) { return r.json(); })
    .then(function (j) { var list = (j && j.rpcs) || []; var use = list.filter(function (r) { return r && r.usable; }).map(function (r) { return r.url; }); return { use: use, total: list.length }; })
    .catch(function () { return { use: FALLBACK, total: 0 }; })
    .then(function (f) {
      var urls = f.use.length ? f.use : FALLBACK, i = 0;
      (function next() {
        if (i >= urls.length) return show(false, f.use.length, f.total, 0);
        block(urls[i++]).then(function (n) { show(true, f.use.length, f.total, n); }, next);
      })();
    });
})();
