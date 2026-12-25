// node --test scripts/airdrop/shark-drop.test.js
const test = require("node:test");
const assert = require("node:assert");
const { balancesAt, eligible, allocate, E18 } = require("./shark-drop-rules");
const { teamWallets } = require("./team-wallets");
const cfg = require("./config.json");
const published = require("../../../reef/airdrop.json");

const Z = "0x0000000000000000000000000000000000000000";
const t = (from, to, v, block, logIndex = 0) => ({ from, to, value: BigInt(v) * E18, block, logIndex });

test("eligible REEF is the lower of the two snapshots", () => {
  const xs = [t(Z, "0xa", 5000, 1), t(Z, "0xb", 3000, 1), t("0xa", "0xc", 4500, 5), t(Z, "0xb", 2000, 6), t(Z, "0xd", 900, 2)];
  const elig = eligible(balancesAt(xs, 3), balancesAt(xs, 10), () => false);
  assert.equal(elig.get("0xa"), undefined, "500 REEF left at B is under the 1,000 minimum");
  assert.equal(elig.get("0xb"), 3000n * E18, "bought more after A: only A's balance counts");
  assert.equal(elig.get("0xc"), undefined, "held nothing at A");
  assert.equal(elig.get("0xd"), undefined, "never reached 1,000");
});

test("excluded wallets get nothing", () => {
  const xs = [t(Z, "0xa", 5000, 1), t(Z, "0xpool", 9000, 1)];
  const elig = eligible(balancesAt(xs, 2), balancesAt(xs, 3), (w) => w === "0xpool");
  assert.deepEqual([...elig.keys()], ["0xa"]);
});

test("burned REEF gets no share", () => {
  const dead = "0x000000000000000000000000000000000000dead";
  const xs = [t(Z, "0xa", 5000, 1), t(Z, "0x000000000000000000000000000000000000dEaD", 2_800_000, 1)];
  const elig = eligible(balancesAt(xs, 2), balancesAt(xs, 3), () => false);
  assert.equal(elig.has(dead), false);
  assert.deepEqual([...elig.keys()], ["0xa"]);
});

test("pro rata with a cap; the surplus goes to the others", () => {
  const elig = new Map([["0xa", 8000n * E18], ["0xb", 1000n * E18], ["0xc", 1000n * E18]]);
  const pot = 1_000_000n * E18, cap = 400_000n * E18;
  const out = allocate(elig, pot, cap);
  assert.equal(out.get("0xa"), cap);
  assert.equal(out.get("0xb"), 300_000n * E18);
  assert.equal(out.get("0xc"), 300_000n * E18);
  const total = [...out.values()].reduce((s, v) => s + v, 0n);
  assert.ok(total <= pot && pot - total < 10n);
});

test("never more than the pot, even when everyone is capped", () => {
  const elig = new Map([["0xa", 1000n * E18], ["0xb", 1000n * E18]]);
  const out = allocate(elig, 1_000_000n * E18, 100_000n * E18);
  assert.equal(out.get("0xa"), 100_000n * E18);
  assert.equal(out.get("0xb"), 100_000n * E18);
});

test("later rewards leave out every team wallet, including the ones found after the airdrop", () => {
  const team = teamWallets(cfg);
  for (const group of [cfg.excludedWallets, cfg.excludedAfterAirdrop])
    for (const w of Object.keys(group).filter((k) => !k.startsWith("_"))) assert.ok(team.has(w.toLowerCase()), w);
  assert.ok(![...team].some((w) => w.startsWith("_")));
});

test("the published airdrop list can still be recomputed: nobody on it is in excludedWallets", () => {
  const listed = new Set(published.entries.map((e) => e.wallet.toLowerCase()));
  assert.equal(listed.size, 20);
  assert.deepEqual(Object.keys(cfg.excludedWallets).filter((w) => listed.has(w.toLowerCase())), []);
});

test("nobody on the SHARK drop list is a team wallet", () => {
  const drop = require("../../../reefguard/shark-drop.json");
  const team = teamWallets(cfg);
  assert.deepEqual((drop.list || drop.wallets).filter((r) => team.has((r.wallet || r.address).toLowerCase())), []);
});
