# Reef and Uniswap V2: what's the same, and what's different

Reef's core (Factory, Pair, LP token, Router, library) follows Uniswap V2's design: the same constant-product
maths, the same 0.30% swap fee, the same protocol-fee option, and the same safety checks. It was rewritten for
Solidity 0.8.24 rather than copied byte for byte, so **Uniswap's audits don't automatically cover Reef**. This file
lists every difference, so a reviewer only has to check the changes, not the whole design from scratch.

Compared against Uniswap's published npm packages: `@uniswap/v2-core@1.0.1` and `@uniswap/v2-periphery@1.1.0-beta.0`
(UniswapV2Router02). Last checked 13 December 2026.

## Who holds the funds

- **Swaps:** a swapper's tokens go into a pool and the output comes straight back in the same transaction. Nothing is
  held for them between trades. The Router is tested to keep nothing between transactions.
- **Liquidity:** like every AMM, a pool holds the liquidity: that's what a pool is. The tokens in a pool can only be
  withdrawn by burning that pool's LP tokens, which belong to the wallets that added the liquidity.
- **Reef itself:** the Router and Factory have no owner, no pause, no blocklist and no upgrade path. The one admin role
  (`feeToSetter`, held by a 2-of-3 multisig) only chooses where the optional 0.05% protocol fee goes, exactly as in
  Uniswap V2. It cannot move or freeze anything in a pool.

## Size (lines, including comments)

| Contract | Reef | Uniswap V2 equivalent |
|---|---|---|
| Factory | `ReefFactory.sol`, 58 lines | `UniswapV2Factory.sol` |
| Pair (pool) | `ReefPair.sol`, 213 lines | `UniswapV2Pair.sol` |
| LP token | `ReefERC20.sol`, 102 lines | `UniswapV2ERC20.sol` |
| Router | `ReefRouter.sol`, 286 lines | `UniswapV2Router02.sol` (446 lines) |
| Wrapped native | `WBDAG.sol`, 69 lines | WETH9 |
| Libraries | `ReefLibrary`, `TransferHelper`, `Math`, `UQ112x112` | Same names in Uniswap |

## Changes that apply everywhere

| Change | Why | Effect on safety |
|---|---|---|
| Solidity 0.5.16/0.6.6 → **0.8.24** | Current compiler | 0.8 checks every addition and subtraction for overflow, which replaces Uniswap's `SafeMath`. The places where Uniswap *wants* numbers to wrap around (the timestamp and the price accumulators in `_update`, and `UQ112x112`) are wrapped in `unchecked` blocks, so they behave exactly as Uniswap's do. |
| Names: `UniswapV2` → `Reef`, `ETH`/`WETH` → `BDAG`/`WBDAG` | Branding | None. |
| Error messages start with `Reef:` / `ReefRouter:` | Branding | None. |
| Licence headers MIT | Reef's own code | None. |

## Pair (`ReefPair.sol`)

| Uniswap V2 | Reef | Effect |
|---|---|---|
| First `MINIMUM_LIQUIDITY` (1,000 wei of LP) minted to `address(0)` | Minted to `0x…dEaD` | Same purpose: that sliver of LP can never be redeemed. Total supply maths is identical. |
| Flash-swap callback `uniswapV2Call` (`IUniswapV2Callee`) | `reefCall` (`IReefCallee`) | Renamed only. Same check that `to` isn't one of the pool's tokens, and the same `K` check after the callback. |
| `mint`, `burn`, `swap`, `skim`, `sync`, `_update`, `_mintFee`, `lock` | Same logic, line for line | The 0.30% fee (`* 1000 - amountIn * 3`), the `K` invariant check, the 1/6 protocol-fee formula (`rootK * 5 + rootKLast`) and the re-entrancy lock are unchanged. |

## LP token (`ReefERC20.sol`)

| Uniswap V2 | Reef | Effect |
|---|---|---|
| Name "Uniswap V2", symbol "UNI-V2" | "Reef LP Token", "REEF-LP" | Branding. |
| `PERMIT_TYPEHASH` written out as a hex constant | Computed with `keccak256(...)` from the same string | Same value, with no risk of a mistyped constant. |
| `permit`, `transferFrom` with the unlimited-allowance shortcut, `DOMAIN_SEPARATOR` set in the constructor | Same | Unchanged. |

## Factory (`ReefFactory.sol`)

Same as Uniswap V2: anyone can create a pair, pairs are deployed with `create2`, and `feeToSetter` can only set
`feeTo` or hand over its own role. No changes beyond the compiler and names.

## Router (`ReefRouter.sol`)

| Uniswap V2 Router02 | Reef | Effect |
|---|---|---|
| `addLiquidity`, `addLiquidityETH`, `removeLiquidity`, `removeLiquidityETH`, `removeLiquidityWithPermit`, the six plain `swap…` functions, `quote`, `getAmount(s)In/Out` | All present (ETH → BDAG), same logic | Unchanged behaviour. |
| `removeLiquidityETHWithPermit` | **Removed** | Less code. Native-BDAG removal needs a normal approval first. |
| The five `…SupportingFeeOnTransferTokens` functions | **Removed** | Less code. Tokens that tax every transfer can be bought but not sold through Reef (this is stated in the FAQ). |
| `assert(IWETH(WETH).transfer(pair, amountETH))` | `require(...)` | Same check; a failure reverts with a normal error instead of using up all gas. |
| `receive()` accepts ETH only from WETH (`assert`) | Same rule, using `require` with a message | Same rule. |
| `pairFor` uses a hard-coded init code hash | Computes `keccak256(type(ReefPair).creationCode)` | Same address result, with no risk of a mistyped hash. Costs slightly more gas. |

## Wrapped BDAG (`WBDAG.sol`)

A standard deposit/withdraw wrapper, like WETH9, written for 0.8.24. Tested: every WBDAG is backed 1:1 by BDAG.

## What this does and doesn't show

- It shows Reef's core is the Uniswap V2 design with a short, listed set of changes, most of which **remove** code.
- It is not an audit. A reviewer should still check the changes above, and that the 0.8 rewrite kept every check.
  The [security page](https://reefdex.fyi/security/) lists the tests and review Reef has had so far.
- Add-ons outside the core (Launchpad sale, Reef Lock, Kitchen, presale, vesting, airdrop, TWAP oracle) are separate
  contracts and are not covered by this comparison.
