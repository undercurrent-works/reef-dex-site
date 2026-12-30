"use strict";
/* <uw-add-network>: the "Add BlockDAG to my wallet" button in the RPC window. The same file on Reef, Nodal and Handshake (30 Dec 2026).
   It shows only when this browser has a wallet. The wallet asks the person before it adds anything, and nothing is signed or paid.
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
    const look = () => { if (window.ethereum) this.style.display = "block"; };
    look(); addEventListener("ethereum#initialized", look, { once: true }); setTimeout(look, 1500); // some wallets arrive a moment late
  }
});
