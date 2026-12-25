#!/usr/bin/env node
// SHARK drop for REEF holders: rebuilds REEF balances from Transfer events at two snapshots and works out
// each wallet's SHARK. Read-only: it never signs or sends anything. Rules: shark-drop-rules.js.
//
//   node scripts/airdrop/shark-drop.js --a <snapshot A> --b <snapshot B> --pot <SHARK> --cap <SHARK>
//        [--min <REEF>] [--rpc <url>] [--out scripts/airdrop/out-shark]
//
// Snapshots are a date-time in Bangkok time ("2026-12-07 09:00"), a unix time, or "block:<n>".
// Excluded: every team wallet in config.json (excludedWallets, excludedAfterAirdrop, excludedWalletPatterns) and every contract
// (the REEF/BDAG pool, vesting, presale, airdrop, locks, multisigs). Run it once per RPC and compare the totals.

const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const { patternMatcher } = require("./rules");
const { teamWallets } = require("./team-wallets");
const { DROP_RULES, balancesAt, eligible, allocate, E18 } = require("./shark-drop-rules");

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, "config.json"), "utf8"));
const OUT = path.resolve(opt("--out", path.join(__dirname, "out-shark")));
const REEF = cfg.reefToken;
// REEF was deployed in early October 2026; scanning from 1 Oct 2026 00:00 (UTC+7) catches every transfer.
const SCAN_FROM_TS = 1790787600;

const EV = new ethers.Interface(["event Transfer(address indexed from, address indexed to, uint256 value)"]);
const TOPIC = EV.getEvent("Transfer").topicHash;
const log = (...a) => console.error(...a);
const fmt = (w, dp = 2) => Number(ethers.formatUnits(w, 18)).toLocaleString("en-US", { maximumFractionDigits: dp });
const units = (s) => ethers.parseUnits(String(s).replace(/,/g, ""), 18);

function need(name) { const v = opt(name); if (!v) throw new Error(`missing ${name} (see the usage at the top of this file)`); return v; }
function parseWhen(s) {
  if (/^block:\d+$/.test(s)) return { block: Number(s.slice(6)) };
  if (/^\d{9,}$/.test(s)) return { ts: Number(s) };
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
  if (!m) throw new Error(`can't read snapshot time "${s}"; use "2026-12-07 09:00" (Bangkok), a unix time or block:<n>`);
  return { ts: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 7, +m[5]) / 1000 };
}
async function retry(fn, tries = 4) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) { if (i + 1 >= tries) throw e; await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
  }
}
async function provider() {
  const only = opt("--rpc");
  for (const url of only ? [only] : cfg.rpcs) {
    try {
      const p = new ethers.JsonRpcProvider(url, 1404, { staticNetwork: true });
      await p.getBlockNumber();
      log(`RPC: ${url}`);
      return p;
    } catch (e) { log(`RPC failed: ${url} (${e.shortMessage || e.message})`); }
  }
  throw new Error("no RPC reachable");
}
async function lastBlockAtOrBefore(p, ts, hi) {
  let lo = 0;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const b = await retry(() => p.getBlock(mid));
    if (!b) throw new Error(`RPC has no block ${mid}; use a full-history RPC`);
    if (b.timestamp <= ts) lo = mid; else hi = mid - 1;
  }
  return lo;
}
async function logs(p, from, to) {
  if (from > to) return [];
  try {
    return await retry(() => p.getLogs({ address: REEF, topics: [TOPIC], fromBlock: from, toBlock: to }), 2);
  } catch (e) {
    if (to <= from) throw e;
    const mid = Math.floor((from + to) / 2);
    return [...(await logs(p, from, mid)), ...(await logs(p, mid + 1, to))];
  }
}

