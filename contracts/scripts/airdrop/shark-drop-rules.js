// SHARK drop for REEF holders, as published on https://reefdex.fyi/reefguard/#drop.
// Pure functions only (no network), so the allocation can be tested and recomputed by anyone.

const E18 = 10n ** 18n;

// Burned REEF belongs to nobody. The 0x…dEaD address holds most of it, has no code, and would otherwise pass every rule.
const BURN = new Set(["0x0000000000000000000000000000000000000000", "0x000000000000000000000000000000000000dead"]);

const DROP_RULES = {
  minReef: 1_000n * E18, // at least 1,000 REEF held through both snapshots (decided 29 Nov 2026)
};

/**
 * Replay REEF Transfer events and return balances at a block (inclusive).
 * transfers: [{ from, to, value: bigint, block, logIndex }] sorted by block, logIndex.
 */
function balancesAt(transfers, block) {
  const bal = new Map();
  const add = (w, v) => bal.set(w, (bal.get(w) || 0n) + v);
  for (const t of transfers) {
    if (t.block > block) break;
    add(t.from.toLowerCase(), -t.value);
    add(t.to.toLowerCase(), t.value);
  }
  return bal;
}

/**
 * Eligible REEF per wallet = the lower of its balances at snapshot A and snapshot B.
 * isExcluded(wallet) => bool covers team wallets, patterns and contracts.
 */
function eligible(balA, balB, isExcluded, minReef = DROP_RULES.minReef) {
  const out = new Map();
  for (const [w, a] of balA) {
    if (BURN.has(w) || isExcluded(w)) continue;
    const b = balB.get(w) || 0n;
    const e = a < b ? a : b;
    if (e >= minReef) out.set(w, e);
  }
  return out;
}

/**
 * Split `pot` SHARK (wei) in proportion to eligible REEF, with at most `cap` per wallet.
 * A capped wallet's surplus is shared again among the rest, until nobody is over the cap.
 * Rounding dust stays in the treasury. Returns Map(wallet -> shark wei).
 */
function allocate(elig, pot, cap) {
  const out = new Map();
  let open = new Map(elig);
  let left = pot;
  for (let round = 0; open.size && left > 0n && round < 50; round++) {
    const total = [...open.values()].reduce((s, v) => s + v, 0n);
    if (total === 0n) break;
    const over = [];
    for (const [w, e] of open) if ((out.get(w) || 0n) + (left * e) / total >= cap) over.push(w);
    if (!over.length) {
      for (const [w, e] of open) out.set(w, (out.get(w) || 0n) + (left * e) / total);
      break;
    }
    for (const w of over) { left -= cap - (out.get(w) || 0n); out.set(w, cap); open.delete(w); }
  }
  for (const [w, v] of out) if (v === 0n) out.delete(w);
  return out;
}

module.exports = { DROP_RULES, balancesAt, eligible, allocate, E18 };
