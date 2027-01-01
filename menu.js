"use strict";
/* Reef's menu (1 Jan 2027): a small picture next to every link and, on a computer, a few words on what it's for.
   One file for all pages: the links themselves stay in each page. On a phone the words are left out, so the menu stays short.
   A link that isn't in the list below still works; it just has no picture. Translations: lang/strings.txt. */
(function () {
  var L = {
    "/portfolio/": ["What any wallet holds on Reef", "M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11M16 14h.01"],
    "/pay/": ["Payment links and invoices", "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"],
    "/alerts/": ["Price, wallet and token messages", "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"],
    "#airdrop": ["See if your wallet has a claim", "M4 10h16v10H4zM3 6h18v4H3zM12 6v14M12 6C9 6 7 5 7.5 3.5 8 2 11 2.5 12 6c1-3.5 4-4 4.5-2.500C17 5 15 6 12 6z"],
    "/swell/": ["Fill your card by trading", "M2 18c4 0 5-10 11-10 4 0 6 3 5 6-1 2-4 1-3-1M2 21h20"],
    "#install": ["Opens like an app", "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2"],
    "/token/": ["Check a token before you buy", "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 21 21M8 10.500l2 2 3-3.5"],
    "/pairs/": ["Every pool: price and liquidity", "M9 6a6 6 0 1 1 0 12A6 6 0 0 1 9 6zM15 6a6 6 0 1 1 0 12"],
    "/launch/": ["Make your own token, step by step", "M12 3c3 2 5 5.5 5 9.500L15 15H9l-2-2.500C7 8.5 9 5 12 3zM12 9h.01M9 15l-2 5 4-2M15 15l2 5-4-2"],
    "/lock/": ["Lock liquidity until a date you choose", "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2"],
    "https://cookedmeme.fyi": ["Launch and trade new tokens", "M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2 12h3M19 12h3M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2"],
    "/cards/": ["Every card adds to the pools", "M4 6l9-2 3 14-9 2zM15 6l5 1-3 12"],
    "/docs/": ["How swaps, pools and fees work", "M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14"],
    "/reef/": ["Price, supply and burns", "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM9 16V8h4a2.5 2.5 0 0 1 0 5H9M12.5 13l3 3"],
    "/roadmap/": ["What's done and what's next", "M5 21V4M5 4h12l-2 4 2 4H5"],
    "/scoreboard/": ["Real use of the chain, day by day", "M5 20v-7M12 20V5M19 20V10M3 20h18"],
    "#partners": ["Projects we work with", "M9 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM3 19c0-3 2.5-5 6-5s6 2 6 5M16 5.500a3 3 0 0 1 0 5M18 14.500c2 .7 3 2.3 3 4.5"],
    "/overview.pdf": ["Reef in a few pages", "M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h4"],
    "#safety": ["Read this before you use Reef", "M12 3 2.5 20h19zM12 10v4M12 17h.01"],
    "#faq": ["Short answers for beginners", "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM9.5 9.500a2.5 2.5 0 1 1 3.5 2.300c-.7.3-1 .8-1 1.700M12 17h.01"],
    "/security/": ["How the contracts were checked", "M12 3l8 3v6c0 4.5-3 7.5-8 9-5-1.5-8-4.5-8-9V6zM9 12l2 2 4-4.5"],
    "/reefguard/": ["Find a bug, earn SHARK", "M8 10a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0zM12 11v8M8 12H4M20 12h-4M8 16l-3 3M16 16l3 3M9 7 7 4M15 7l2-3"],
    "/developers/": ["Free data API and pool widget", "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"],
    "/mcp/": ["Let an AI assistant read Reef", "M5 9h14v10H5zM12 9V5M12 4h.01M9 13v2M15 13v2M2 13v3M22 13v3"]
  };
  var NS = "http://www.w3.org/2000/svg";
  function dress(menu) {
    menu.querySelectorAll(".mgrp a:not(.mi)").forEach(function (a) {
      var k = (a.getAttribute("href") || "").replace(/^\/app\/(?=#)/, ""), x = L[k]; if (!x) return;
      var s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path"), t = document.createElement("small");
      s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", x[1]); s.appendChild(p); t.textContent = x[0];
      a.classList.add("mi"); a.insertBefore(s, a.firstChild); a.appendChild(t);
    });
  }
  function start() {
    var menu = document.getElementById("appMenu"); if (!menu) return;
    var css = document.createElement("style");
    // its own colour, for dark and light: not every page has the same colour names
    css.textContent = "#appMenu{--mi:#7fd0f7}@media (prefers-color-scheme:light){:root:not([data-theme='dark']) #appMenu{--mi:#0a5f88}}:root[data-theme='light'] #appMenu{--mi:#0a5f88}" +
      "#appMenu .mgrp a.mi{display:grid;grid-template-columns:18px minmax(0,1fr);column-gap:9px;align-items:start;color:var(--text)}" +
      "#appMenu .mi svg{width:18px;height:18px;margin-top:1px;fill:none;stroke:var(--mi);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}#appMenu .mi small{display:none}@media (max-width:760px){#appMenu{max-height:calc(100vh - 142px);max-height:calc(100dvh - 142px)}}" +
      "@media (min-width:761px){#appMenu{width:min(1040px,calc(100vw - 28px))}#appMenu .mgrp a.mi{margin:0 -8px;padding:6px 8px;border-radius:10px;font-weight:500}#appMenu .mgrp a.mi:hover{background:var(--raised)}" +
      "#appMenu .mgrp b{margin-bottom:6px}}@media (min-width:960px){#appMenu .mi small{display:block;grid-column:2;font-size:12.5px;line-height:1.35;font-weight:400;color:var(--muted)}}";
    document.head.appendChild(css); dress(menu);
    new MutationObserver(function () { dress(menu); }).observe(menu, { childList: true, subtree: true }); // "Reef on your phone" is added by install.js
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
