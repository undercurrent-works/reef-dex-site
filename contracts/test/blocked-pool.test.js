// A pool somebody blocked with a speck before its first deposit: the router refuses, the app's correction (app/pool-fix.js) works
// at the price the depositor chose, and nothing is lost if the attacker interferes. Reported by the builder of a token creator.
const { expect } = require("chai");
const { ethers } = require("hardhat");
const Fix = require("../../app/pool-fix.js");
const E = (n) => ethers.parseEther(String(n)), MAX = ethers.MaxUint256;

describe("A new pool blocked with a speck of one token", function () {
  async function world() {
    const [owner, creator, attacker] = await ethers.getSigners(), dl = (await ethers.provider.getBlock("latest")).timestamp + 36000;
    const w = await (await ethers.getContractFactory("contracts/reef/WBDAG.sol:WBDAG")).deploy(), f = await (await ethers.getContractFactory("ReefFactory")).deploy(owner.address);
    const r = await (await ethers.getContractFactory("ReefRouter")).deploy(await f.getAddress(), await w.getAddress()), t = await (await ethers.getContractFactory("HsToken")).deploy("New", "NEW");
    const T = await t.getAddress(), W = await w.getAddress(); await t.mint(creator.address, E(1_000_000)); await t.connect(creator).approve(await r.getAddress(), MAX);
    await f.connect(attacker).createPair(T, W); const pair = await ethers.getContractAt("ReefPair", await f.getPair(T, W));
    const speck = async (n) => { await w.connect(attacker).deposit({ value: n }); await w.connect(attacker).transfer(await pair.getAddress(), n); await pair.connect(attacker).sync(); };
    const add = (tok, bdag, bp = 50n) => r.connect(creator).addLiquidityBDAG(T, tok, tok - tok * bp / 10000n, bdag - bdag * bp / 10000n, creator.address, dl, { value: bdag });
    const correct = async (tok, bdag) => { // the same steps as the app
      const P = await pair.getAddress(), todo = Fix.plan(await t.balanceOf(P), await w.balanceOf(P), tok, bdag); if (todo.tooMuch) return null;
      if (todo.sendA) await t.connect(creator).transfer(P, todo.sendA);
      if (todo.sendB) { await w.connect(creator).deposit({ value: todo.sendB }); await w.connect(creator).transfer(P, todo.sendB); }
      await pair.connect(creator).sync();
      return Fix.rest(await t.balanceOf(P), await w.balanceOf(P), tok - todo.sendA, bdag - todo.sendB);
    };
    const reserves = async () => { const x = await pair.getReserves(), z = (await pair.token0()) === T; return z ? [x[0], x[1]] : [x[1], x[0]]; };
    return { t, w, pair, creator, attacker, speck, add, correct, reserves };
  }
  it("the router refuses, as reported", async () => { const x = await world(); await x.speck(1n); await expect(x.add(E(1_000_000), E(1000))).to.be.reverted; });

  for (const [name, tok, bdag] of [["1,000 tokens a BDAG", E(1_000_000), E(1000)], ["3 tokens a BDAG", E(3000), E(1000)], ["1 token for 777 BDAG", E(1), E(777)], ["an odd price", 123456789012345678901n, 98765432109876543210n]])
    for (const n of [1n, 7n, 10n ** 9n]) it(`corrected with ${n} wei in it, ${name}: opens at the chosen price, and the creator owns it all`, async () => {
      const x = await world(); await x.speck(n); const [a, b] = await x.correct(tok, bdag); await x.add(a, b);
      const [rt, rb] = await x.reserves(); expect(Number(rt * bdag * 1000000n / (rb * tok)) / 1e6).to.be.closeTo(1, 0.001);
      expect(await x.pair.balanceOf(x.creator.address)).to.equal((await x.pair.totalSupply()) - 1000n);
      expect(rt).to.be.gte(tok - tok / 500n); expect(rt).to.be.lte(tok);
      expect(await x.t.balanceOf(x.creator.address)).to.be.gte(E(1_000_000) - tok);
    });

  it("the whole token balance can go in", async () => { const x = await world(); await x.speck(1n); const [a, b] = await x.correct(E(1_000_000), E(1000)); await x.add(a, b); expect(await x.t.balanceOf(x.creator.address)).to.be.lt(E(1)); });
  it("the attacker sends another speck in between: the deposit stops, nothing is lost, and it can be corrected again", async () => {
    const x = await world(); await x.speck(1n); const [a, b] = await x.correct(E(1_000_000), E(1000)); await x.speck(1n); await expect(x.add(a, b)).to.be.reverted;
    expect(await x.t.balanceOf(x.creator.address)).to.be.gt(E(999_999)); const [c, d] = await x.correct(a, b); await x.add(c, d); const [rt, rb] = await x.reserves(); expect(Number(rt / 10n ** 12n) / Number(rb / 10n ** 12n)).to.be.closeTo(1000, 1);
  });
  it("more than a speck: the app doesn't touch it", async () => { const x = await world(); await x.speck(E(5)); expect(await x.correct(E(1_000_000), E(1000))).to.equal(null); });
  it("the plan, for 100,000 random pools: right price, small amounts, never a negative one", () => {
    let seed = 7n; const rnd = (bits) => { seed = (seed * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n); return (seed * seed) % (1n << BigInt(1 + Number(seed >> 40n) % bits)); };
    for (let i = 0; i < 100000; i++) {
      const hA = i % 3 ? rnd(40) : 0n, hB = i % 3 === 1 ? 0n : rnd(40), wA = 10n ** 6n + rnd(100), wB = 10n ** 6n + rnd(100), p = Fix.plan(hA, hB, wA, wB);
      if (p.tooMuch) continue; const a = hA + p.sendA, b = hB + p.sendB;
      if (p.sendA < 0n || p.sendB < 0n || p.sendA * 1000n > wA || p.sendB * 1000n > wB) throw new Error(`amounts ${hA} ${hB} ${wA} ${wB}`);
      if ((hA || hB) && !Fix.near(a * wB, b * wA)) throw new Error(`price ${hA} ${hB} ${wA} ${wB} -> ${a} ${b}`);
      if (hA || hB) { const [x, y] = Fix.rest(a, b, wA - p.sendA, wB - p.sendB); if (x > wA || y > wB || x < 0n || y < 0n) throw new Error("rest"); }
    }
  });
});
