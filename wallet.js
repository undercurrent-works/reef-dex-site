"use strict";
/* Wallets, shared by the Undercurrent Works apps (28 Dec 2026).
   window.WALLET stands in for window.ethereum: same request/on/removeListener, whichever wallet the person picked.
   - a browser wallet, or a wallet app's own browser: every call goes straight through to it;
   - WalletConnect, for phone wallets: loaded from this site only when someone picks it.
   Over WalletConnect a page can't look through the phone's own connection: reads are answered by our nodes. So the usual
   "can your wallet see our contract?" question proves nothing there. Where two networks share a number (CFG.twin), the
   first payment waits for a test from the phone that has to arrive on the right one.
   The settings for this site come first. */
window.WALLET_CFG = {
  chainId: 1404, name: "BlockDAG", symbol: "BDAG", twin: true,
  rpcs: ["https://rpc.community.bdag-us.org", "https://rpc.capedag.com", "https://rpc.england.bdag-us.org", "https://rpc.bdagexplorer.com"],
  explorer: "https://explorer.east.bdag-us.org",
  projectId: "f767d357871d491f84b5d63ea41e7517", // a public client id, locked to reefdex.fyi in the WalletConnect dashboard
  module: "/assets/vendor/reown/1.8.24/appkit.js",
  app: { name: "Reef DEX", text: "The DEX for BlockDAG chain 1404", icon: "/assets/favicon-512.png" }, accent: "#7fd0f7", font: "Instrument Sans, system-ui, sans-serif",
  isLight: () => { const t = document.documentElement.dataset.theme; return t ? t === "light" : matchMedia("(prefers-color-scheme: light)").matches; },
  css: "--uw-bg:var(--raised,#12262c);--uw-card:var(--card,#0e1f24);--uw-line:var(--line2,rgba(150,210,225,.22));--uw-ink:var(--text,#e7f3f5);--uw-dim:var(--muted,#a6c4ca);--uw-accent:var(--tide,#0a71a1);--uw-link:var(--sky,#7fd0f7);--uw-on:#fff;--uw-font:'Instrument Sans',system-ui,sans-serif",
};
window.WALLET = (() => {
  const C = window.WALLET_CFG, KEY = "uw.wallet";
  let N = C; // the network in use; a site with more than one lists the others in CFG.also and calls setNet
  const HEX = () => "0x" + N.chainId.toString(16), ME = () => "eip155:" + N.chainId;
  const PHONE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const inj = () => (C.only === "wc" ? null : window.ethereum || null); // only: the page lists browser wallets itself
  const mem = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
  const err = (code, message) => Object.assign(new Error(message), { code });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let kind = null, ep = null, mod = null, restoring = null, busy = null; // kind: null | "browser" | "wc"

  // ---------------------------------------------------------------- events
  const subs = {};
  const on = (n, f) => { (subs[n] = subs[n] || new Set()).add(f); return W; };
  const off = (n, f) => { if (subs[n]) subs[n].delete(f); return W; };
  const emit = (n, ...a) => { [...(subs[n] || [])].forEach((f) => { try { f(...a); } catch (e) { console.error(e); } }); };
  const watched = new WeakSet();
  function watch(p, k) {
    if (!p || !p.on || watched.has(p)) return; watched.add(p);
    p.on("accountsChanged", (a) => { if (kind === k && ep === p) emit("accountsChanged", k === "wc" ? accounts() : a); });
    p.on("chainChanged", (c) => { if (kind === k && ep === p) emit("chainChanged", k === "wc" ? chain() : c); });
    if (k === "wc") for (const n of ["disconnect", "session_delete"]) p.on(n, () => { if (kind === "wc" && ep === p) forget(); });
  }
  function use(k, p) { kind = k; ep = p; mem.set(KEY, k); watch(p, k); }
  function forget() { kind = null; ep = null; mem.set(KEY, "off"); emit("accountsChanged", []); }

  // ---------------------------------------------------------------- WalletConnect
  const ns = () => (ep && ep.session && ep.session.namespaces && ep.session.namespaces.eip155) || { accounts: [], methods: [] };
  const approved = () => ns().accounts.some((a) => a.startsWith(ME() + ":"));
  function accounts() {
    const all = ns().accounts, here = all.filter((a) => a.startsWith(ME() + ":"));
    return [...new Set((here.length ? here : all).map((a) => a.split(":")[2]))];
  }
  const chain = () => (approved() || !ns().accounts.length ? HEX() : "0x" + Number(ns().accounts[0].split(":")[1]).toString(16));
  const wcCfg = () => ({ ...C, light: C.isLight ? C.isLight() : false });
  const load = async () => (mod = mod || await import(C.module));
  function restore() { // a returning visitor who used WalletConnect last time
    if (kind || mem.get(KEY) !== "wc") return Promise.resolve();
    return (restoring = restoring || load().then((m) => m.restore(wcCfg())).then((p) => { if (p && !kind) use("wc", p); else if (!p) mem.set(KEY, null); }).catch(() => {}));
  }
  async function node(method, params) { // reads go to our own nodes, the next one if a node fails
    let last;
    for (const url of N.rpcs) {
      try {
        const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params || [] }), signal: AbortSignal.timeout(12000) });
        const j = await r.json();
        if (j.error) { const e = Object.assign(new Error(j.error.message || "The network refused this request."), { code: j.error.code, data: j.error.data }); if (/revert/i.test(e.message) || e.code === 3) throw Object.assign(e, { final: true }); throw e; }
        return j.result;
      } catch (e) { if (e.final) throw e; last = e; }
    }
    throw last || new Error("The network didn't answer.");
  }
  const phone = (method, params) => ep.request({ method, params }, ME());
  // Ask the phone wallet to add or switch to our network. MetaMask can; many others can't.
  async function wcNetwork() {
    if (approved()) return null;
    const first = ns().accounts[0], net = { chainId: HEX(), chainName: N.name, nativeCurrency: { name: N.symbol, symbol: N.symbol, decimals: 18 }, rpcUrls: N.rpcs.slice(0, 2), blockExplorerUrls: [N.explorer] };
    if (first && ns().methods.includes("wallet_addEthereumChain")) {
      await Promise.race([ep.client.request({ topic: ep.session.topic, chainId: first.split(":").slice(0, 2).join(":"), request: { method: "wallet_addEthereumChain", params: [net] } }).catch((e) => { if (e && (e.code === 4001 || e.code === 5000)) throw err(4001, "User rejected the request."); }), sleep(90000)]);
      for (let i = 0; i < 20 && !approved(); i++) await sleep(300);
    }
    if (approved()) { emit("chainChanged", HEX()); return null; }
    await say(`Add ${N.name} to your wallet first`, `<p>Your phone wallet is connected, but it hasn't shared ${esc(N.name)} with this site.</p><p>In your wallet, add a network with these details, then disconnect here and connect again:</p>${netTable()}<p>Some wallets can't add networks. MetaMask can.</p>`, [["ok", "OK"]]);
    throw err(4001, "User rejected the request.");
  }

  // ---------------------------------------------------------------- the network test (only where two networks share a number)
  const okKey = () => "uw.net." + (ep && ep.session ? ep.session.topic : "");
  const arrived = async (hash, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(2500)) if (await node("eth_getTransactionByHash", [hash]).catch(() => null)) return true; return false; };
  async function test(from) {
    if (!N.twin || mem.get(okKey())) return;
    if (await say("One test before you pay", `<p>Two separate networks use the number ${N.chainId}. If your phone wallet is set to the other one, what you send there would be lost.</p><p>So first, your wallet sends <b>0 ${esc(N.symbol)} from your address to itself</b>. You only pay the small network fee. You do this once for each connection.</p>`, [["ok", "Send the test"], ["", "Cancel"]]) !== "ok") throw err(4001, "User rejected the request.");
    const box = open("Check your phone", "<p>Approve the test in your wallet. This closes by itself when the test arrives.</p>", []);
    let hash; try { hash = await phone("eth_sendTransaction", [{ from, to: from, value: "0x0", data: "0x", gas: "0x5208" }]); } finally { if (!hash) box.close(); }
    const ok = await arrived(hash, 60000); box.close();
    if (ok) return mem.set(okKey(), "1");
    await say("The test didn't arrive", `<p>Your wallet sent the test, but it hasn't reached ${esc(N.name)}. Your payment was <b>not</b> sent.</p><p>Most likely your wallet is set to the other network. Change its ${esc(N.name)} network to these details, then try again:</p>${netTable()}`, [["ok", "OK"]]);
    throw err(4001, "User rejected the request.");
  }
  async function wcSend(params) {
    await wcNetwork();
    const tx = params[0] || {}, pays = tx.value && BigInt(tx.value) > 0n;
    if (pays) await test(tx.from || accounts()[0]);
    const hash = await phone("eth_sendTransaction", params);
    if (N.twin) arrived(hash, 60000).then((ok) => { if (ok) mem.set(okKey(), "1"); else say("We can't see your transaction", `<p>Your wallet sent it, but after a minute it still hasn't reached ${esc(N.name)}. The network may be slow, or your wallet may be set to the other network with the same number.</p><p>Check your wallet's network details before you try again:</p>${netTable()}`, [["ok", "OK"]]); });
    return hash;
  }

  // ---------------------------------------------------------------- what the pages call
  async function wcRequest({ method, params = [] }) {
    switch (method) {
      case "eth_accounts": case "eth_requestAccounts": return accounts();
      case "eth_chainId": return chain();
      case "net_version": return String(parseInt(chain(), 16));
      case "wallet_switchEthereumChain": case "wallet_addEthereumChain":
        if (parseInt(params[0] && params[0].chainId, 16) !== N.chainId) throw err(4902, "This page is set to " + N.name + ".");
        return wcNetwork();
      case "eth_sendTransaction": return wcSend(params);
      case "wallet_requestPermissions": return [];
      case "wallet_revokePermissions": await disconnect(); return null;
    }
    if (/^(personal_sign|eth_sign|eth_signTypedData)/.test(method)) { await wcNetwork(); return phone(method, params); }
    if (method.startsWith("wallet_")) { if (ns().methods.includes(method)) return phone(method, params); throw err(4200, "Your wallet doesn't support this over WalletConnect."); }
    return node(method, params);
  }
  async function request(a) {
    if (!kind) await restore();
    if (kind === "wc") return wcRequest(a);
    if (kind === "browser") return ep.request(a);
    if (a.method === "eth_requestAccounts") return (busy = busy || connect().finally(() => { busy = null; }));
    if (a.method === "eth_accounts") {
      if (!inj() || mem.get(KEY) === "off") return [];
      const r = await inj().request(a);
      if (r && r.length && !kind) use("browser", inj());
      return r;
    }
    if (inj()) return inj().request(a);
    if (/^(eth_send|personal_|eth_sign|wallet_)/.test(a.method)) throw err(4100, "Connect a wallet first.");
    return a.method === "eth_chainId" ? HEX() : node(a.method, a.params);
  }
  async function connect() {
    let pick = "browser";
    // A wallet app's own browser on a phone: use that wallet. Anywhere else, offer the choice.
    if (C.only === "wc") pick = "wc"; else if (!(PHONE && inj())) pick = await choose();
    if (!pick) throw err(4001, "User rejected the request.");
    if (pick === "browser") { const r = await inj().request({ method: "eth_requestAccounts" }); use("browser", inj()); return r; }
    const box = open("WalletConnect", "<p>Loading the list of wallets…</p>", []);
    let p;
    try { p = await (await load()).connect(wcCfg(), box.close); } catch (e) { throw new Error("WalletConnect didn't load. Check your connection and try again."); } finally { box.close(); }
    if (!p) throw err(4001, "User rejected the request.");
    use("wc", p);
    return accounts();
  }
  async function disconnect() {
    const was = kind, p = ep; forget();
    if (was === "wc" && mod) await mod.disconnect().catch(() => {});
    if (was === "browser") await Promise.race([p.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }).catch(() => {}), sleep(1500)]);
  }
  // Pressing the address of a connected wallet: which wallet it is, and a way out.
  async function account() {
    const [a] = await request({ method: "eth_accounts" }).catch(() => []);
    if (!a) return;
    if (await say("Your wallet", `<p class="uw-addr">${esc(a)}</p><p>Connected with ${kind === "wc" ? "WalletConnect" : "your browser wallet"}.</p>`, [["out", "Disconnect"], ["", "Close"]]) === "out") await disconnect();
  }

  // ---------------------------------------------------------------- windows
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const netTable = () => `<dl class="uw-net"><dt>Network name</dt><dd>${esc(N.name)}</dd><dt>RPC URL</dt><dd>${esc(N.rpcs[0])}</dd><dt>Chain ID</dt><dd>${N.chainId}</dd><dt>Symbol</dt><dd>${esc(N.symbol)}</dd></dl>`;
  function setNet(id) {
    const n = [C, ...(C.also || [])].find((x) => x.chainId === id); if (!n || n === N) return;
    N = n; if (kind === "wc") emit("chainChanged", chain());
  }
  function css() {
    if (document.getElementById("uw-css")) return;
    const s = document.createElement("style"); s.id = "uw-css";
    s.textContent = `.uw-dlg{${C.css || ""};box-sizing:border-box;width:min(420px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;margin:auto;padding:22px;border:1px solid var(--uw-line);border-radius:18px;background:var(--uw-bg);color:var(--uw-ink);font:400 15px/1.5 var(--uw-font,system-ui,sans-serif);text-align:left;box-shadow:0 30px 80px rgba(0,0,0,.45)}

.uw-dlg:focus{outline:none}.uw-dlg::backdrop{background:rgba(4,8,14,.62);backdrop-filter:blur(3px)}.uw-dlg *{box-sizing:border-box}
.uw-dlg h3{margin:0 0 12px;padding-right:36px;font:600 19px/1.3 var(--uw-font,system-ui,sans-serif);color:inherit;letter-spacing:0}.uw-dlg p{margin:0 0 12px;color:var(--uw-dim);font-size:15px}.uw-dlg p b{color:var(--uw-ink)}
.uw-x{position:absolute;right:12px;top:12px;display:grid;place-items:center;width:40px;height:40px;min-height:0;margin:0;padding:0;border:0;border-radius:10px;background:none;color:var(--uw-dim);font:400 24px/1 system-ui;cursor:pointer}.uw-x:hover{color:var(--uw-ink)}
.uw-pick{display:block;width:100%;margin:0 0 10px;padding:14px 16px;border:1px solid var(--uw-line);border-radius:13px;background:var(--uw-card);color:var(--uw-ink);font:inherit;text-align:left;text-decoration:none;white-space:normal;height:auto;box-shadow:none;cursor:pointer}.uw-pick:hover,.uw-pick:focus-visible{border-color:var(--uw-link,var(--uw-accent))}
.uw-pick b{display:block;font-weight:600;font-size:16px}.uw-pick small{display:block;margin-top:2px;color:var(--uw-dim);font-size:13.5px;line-height:1.4}
.uw-row{display:flex;gap:10px;margin-top:16px}.uw-row button{flex:1;min-height:46px;padding:10px 14px;border:1px solid var(--uw-line);border-radius:12px;background:var(--uw-card);color:var(--uw-ink);font:600 15px/1.2 var(--uw-font,system-ui,sans-serif);cursor:pointer}.uw-row button.go{border-color:transparent;background:var(--uw-accent);color:var(--uw-on)}
.uw-addr{word-break:break-all;color:var(--uw-ink)!important;font-variant-numeric:tabular-nums}.uw-net{margin:0 0 12px;padding:12px 14px;border:1px solid var(--uw-line);border-radius:12px;background:var(--uw-card);font-size:14px}.uw-net dt{color:var(--uw-dim)}.uw-net dd{margin:0 0 8px;color:var(--uw-ink);word-break:break-all;user-select:all}.uw-net dd:last-child{margin:0}
html body>w3m-modal{position:fixed!important;z-index:2147483000!important}`;
    document.head.appendChild(s);
  }
  // Opens a window; .done resolves with the button that was pressed ("" if it was closed).
  function open(title, html, buttons) {
    css();
    const d = document.createElement("dialog"); d.className = "uw-dlg"; d.tabIndex = -1;  d.setAttribute("aria-label", title);
    d.innerHTML = `<h3>${esc(title)}</h3><button type="button" class="uw-x" aria-label="Close">&times;</button><div>${html}</div>${buttons.length ? `<div class="uw-row">${buttons.map(([v, t]) => `<button type="button" data-v="${v}"${v === "ok" ? ' class="go"' : ""}>${esc(t)}</button>`).join("")}</div>` : ""}`;
    let val = "", end; const done = new Promise((r) => { end = r; });
    d.addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { val = b.dataset.v; d.close(); } else if (e.target.closest(".uw-x") || e.target === d) d.close(); });
    d.addEventListener("close", () => { d.remove(); end(val); });
    document.body.appendChild(d); d.showModal(); d.focus({ preventScroll: true }); // the window itself, not its close button
    return { done, close: () => { if (d.open) d.close(); } };
  }
  const say = (t, h, b) => open(t, h, b).done;
  async function choose() {
    const page = location.href.split("#")[0], wc = (t) => `<button type="button" class="uw-pick" data-v="wc"><b>WalletConnect</b><small>${t}</small></button>`;
    // Opened from the home screen: WalletConnect first, because the other two leave this app for the wallet's own browser.
    if (PHONE && (matchMedia("(display-mode: standalone)").matches || navigator.standalone)) return (await say("Connect a wallet", `${wc(`Stay here and approve in your wallet app. Your wallet needs ${esc(N.name)} added.`)}<a class="uw-pick" href="https://link.metamask.io/dapp/${encodeURI(page.replace(/^https?:\/\//, ""))}"><b>Open in MetaMask</b><small>Leaves this app and opens the page inside MetaMask</small></a>`, [])) || null;
    if (PHONE) return (await say("Connect a wallet", `<a class="uw-pick" href="https://link.metamask.io/dapp/${encodeURI(page.replace(/^https?:\/\//, ""))}"><b>Open in MetaMask</b><small>Opens this page inside the app. The easiest way on a phone.</small></a><a class="uw-pick" href="https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(page)}"><b>Open in Trust Wallet</b><small>Opens this page inside the app</small></a>${wc(`Stay in this browser and approve in your wallet app. Your wallet needs ${esc(N.name)} added.`)}`, [])) || null;
    const none = `<p>No wallet extension was found in this browser. You can install <a href="https://metamask.io/download/" target="_blank" rel="noopener" style="color:var(--uw-link,var(--uw-accent))">MetaMask</a> and reload, or use a phone wallet:</p>`;
    return (await say("Connect a wallet", (inj() ? `<button type="button" class="uw-pick" data-v="browser"><b>Browser wallet</b><small>MetaMask, Rabby and other extensions</small></button>` : none) + wc("Scan a code with your phone wallet"), [])) || null;
  }

  const W = { request, setNet, on, off, addListener: on, removeListener: off, account, disconnect, isWC: () => kind === "wc", canWatch: () => (kind === "wc" ? ns().methods.includes("wallet_watchAsset") : !!inj()) };
  return W;
})();
