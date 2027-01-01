"use strict";
/* Reef, Nodal and Handshake in Spanish, Portuguese and Chinese (31 Dec 2026). Shared by the three sites; the phrases are in
   /lang/*.json, made from lang/strings.txt in Reef's repo (Handshake adds its own).
   The pages are written in English and stay that way. This swaps the text people see, phrase by phrase, as it appears.
   What isn't in the list stays in English. Only text is ever changed, never HTML, and never what goes to a wallet.
   Numbers keep the English style (1,234.56), the same as in wallets, so an amount can't be read two ways. */
(function () {
  var NAMES = { en: "English", es: "Español", pt: "Português", zh: "简体中文" }, KEY = "lang", V = "3";
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var asked = (new URLSearchParams(location.search).get("lang") || "").slice(0, 2).toLowerCase(), saved = get(KEY), base = (navigator.language || "en").slice(0, 2).toLowerCase();
  if (NAMES[asked]) { set(KEY, asked); saved = asked; }
  var lang = NAMES[saved] ? saved : NAMES[base] ? base : "en";
  var app = (document.querySelector('meta[name="apple-mobile-web-app-title"]') || {}).content || "Reef";
  var HELLO = {
    es: [app + " está en español.", "Los números se escriben como en inglés: 1,234.56. Los textos legales y las guías están en inglés."],
    pt: [app + " está em português.", "Os números seguem o estilo inglês: 1,234.56. Os textos legais e os guias estão em inglês."],
    zh: [app + " 已显示为中文。", "数字采用英文格式：1,234.56。法律条款和指南为英文。"],
  };

  // ------------------------------------------------------------------ the menu
  function choose(l) { set(KEY, l); set("lang.hello", "done"); var u = new URL(location.href); u.searchParams.delete("lang"); if (u.href === location.href) location.reload(); else location.replace(u.href); }
  function picker() {
    var m = document.querySelector("#appMenu, .n-menu"); if (!m || m.querySelector(".lang-pick")) return;
    var d = document.createElement("div"); d.className = "mgrp n-mgrp lang-pick"; d.setAttribute("data-no-lang", "");
    d.innerHTML = '<b>Language</b><div style="display:flex;flex-wrap:wrap;gap:5px;padding:4px var(--menu-pad,0px) 2px"></div>';
    Object.keys(NAMES).forEach(function (l) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = NAMES[l]; b.lang = l; b.setAttribute("aria-pressed", String(l === lang));
      b.style.cssText = "display:inline-block;width:auto;min-height:36px;margin:0;padding:6px " + (innerWidth < 761 ? 9 : 12) + "px;border:1px solid " + (l === lang ? "currentColor" : "rgba(127,170,180,.4)") + ";border-radius:999px;background:none;color:inherit;font:" + (l === lang ? 600 : 500) + " 14px/1.2 'Instrument Sans',system-ui,sans-serif;cursor:pointer";
      b.addEventListener("click", function (e) { e.stopPropagation(); if (l !== lang) choose(l); }); d.lastChild.appendChild(b);
    });
    m.insertBefore(d, m.firstChild);
  }
  var watchMenu = function () { picker(); new MutationObserver(picker).observe(document.body, { childList: true, subtree: true }); };
  if (document.body) watchMenu(); else document.addEventListener("DOMContentLoaded", watchMenu);
  window.REEF_LANG = { lang: lang, names: NAMES, choose: choose };
  if (lang === "en") return;

  // ------------------------------------------------------------------ the phrases
  var exact = {}, rules = [], cache = new Map(), ready = false;
  function load(j) {
    Object.keys(j).forEach(function (en) {
      if (!/\{[a-z]\}/.test(en)) { exact[en] = j[en]; return; }
      var names = [], re = en.split(/(\{[a-z]\})/).map(function (p) { if (/^\{[a-z]\}$/.test(p)) { names.push(p); return "(.+?)"; } return p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("");
      rules.push({ re: new RegExp("^" + re + "$"), names: names, to: j[en], start: en.split("{")[0] });
    });
    var size = function (r) { return r.re.source.length; }; rules.sort(function (x, y) { return size(y) - size(x); }); // the fullest phrase first: "via {a} · {b} d ago" before "{a} d ago"
  }
  function tr(s) { // the translation, or null
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), t = m[2].replace(/\s+/g, " ");
    if (!t || !/[A-Za-z]/.test(t)) return null;
    var hit = cache.get(t);
    if (hit === undefined) {
      hit = Object.prototype.hasOwnProperty.call(exact, t) ? exact[t] : null;
      for (var i = 0; hit === null && i < rules.length; i++) {
        var r = rules[i]; if (t.indexOf(r.start) !== 0) continue;
        var g = r.re.exec(t); if (g) hit = r.to.replace(/\{[a-z]\}/g, function (k) { return g[r.names.indexOf(k) + 1]; });
      }
      if (cache.size > 4000) cache.clear(); cache.set(t, hit);
    }
    return hit === null ? null : m[1] + hit + m[3];
  }

  // ------------------------------------------------------------------ the page
  /* Neighbouring pieces of text are one phrase (React keeps "Only ", "Reef" and " could fill…" apart). The English of every
     piece is kept, so when one of them changes the phrase is put together again from the English. */
  var EN = new WeakMap(), OUT = new WeakMap(), ATTR = ["placeholder", "aria-label", "title"], attrs = new WeakMap();
  var SKIP = "script,style,noscript,code,pre,textarea,[data-no-lang]", NAMES_OF_TOKENS = ".sym,.pair,.tk>b,.n-tp>b,.n-tpn>b";
  var GONE = "\u200b"; // stands in a piece that was joined to the one before; not "", so that a page emptying it can be told apart
  var english = function (n) { return OUT.get(n) === n.nodeValue ? EN.get(n) : n.nodeValue; };
  function put(n, en, v) { EN.set(n, en); OUT.set(n, v); if (n.nodeValue !== v) n.nodeValue = v; }
  function run(first) { // first: the first text node of a run
    var list = [], n = first; while (n && n.nodeType === 3) { list.push(n); n = n.nextSibling; }
    var en = list.map(english), v = tr(en.join(""));
    list.forEach(function (x, i) {
      if (v !== null) return put(x, en[i], i ? GONE : v);
      var one = list.length > 1 ? tr(en[i]) : null; // not known as a whole: maybe piece by piece, such as two sentences
      if (one !== null) put(x, en[i], one); else if (OUT.has(x)) put(x, en[i], en[i]);
    });
  }
  function el(e) {
    ATTR.forEach(function (a) {
      var v = e.getAttribute(a); if (!v) return;
      var k = attrs.get(e) || {}; if (k[a] && k[a][1] === v) return;
      var t = tr(v); if (t !== null) { k[a] = [v, t]; attrs.set(e, k); e.setAttribute(a, t); }
    });
    if (e.matches(NAMES_OF_TOKENS) && !/^Select( token)?$/.test(e.textContent.trim()) && !OUT.has(e.firstChild)) return;
    for (var c = e.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && !(c.previousSibling && c.previousSibling.nodeType === 3)) run(c);
  }
  function walk(e) {
    if (e.nodeType === 3) e = e.parentElement; if (!e || e.nodeType !== 1 || e.closest(SKIP)) return;
    el(e); e.querySelectorAll("*").forEach(function (x) { if (!x.closest(SKIP)) el(x); });
  }
  function start() {
    if (ready) return; ready = true; document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang === "pt" ? "pt-BR" : lang;
    if (lang !== "zh") { // longer words: closer tabs, so the header still fits a small laptop
      var css = document.createElement("style"); css.textContent = "@media(max-width:1260px){nav.tabs,.rh-tabs,.n-tabs{gap:1px!important;margin-left:0!important}nav.tabs a,.rh-tabs a,.n-tabs a{padding:8px 6px!important;font-size:13px!important}}"; document.head.appendChild(css);
    }
    walk(document.body);
    new MutationObserver(function (ms) {
      var whole = new Set(), one = new Set();
      ms.forEach(function (m) {
        if (m.type === "childList") { if (m.addedNodes.length || m.removedNodes.length) one.add(m.target); m.addedNodes.forEach(function (n) { if (n.nodeType === 1) whole.add(n); }); }
        else if (m.type === "attributes") one.add(m.target);
        else if (m.target.parentElement && OUT.get(m.target) !== m.target.nodeValue) one.add(m.target.parentElement);
      });
      whole.forEach(function (n) { if (n.isConnected) walk(n); }); one.forEach(function (n) { if (n.nodeType === 1 && n.isConnected && !n.closest(SKIP)) el(n); });
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
    if (get("lang.hello") !== "done") hello();
  }
  function hello() { // once: which language this is, and a way back
    var h = HELLO[lang], d = document.createElement("div"); d.setAttribute("data-no-lang", ""); d.setAttribute("role", "status");
    d.style.cssText = "position:fixed;z-index:46;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));max-width:460px;margin:0 auto;display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:#12262c;color:#e7f3f5;border:1px solid #34535c;box-shadow:0 12px 32px rgba(0,0,0,.35);font:400 14px/1.4 'Instrument Sans',system-ui,sans-serif";
    d.innerHTML = '<span style="flex:1"><b style="display:block;font-weight:600"></b><small style="font-size:13px;color:#a6c4ca"></small></span><button type="button" style="flex:none;min-height:40px;margin:0;padding:0 12px;border:1px solid #5f858d;border-radius:10px;background:none;color:inherit;font:600 14px/1 system-ui;cursor:pointer">English</button><button type="button" aria-label="OK" style="flex:none;width:36px;height:40px;min-height:0;margin:0;padding:0;border:0;background:none;color:#a6c4ca;font:400 22px/1 system-ui;cursor:pointer">&times;</button>';
    d.querySelector("b").textContent = h[0]; d.querySelector("small").textContent = h[1]; var b = d.querySelectorAll("button");
    b[0].onclick = function () { choose("en"); }; b[1].onclick = function () { d.remove(); };
    setTimeout(function () { document.addEventListener("click", function off(e) { if (!d.contains(e.target)) { d.remove(); document.removeEventListener("click", off, true); } }, true); }, 0);
    document.body.appendChild(d); set("lang.hello", "done"); setTimeout(function () { d.remove(); }, 15000);
  }
  fetch("/lang/" + lang + ".json?v=" + V).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { load(j); if (document.body && document.readyState !== "loading") start(); else document.addEventListener("DOMContentLoaded", start); }).catch(function () { /* English */ });
  /* A copy of an element with its English back, for a page that saves what it shows and puts it back on the next visit. */
  window.REEF_LANG.plain = function (e) {
    var c = e.cloneNode(true), a = document.createTreeWalker(e, 5), b = document.createTreeWalker(c, 5);
    do {
      var x = a.currentNode, y = b.currentNode;
      if (x.nodeType === 3) { if (OUT.has(x)) y.nodeValue = english(x); }
      else { var k = attrs.get(x) || {}; Object.keys(k).forEach(function (n) { if (x.getAttribute(n) === k[n][1]) y.setAttribute(n, k[n][0]); }); }
    } while (a.nextNode() && b.nextNode());
    return c;
  };
})();
