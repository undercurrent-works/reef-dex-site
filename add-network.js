"use strict";
/* <uw-add-network>: the "Add BlockDAG to my wallet" button in the RPC window. The same file on Reef, Nodal and Handshake (30 Dec 2026).
   With a wallet in this browser it asks that wallet to add the network. A phone browser has no wallet inside, so there it opens
   this same window in MetaMask's own browser instead. The wallet asks before it adds anything, and nothing is signed or paid.
   The network's details come from WALLET_CFG in wallet.js. "button" is the class this site uses for its buttons. */
customElements.define("uw-add-network", class extends HTMLElement {
  connectedCallback() {
    if (this.firstChild) return;
    const C = window.WALLET_CFG, b = document.createElement("button"), say = document.createElement("span");
    this.style.display = "none"; this.style.margin = "10px 0 14px";
    b.type = "button"; b.textContent = `Add ${C.name} to my wallet`; b.className = this.getAttribute("button") || "";
    say.setAttribute("role", "status"); say.style.cssText = "display:block;margin-top:6px;font-size:13px;opacity:.85";
    this.append(b, say);
    b.onclick = async () => {
      say.textContent = "Check your wallet…"; b.disabled = true;
      try {
        await window.ethereum.request({ method: "wallet_addEthereumChain", params: [{ chainId: "0x" + C.chainId.toString(16), chainName: C.name,
          nativeCurrency: { name: C.name, symbol: C.symbol, decimals: 18 }, rpcUrls: C.rpcs, blockExplorerUrls: [C.explorer] }] });
        say.textContent = `Done. ${C.name} is in your wallet.`;
      } catch (e) { say.textContent = e && e.code === 4001 ? "Cancelled in your wallet." : `Your wallet couldn't add it. You can add it by hand with chain ID ${C.chainId}.`; }
      b.disabled = false;
    };
    const look = (late) => {
      if (window.ethereum) { b.hidden = false; this.querySelector("a")?.remove(); if (!b.disabled && /^Opens/.test(say.textContent)) say.textContent = ""; this.style.display = "block"; }
      else if (late === true && !this.querySelector("a") && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
        const a = document.createElement("a"), u = new URL(location.href); u.searchParams.set("rpcs", "1"); // opens this window again over there
        a.href = "https://link.metamask.io/dapp/" + u.host + u.pathname + u.search; a.textContent = `Add ${C.name} in MetaMask`; a.className = b.className;
        a.style.cssText = "display:inline-block;text-decoration:none;text-align:center;box-sizing:border-box";
        b.style.display = "none"; b.after(a); say.textContent = `Opens this page in the MetaMask app. Then press Add ${C.name} to my wallet.`; this.style.display = "block";
      }
      if (window.ethereum) b.style.display = "";
    };
    look(); addEventListener("ethereum#initialized", look, { once: true }); setTimeout(() => look(true), 1200); // some wallets arrive a moment late
  }
});
