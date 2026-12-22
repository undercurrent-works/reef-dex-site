# Reef, Nodal, Handshake and $COOKED: contract source and tests

The Solidity source for the live contracts behind reefdex.fyi, nodaldex.fyi, handshakeotc.fyi and cookedmeme.fyi,
with one shared test suite. Everything here is beta software and has **not** had an independent audit.

## Live contracts (BlockDAG, chain ID 1404)

Each address below was checked on 2 Oct 2026: the code on chain is byte-for-byte the code these files compile to
(ignoring only the compiler's metadata stamp, and immutable values such as addresses set at deployment).

| Contract | Address | Source |
|---|---|---|
| ReefFactory | `0x9603042044b6B1A1637c508F731ba01219142239` | `contracts/reef/ReefFactory.sol` |
| ReefRouter | `0xbd6fbA41Ab84292163A599510a12d6Bf8B7CCc76` | `contracts/reef/ReefRouter.sol` |
| WBDAG | `0x62ba5c4F067989a7f6644488C875bEa69Bfa1FBA` | `contracts/reef/WBDAG.sol` |
| Admin multisig (2-of-3) | `0x4E2401bFD24c66166fABF9Cc5cD5B6B2c5c860fc` | `contracts/reef/ReefAdminMultisig.sol` |
| NodalRouter (since 22 Dec 2026, checked that day) | `0x085f21378683Ca64425c39d751ce44DDe890137D` | `contracts/nodal/NodalRouter.sol` |
| NodalRouter v1 (retired 22 Dec 2026) | `0xA06f8a856896aA1836f04F758C1E5Ac5dbe24672` | this file before RG-1, in git history |
| NodalReefAdapter | `0x4b60D344eDA7E3D859739B5AbC1176d756E22d56` | `contracts/nodal/NodalReefAdapter.sol` |
| Handshake OTCEscrow | `0xD907701A2D96f7D0E7596b02737C9F36446cf5CA` | `contracts/handshake/OTCEscrow.sol` |
| $COOKED curve | `0xD8a25883dd2576cB7eE7803e23f0309F56bAbA2B` | `contracts/cooked/CookedCurve.sol` (also in the cooked-site repo) |
| Reef TWAP oracle (NOCAP/BDAG) | `0xa461aAe6Ba4bDb68192D2a53e60640053a35FF7b` | `contracts/reef/ReefTWAPOracle.sol` |
| $COOKED token | `0xd95C548B144682f4EF49728944505D8506861B1B` | `contracts/cooked/CookedToken.sol` |

Read from chain the same day: Reef's `feeToSetter`, NodalRouter's `owner` and the escrow's `owner` are all the admin
multisig. Reef's `feeTo` (protocol-fee treasury) is `0xECc48Bca8c28Caa8e980E308DFb08B8dEfE86267`.

Admin multisig owners, read from chain with `getOwners()` on 9 Oct 2026: `0x306208Aa25A5BBAB22Bd9208c4178b9f2Dd929FD`,
`0x33D599DD7C9e1C11b6DC4a48AE209D0f066CF91A` and `0xA874Ff1255379E01F6596cDB0EE631891Fe27767` (threshold 2). The third
owner was added by multisig transaction 0 (block 23977207). Transactions 1 to 4 were a pause and unpause drill on
NodalRouter and the Handshake escrow (blocks 23980687, 23981053, 23981982, 23982335), each executed through the multisig.

Reef pools (pairs) are created by the Factory from `contracts/reef/ReefPair.sol`.

**NOCAP LP lock** `0x5520cC4E80E86E99c5A6A748C506d80f0d274bB1`: source in `nocap/NoCapLPLock.sol`, kept outside the
test build because it uses a different compiler: Solidity **0.8.20**, optimizer **on, 200 runs**, EVM **berlin**,
OpenZeppelin Contracts **5.6.1**. Earlier attempts used OpenZeppelin 5.0.2, which is why it didn't rebuild exactly;
with 5.6.1 it matches and is verified on the explorer (19 Oct 2026). Read on 2 Oct 2026: it holds 99.99% of the
NOCAP/BDAG pool's LP tokens, beneficiary `0x134C6025C234D7E3847bDA9e4aD794df9a805510`, unlocks 25 Mar 2027 09:45 UTC.

**$REEF presale** `0x030d2466f634022FB93fbdF475ea81faFf2525a0`: source in `reef-token/ReefPresale.sol`, kept outside the
test build because it uses a different compiler: Solidity **0.8.20**, optimizer **on, 200 runs**, EVM **berlin**,
OpenZeppelin Contracts **5.6.1**. `reef-token/ReefPresale.standard-input.json` is the exact compiler input.
Checked 4 Oct 2026: it compiles to the code on chain byte for byte, apart from the compiler's metadata stamp.
The constructor arguments on chain are the ReefToken, the Reef router, the liquidity wallet
`0xa07C0993E37e50E6DD4Cfd0F190A4c976b273418` (also the LP beneficiary), a start of 1791338400 (Wed 7 Oct 2026,
02:00 UTC), an end of 1793930400 (Fri 6 Nov 2026, 02:00 UTC) and a 365-day LP lock. It held 1,050,000 REEF, and the
liquidity wallet had approved it for 700,000 REEF.

It is verified on the explorer (19 Oct 2026). To check it yourself:

```
npm i solc@0.8.20
node -e "const s=require('solc');const i=require('./reef-token/ReefPresale.standard-input.json');console.log(JSON.parse(s.compile(JSON.stringify(i))).contracts['ReefPresale.sol'].ReefPresale.evm.deployedBytecode.object)"
```

and compare the output with the code at the address (everything except the last 53 bytes, which are the metadata
stamp).

**Token sources.** `reef-token/ReefToken.sol` is the REEF token (`0xb7a1e198767bf0fd4C1C3805b9757369e1c3F416`) and
`nocap/NoCapToken.sol` is the NOCAP token (`0x17AEE3EEDA0d12E3A6a9A6078d028B88F9C91752`). Both use the same settings
as the presale (0.8.20, optimizer 200, berlin, OpenZeppelin 5.6.1) and are kept outside the test build.

## Verified on the explorer

Source verified on [explorer.bdagexplorer.com](https://explorer.bdagexplorer.com) on 19 Oct 2026. Each is a
"partial match": the contract code is identical, and only the compiler's metadata stamp differs (file names and
paths change it).

| Contract | Status |
|---|---|
| WBDAG, admin multisig, NodalRouter, Handshake OTCEscrow | Verified |
| NodalReefAdapter, Reef TWAP oracle | Verified |
| $COOKED curve, $COOKED token | Verified |
| REEF token, REEF presale | Verified |
| NOCAP token, NOCAP LP lock | Verified |
| COOKED x NOCAP Cards (`0xc30918566EE9dA799622E14B14133a21652e4062`) and its royalty router (`0x82444E975E0074f44E7E88647cC84CfC40b7741e`) | Verified |
| ReefFactory, ReefRouter | Not yet: they were built with `metadata.bytecodeHash: "none"`, which the explorer's verifier can't set yet. The Factory embeds the pair's creation code, so it needs that setting to match. Requested from the explorer team. |

## Compiler settings

Solidity **0.8.24**, optimizer **on, 200 runs**, EVM version **berlin** (BlockDAG doesn't support newer opcodes).
Reef was built with `metadata.bytecodeHash: "none"`. Nodal, Handshake and $COOKED were deployed from Remix with the
default metadata hash; that only changes the metadata stamp at the end of the bytecode.

## Run the tests

```bash
npm install
npx hardhat test      # 64 passing
```

The tests run the real contracts together: Reef pools, Nodal routing through the adapter into Reef, the
$COOKED curve graduating into Reef, the Handshake escrow, and the multisig administering Reef. Test-only helper
contracts are `contracts/reef/mocks/`, `contracts/handshake/HandshakeTestTokens.sol` and `contracts/cooked/test/`.

## Known findings (free pre-audit review, 2 Oct 2026)

No critical or high findings. Every finding below except L-5 (a design property) has a test that reproduces it.

| ID | Contract | Severity | Finding |
|---|---|---|---|
| M-1 | Admin multisig | Medium | A removed owner's earlier approvals still count, so after removing an owner a pending transaction can pass with fewer current owners than the threshold. No exposure today: no owner has ever been removed from the multisig. Fixed in `ReefAdminMultisigV2.sol`. |
| L-1 | Handshake | Low | If the fee recipient can't receive BDAG, every fill fails (cancels still work). Keep the fee recipient a plain wallet. |
| L-2 | Handshake | Low | A transfer-tax token on the wanted side pays the maker less than asked. |
| L-3 | Handshake | Low | A token that blocks or pauses the escrow freezes that token's offers until it unblocks. |
| L-4 | Reef | Low | Transfer-tax tokens can be bought but not sold: the router has no fee-on-transfer swap functions. |
| L-5 | Nodal | Low | The owner can point a source at any contract; users are protected by their minimum-output check. |
| O-1 | TWAP oracle | Note | `consult()` returns 0 before the first `update()` (its comment says it reverts) and never says how old its average is. Anything reading it should check `blockTimestampLast`. |

### ReefGuard findings (from 21 Dec 2026)

Reported through ReefGuard, rewarded and fixed in source. The contract fixes take effect with the next deployment of each contract.

| ID | Contract | Severity | Finding |
|---|---|---|---|
| RG-1 | Nodal | Moderate | In `swapExactTokensForTokens`, a route that starts and ends in the same token read the "before" balance after pulling the input in, so the trader was paid only the profit and the input stayed in the router. Fixed and deployed on 22 Dec 2026 (`0x085f21378683Ca64425c39d751ce44DDe890137D`): same-token routes are refused (also in `quote`/`quoteAll`) and the balance is read first. |
| RG-2 | Reef Launchpad | Moderate | Once the refund window opened after a successful sale, anyone could burn the project's bond with `settleBond()` and the launch could still be finalized. Fixed in source: the bond is burned only after refunds have actually started. No sale has run yet. |
| RG-3 | Nodal | High | The per-trade BDAG beta limit only checked native BDAG paid in, so wrapping BDAG first, or selling a token with no limit for BDAG, got past it. No funds at risk. Fixed and deployed on 22 Dec 2026: every BDAG step of a route (in, out or in the middle) is held to the limit. |
| RG-4 | Nodal | Moderate | `minNetAmountOut` was checked before the last transfer to the trader, so a transfer-tax token as the output could leave them with less than the minimum they signed. No token on Nodal has such a tax. Fixed in source: the minimum is now held against what reaches the wallet. Until the next deployment, Nodal's site refuses tokens with a transfer tax. |
| L-6 | Admin multisig | Low | A transaction whose inner call failed stays executable by anyone until an owner revokes it. |

Reef's contracts are Uniswap V2 ported to Solidity 0.8 and renamed (ETH → BDAG). The only logic differences: the
first 1,000 LP units are locked at `0xdead` instead of the zero address, the pair init-code hash is computed rather
than hard-coded, and the router leaves out the fee-on-transfer and `removeLiquidityETHWithPermit` functions.

## Reporting a vulnerability

Please report privately rather than in a public issue: DM [@undercurrent107](https://x.com/undercurrent107) on X, or for Handshake
email security@handshakeotc.fyi.

## License

MIT.

## Launchpad sale v2 (`contracts/reef/ReefLaunchSale.sol`) — not deployed, pending audit

The REEF presale contract that ran on 6 Nov 2026, with its fixed terms turned into per-sale settings. One contract per launch, no owner.

- **Per-sale settings** (constructor tuple, readable with `terms()`): token, router, project wallet, LP beneficiary, fee recipient, fee (bps, capped at 3%; Reef's launchpad uses 2%), sale price and listing price (BDAG wei per whole token, any decimals), soft cap, hard cap, per-wallet cap, start, end, LP lock (180 days minimum).
- **Funding first**: the project sends `tokensRequired()` (every claim plus the pool at the hard cap) before `buy()` takes any BDAG.
- **Finalize** (anyone, after the end or at the hard cap, if the soft cap was reached): the fee goes to the treasury as WBDAG; all the rest of the raise is paired at the listing price; every token not owed to a buyer is burned; the LP stays locked.
- **Failed sales**: under the soft cap, refunds open at the end; above it but not finalized within 7 days, refunds open then. `returnTokens()` sends the project its tokens back and, like the first refund, disables finalize.
- Carried over from the REEF presale: pool seeded by direct mint (dust can't block it), a pair with existing liquidity or more than 1% of the launch tokens pre-loaded is refused. New: fee-on-transfer tokens are refused at finalize.

- **Project bond** (`bondToken` = REEF, `bondAmount` = 1,000 REEF for Reef launches): must be in the contract before `buy()` takes BDAG. `settleBond()` (anyone) burns it only if buyers reached the soft cap but the pool never opened and they had to refund; otherwise it goes back to the project wallet, when the LP lock ends after a launch, or when refunds open if the soft cap was missed. `bondOutcome()` shows which.

- **TOKEN/REEF routing pool** (`reefToken`, `reefSliceBps` = 2000, `minReefDepth` = 10M BDAG for Reef launches): at finalize, 20% of the pooled BDAG buys REEF straight from the REEF/BDAG pool and is paired with the token at the same listing price; both LPs are locked and `withdrawLP()` releases both. It is **skipped, never reverted**, when: no REEF/BDAG pool existed at deployment (1), the slice is too small (2), under a day since deployment (3), the REEF pool holds under `minReefDepth` (4), REEF bought would be more than 5% off its average price since deployment, i.e. someone pushed it (5), or the TOKEN/REEF pool was already seeded (6). The reason is in the `ReefSliceSkipped` event; skipped means everything goes to TOKEN/BDAG.

Tests: `npx hardhat test test/reef-launch-sale.test.js` (25). Deployed size 13.3 KB (limit 24 KB).