(async () => {
  const A = parseWhen(need("--a")), B = parseWhen(need("--b"));
  const pot = units(need("--pot")), cap = units(need("--cap"));
  const minReef = opt("--min") ? units(opt("--min")) : DROP_RULES.minReef;

  const p = await provider();
  const head = await p.getBlock("latest");
  const blockOf = async (w) => w.block ?? (w.ts > head.timestamp ? null : await lastBlockAtOrBefore(p, w.ts, head.number));
  const blockA = await blockOf(A), blockB = await blockOf(B);
  if (blockA == null || blockB == null) throw new Error("a snapshot is still in the future; run it after snapshot B");
  if (blockB <= blockA) throw new Error("snapshot B must come after snapshot A");
  const scanFrom = await lastBlockAtOrBefore(p, SCAN_FROM_TS, head.number);
  log(`Snapshot A: block ${blockA} · Snapshot B: block ${blockB} · scanning REEF transfers from block ${scanFrom}`);

  const raw = await logs(p, scanFrom, blockB);
  const transfers = raw.map((l) => {
    const d = EV.parseLog(l);
    return { from: d.args.from, to: d.args.to, value: d.args.value, block: l.blockNumber, logIndex: l.index ?? l.logIndex, tx: l.transactionHash };
  }).sort((x, y) => (x.block - y.block) || (x.logIndex - y.logIndex));
  log(`${transfers.length} REEF transfers`);

  const balA = balancesAt(transfers, blockA), balB = balancesAt(transfers, blockB);

  // Exclusions: config wallets and patterns, then any address with contract code at snapshot B.
  const listed = teamWallets(cfg);
  const byPattern = patternMatcher(cfg.excludedWalletPatterns);
  const candidates = [...balA.keys()].filter((w) => (balA.get(w) || 0n) >= minReef && !listed.has(w) && !byPattern(w));
  const contracts = new Set();
  for (const w of candidates) {
    const code = await retry(() => p.getCode(w, blockB));
    if (code && code !== "0x") contracts.add(w);
  }
  const isExcluded = (w) => listed.has(w) || byPattern(w) || contracts.has(w);

  const elig = eligible(balA, balB, isExcluded, minReef);
  const alloc = allocate(elig, pot, cap);
  const rows = [...alloc.entries()].map(([w, s]) => ({ wallet: ethers.getAddress(w), eligibleReef: elig.get(w), shark: s }))
    .sort((x, y) => (y.shark > x.shark ? 1 : y.shark < x.shark ? -1 : 0));
  const paid = rows.reduce((s, r) => s + r.shark, 0n);
  const totalElig = rows.reduce((s, r) => s + r.eligibleReef, 0n);

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "shark-drop.csv"),
    "wallet,eligible_reef,shark\n" + rows.map((r) => `${r.wallet},${ethers.formatUnits(r.eligibleReef, 18)},${ethers.formatUnits(r.shark, 18)}`).join("\n") + "\n");
  fs.writeFileSync(path.join(OUT, "shark-drop.json"), JSON.stringify({
    rules: { minReef: ethers.formatUnits(minReef, 18), pot: ethers.formatUnits(pot, 18), capPerWallet: ethers.formatUnits(cap, 18), snapshotA: { ...A, block: blockA }, snapshotB: { ...B, block: blockB } },
    excluded: { listedWallets: listed.size, contracts: [...contracts].map((w) => ethers.getAddress(w)) },
    wallets: rows.length, totalEligibleReef: ethers.formatUnits(totalElig, 18), totalShark: ethers.formatUnits(paid, 18),
    list: rows.map((r) => ({ wallet: r.wallet, eligibleReef: ethers.formatUnits(r.eligibleReef, 18), shark: ethers.formatUnits(r.shark, 18) })),
  }, null, 2));

  log(`\n${rows.length} wallets · ${fmt(totalElig)} eligible REEF · ${fmt(paid, 0)} of ${fmt(pot, 0)} SHARK allocated`);
  log(`${contracts.size} contract addresses left out; ${rows.filter((r) => r.shark === cap).length} wallets at the ${fmt(cap, 0)} SHARK cap`);
  log(`Written: ${path.join(OUT, "shark-drop.csv")} and shark-drop.json. Publish the list before sending anything.`);
})().catch((e) => { console.error(`Error: ${e.message}`); process.exit(1); });
