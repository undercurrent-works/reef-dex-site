// What a link to a token says: used for the preview text (index.js) and the picture (card.js). Facts only, from Reef
// Sonar's feed of every pool, which is refreshed once a minute.
const FEED = "https://data.reefdex.fyi/api/terminal";

// Reef's own tokens can be asked for by name. A different token using one of these names is said to be a different token.
export const KNOWN = {
  "0xb7a1e198767bf0fd4c1c3805b9757369e1c3f416": "reef", "0x17aee3eeda0d12e3a6a9a6078d028b88f9c91752": "nocap",
  "0xd95c548b144682f4ef49728944505d8506861b1b": "cooked", "0xa5021123782541ba1963b64fc1d27c3d7a7ae3ec": "shark",
};
// ?a=<token address>, or one of the names above
export function tokenOf(url) {
  const a = String(url.searchParams.get("a") || "").trim().toLowerCase();
  return /^0x[0-9a-f]{40}$/.test(a) ? a : Object.keys(KNOWN).find((k) => KNOWN[k] === a) || null;
}

// No control or direction-changing characters: a token can call itself anything.
const tidy = (s, max) => String(s ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "").trim().slice(0, max);
export const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
export function compact(n) { // as on the site: 0.00049, 273K, 71.8M
  const v = Number(n); if (!isFinite(v)) return "";
  const a = Math.abs(v), [d, s] = a >= 1e12 ? [1e12, "T"] : a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : a >= 1e3 ? [1e3, "K"] : [1, ""];
  if (a > 0 && a < 1) return v.toLocaleString("en-US", { maximumSignificantDigits: 3 });
  const x = v / d;
  return (x >= 100 || !s ? x.toLocaleString("en-US", { maximumFractionDigits: s ? 0 : 2 }) : x.toFixed(x >= 10 ? 1 : 2).replace(/\.?0+$/, "")) + s;
}

// The token's row in the feed, or null if it has no pool there. Throws if the feed can't be read.
export async function readToken(token) {
  const r = await fetch(FEED, { signal: AbortSignal.timeout(3000) });
  if (!r.ok) throw new Error("feed " + r.status);
  return pick((await r.json()).pools, token);
}
export function pick(pools, token) {
  const all = (pools || []).filter((p) => p && /^0x[0-9a-fA-F]{40}$/.test(p.token)), low = (s) => String(s || "").trim().toLowerCase();
  const p = all.find((x) => low(x.token) === token);
  if (!p) return null;
  const same = (x) => low(x.token) !== token && ((low(p.symbol) && low(x.symbol) === low(p.symbol)) || (low(p.name) && low(x.name) === low(p.name)));
  const copied = !KNOWN[token] && Object.values(KNOWN).find((k) => k === low(p.symbol));
  return {
    token, symbol: tidy(p.symbol, 24) || short(token), name: tidy(p.name, 60), price: Number(p.price) || 0, liquidity: Number(p.liquidityBDAG) || 0,
    lock: p.lpLockedPct == null ? null : Number(p.lpLockedPct), warning: p.warning && p.warning.text ? tidy(p.warning.text, 80) : null,
    copied: copied ? copied.toUpperCase() : null, twin: !KNOWN[token] && all.some(same),
  };
}

const lockPct = (x) => (x > 0 && x < 1 ? "<1%" : Math.min(100, Math.round(x)) + "%");
// Anything someone should know before following the link, most serious first; null if there's nothing.
export const alarm = (t) => (t.copied ? `This is not Reef's ${t.copied} token. Check the address` : t.warning ? `Warning: ${t.warning[0].toLowerCase()}${t.warning.slice(1)}` : t.twin ? "Another token on Reef uses this name. Check the address" : null);

export function words(t) { // the preview's title and text
  const a = alarm(t), lock = t.lock == null ? "" : t.lock > 0 ? `, ${lockPct(t.lock)} of it locked or burned` : ", none of it locked";
  return {
    title: t.copied ? `Careful: this ${t.symbol} is not Reef's ${t.copied}` : `${t.symbol} on Reef: price, chart and safety checks`,
    text: `${a && !t.copied ? a + ". " : ""}${t.name && t.name.toLowerCase() !== t.symbol.toLowerCase() ? t.name + ". " : ""}Price ${compact(t.price)} BDAG, with ${compact(t.liquidity)} BDAG of liquidity${lock}. Read live from BlockDAG chain 1404. Not an endorsement: check any token before you buy it.`,
  };
}
export function picture(t, now = new Date()) { // what the picture shows
  const a = alarm(t), day = now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const facts = [{ label: "Price", value: compact(t.price), unit: "BDAG" }, { label: "Liquidity", value: compact(t.liquidity), unit: "BDAG" }];
  if (t.lock != null) facts.push({ label: "Locked or burned", value: lockPct(t.lock), tone: t.lock >= 50 ? "green" : t.lock > 0 ? "amber" : "coral" });
  return { symbol: t.symbol, name: t.name, token: t.token, facts, note: a ? `${a}: ${short(t.token)}` : `${short(t.token)}  ·  ${day}  ·  Not an endorsement`, noteTone: a ? "amber" : undefined };
}
