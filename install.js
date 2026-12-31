"use strict";
/* Reef and Nodal on the home screen (31 Dec 2026). Shared by both sites; only the settings differ.
   The installed app is this same website in its own window, with the same address and the same code. Nothing is kept for
   offline use on purpose: an old price or an old balance is worse than none.
   window.INSTALL.open() shows how to install. A link ending in #install does the same. */
(function () {
  var C = { name: "Reef", host: "reefdex.fyi", icon: "/assets/favicon-192.png?v=3", link: "Reef on your phone",
    vars: "--i-bg:var(--raised,#12262c);--i-line:var(--line2,rgba(150,210,225,.22));--i-ink:var(--text,#e7f3f5);--i-dim:var(--muted,#a6c4ca);--i-accent:var(--tide,#0a71a1);--i-on:#fff" };
  var ua = navigator.userAgent, IOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), PHONE = IOS || /Android/i.test(ua);
  var APP = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  var root = document.documentElement, ask = null; // ask: the browser's own install question, kept until someone wants it
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };

  // The strip behind the phone's clock follows the page's own colour, light or dark.
  if (!document.querySelector('meta[name="theme-color"]')) {
    var tc = document.createElement("meta"); tc.name = "theme-color"; document.head.appendChild(tc);
    var paint = function () { var s = getComputedStyle(root), v = (s.getPropertyValue("--n-bg") || s.getPropertyValue("--bg")).trim(); if (v) tc.content = v; };
    new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    matchMedia("(prefers-color-scheme: light)").addEventListener("change", paint);
    if (document.readyState === "complete") paint(); else addEventListener("load", function () { paint(); setTimeout(paint, 1200); }); // Nodal draws its colours a moment after the page loads
  }
  if (APP) return void (window.INSTALL = { app: true, open: function () {} });

  function css() {
    if (document.getElementById("ins-css")) return;
    var s = document.createElement("style"); s.id = "ins-css";
    s.textContent = ".ins-dlg,.ins-card{" + C.vars + ";box-sizing:border-box;font:400 15px/1.5 'Instrument Sans',system-ui,sans-serif;color:var(--i-ink);background:var(--i-bg);border:1px solid var(--i-line)}" +
      ".ins-dlg *,.ins-card *{box-sizing:border-box}.ins-dlg{width:min(420px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;margin:auto;padding:22px;border-radius:18px}.ins-dlg:focus{outline:none}.ins-dlg::backdrop{background:rgba(4,8,14,.62)}" +
      ".ins-head{display:flex;align-items:center;gap:12px;margin:0 40px 14px 0}.ins-head img,.ins-card img{width:48px;height:48px;border-radius:12px;flex:none}.ins-head b{font-size:18px;line-height:1.3;font-weight:600}" +
      ".ins-dlg p{margin:0 0 12px;color:var(--i-dim);font-size:15px}.ins-dlg p b,.ins-dlg li b{color:var(--i-ink);font-weight:600}.ins-dlg ol{margin:0 0 14px;padding:0 0 0 22px;color:var(--i-dim)}.ins-dlg li{margin:0 0 6px}" +
      ".ins-go{display:block;width:100%;min-height:48px;margin:4px 0 14px;border:0;border-radius:12px;background:var(--i-accent);color:var(--i-on);font:600 16px/1.2 'Instrument Sans',system-ui,sans-serif;cursor:pointer}" +
      ".ins-x{position:absolute;right:10px;top:10px;width:44px;height:44px;min-height:0;margin:0;padding:0;border:0;border-radius:10px;background:none;color:var(--i-dim);font:400 24px/1 system-ui;cursor:pointer;box-shadow:none}.ins-note{border-top:1px solid var(--i-line);padding-top:12px;margin:0!important;font-size:14px!important}" +
      ".ins-card{position:fixed;z-index:45;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));display:flex;align-items:center;gap:12px;padding:10px 8px 10px 12px;border-radius:16px;box-shadow:0 12px 32px rgba(0,0,0,.35)}.ins-card span{flex:1;min-width:0}.ins-card b{display:block;font-weight:600}.ins-card small{display:block;color:var(--i-dim);font-size:13px;line-height:1.35}" +
      ".ins-card .go{flex:none;min-height:40px;margin:0;padding:0 14px;border:0;border-radius:10px;background:var(--i-accent);color:var(--i-on);font:600 14px/1 'Instrument Sans',system-ui,sans-serif;cursor:pointer}.ins-card .ins-x{position:static;flex:none;width:36px}" +
      ".ins-dlg button:focus-visible,.ins-card button:focus-visible{outline:2px solid var(--i-accent);outline-offset:2px}";
    document.head.appendChild(s);
  }
  var img = '<img src="' + C.icon + '" alt="" width="48" height="48">';
  function steps() {
    if (PHONE && window.ethereum) return "<p>You're inside a wallet's own browser, which can't add apps. Open <b>" + C.host + "</b> in " + (IOS ? "Safari" : "Chrome") + ", then choose this again.</p>";
    if (ask) return '<p>It opens in its own window, with its own icon. It takes almost no space.</p><button type="button" class="ins-go" data-go>Install</button>';
    if (IOS) return "<ol><li>In <b>Safari</b>, press the <b>Share</b> button (a square with an arrow pointing up).</li><li>Choose <b>Add to Home Screen</b>. You may need to scroll down.</li><li>Press <b>Add</b>.</li></ol>";
    if (PHONE) return "<ol><li>Open your browser's menu (three dots or lines).</li><li>Choose <b>Install app</b> or <b>Add to Home screen</b>.</li></ol>";
    return "<p>On your phone, open <b>" + C.host + "</b>, then choose <b>" + C.link + "</b> in the menu. On a computer, Chrome and Edge can show an install button in the address bar.</p>";
  }
  function open() {
    css(); hide();
    var d = document.createElement("dialog"); d.className = "ins-dlg"; d.tabIndex = -1; d.setAttribute("aria-label", C.link);
    d.innerHTML = '<div class="ins-head">' + img + "<b>" + C.name + ' on your home screen</b></div><button type="button" class="ins-x" aria-label="Close">&times;</button>' + steps() +
      "<p><b>Your wallet stays in its own app.</b> When you connect, choose WalletConnect and approve there.</p>" +
      '<p class="ins-note"><b>We\'re not in the App Store or on Google Play.</b> If you see a ' + C.name + " app there, it isn't ours: don't use it.</p>";
    d.addEventListener("click", function (e) {
      if (e.target.closest("[data-go]") && ask) { var a = ask; ask = null; d.close(); a.prompt(); if (a.userChoice) a.userChoice.then(function (r) { if (r && r.outcome === "accepted") set(KEY, "done"); }); }
      else if (e.target === d || e.target.closest(".ins-x")) d.close();
    });
    d.addEventListener("close", function () { d.remove(); });
    document.body.appendChild(d); d.showModal(); d.focus({ preventScroll: true });
  }

  // One small card, on a phone, from the second visit on, until it's closed. Never inside a wallet's browser.
  var KEY = "install.card", card = null, ready = false;
  function hide(forGood) { if (forGood) set(KEY, "done"); if (card) { card.remove(); card = null; } }
  function offer() {
    if (!ready || card || !PHONE || window.ethereum || get(KEY) === "done" || !(ask || IOS) || document.querySelector("dialog[open]")) return;
    css(); card = document.createElement("div"); card.className = "ins-card"; card.setAttribute("role", "region"); card.setAttribute("aria-label", C.link);
    card.innerHTML = img + "<span><b>" + C.name + ' on your home screen</b><small>Opens like an app</small></span><button type="button" class="go">How</button><button type="button" class="ins-x" aria-label="Don\'t show this again">&times;</button>';
    if (ask) card.querySelector(".go").textContent = "Add";
    card.addEventListener("click", function (e) { if (e.target.closest(".go")) { hide(true); open(); } else if (e.target.closest(".ins-x")) hide(true); });
    document.body.appendChild(card);
  }
  var visits = Number(get("install.visits")) || 0, fresh = true;
  try { fresh = !sessionStorage.getItem("install.seen"); sessionStorage.setItem("install.seen", "1"); } catch (e) {}
  if (fresh) set("install.visits", String(++visits));
  if (visits >= 2) setTimeout(function () { ready = true; offer(); }, 6000);

  addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); ask = e; offer(); });
  addEventListener("appinstalled", function () { ask = null; hide(true); });
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest('a[href$="#install"]'); if (a) { e.preventDefault(); open(); } });
  function menu() { // Reef's logo menu; Nodal's has the link already
    var g = document.querySelector("#appMenu .mgrp:not(.lang-pick)"); if (!g || g.querySelector('[href="#install"]')) return;
    var a = document.createElement("a"); a.href = "#install"; a.textContent = C.link; g.appendChild(a);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", menu); else menu();
  if (location.hash === "#install") addEventListener("load", open);
  window.INSTALL = { app: false, open: open };
})();
