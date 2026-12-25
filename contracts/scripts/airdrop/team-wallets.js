// Team wallets for every reward after the airdrop (the LP reward and the SHARK drop).
//
// snapshot.js must keep reading `excludedWallets` alone: the published airdrop list was made with it, and anyone who
// runs it again should get the same list and the same Merkle root. A team wallet found after that list was published
// goes in `excludedAfterAirdrop`, which only the later rewards read.

function teamWallets(cfg) {
  return new Set([cfg.excludedWallets, cfg.excludedAfterAirdrop || {}]
    .flatMap((group) => Object.keys(group))
    .filter((k) => !k.startsWith("_"))
    .map((k) => k.toLowerCase()));
}

module.exports = { teamWallets };
