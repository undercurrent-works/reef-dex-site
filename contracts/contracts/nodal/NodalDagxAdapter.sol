// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/**
 * NodalDagxAdapter
 * =============================================================================
 * Lets NodalRouter route trades through the DAGX DEX (dagx.co.uk), the second
 * DEX on BlockDAG chain 1404.
 *
 * DAGX's router uses the same function names as Reef's (swapExactBDAGForTokens,
 * swapExactTokensForBDAG) and the same wrapped BDAG, so this is NodalReefAdapter
 * with the names changed: the logic is line for line the same.
 *
 * Design:
 *  - Stateless pass-through. No owner, no admin functions, nothing that can be
 *    changed after deployment. The DAGX router address is fixed at construction.
 *  - Holds no funds between transactions. Input tokens go straight from the
 *    caller to DAGX, and DAGX pays the output straight to `to` (NodalRouter).
 *  - Slippage is enforced by NodalRouter (minNetAmountOut, measured by what
 *    reaches the trader's wallet), so it doesn't rely on DAGX's own checks.
 *  - DAGX isn't built by Nodal's team, and its pools can be upgraded by their
 *    owners. A trade can only ever move the amount the trader put into it.
 *  - No imports, so it verifies as a single file on the explorer.
 *
 * Compiler: Solidity 0.8.24, EVM version Berlin, optimizer 200 runs.
 */

interface IDagxRouter {
    function WBDAG() external view returns (address);

    function getAmountsOut(uint256 amountIn, address[] calldata path)
        external view returns (uint256[] memory amounts);

    function swapExactTokensForTokens(
        uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline
    ) external returns (uint256[] memory amounts);

    function swapExactBDAGForTokens(
        uint256 amountOutMin, address[] calldata path, address to, uint256 deadline
    ) external payable returns (uint256[] memory amounts);

    function swapExactTokensForBDAG(
        uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline
    ) external returns (uint256[] memory amounts);
}

contract NodalDagxAdapter {
    /// @notice The DAGX router every call is forwarded to. Fixed forever.
    IDagxRouter public immutable dagx;

    uint256 private _locked = 1;

    modifier nonReentrant() {
        require(_locked == 1, "reentrant");
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(address dagxRouter) {
        require(dagxRouter != address(0), "router=0");
        dagx = IDagxRouter(dagxRouter);
    }

    /// @notice DAGX's wrapped-BDAG token. NodalRouter's BDAG swaps need this as the
    /// first (BDAG in) or last (BDAG out) entry of `path`.
    function WBDAG() external view returns (address) {
        return dagx.WBDAG();
    }

    // ------------------------------------------------------------------
    // Quoting: same name on both sides, forwarded as-is
    // ------------------------------------------------------------------

    function getAmountsOut(uint256 amountIn, address[] calldata path)
        external view returns (uint256[] memory amounts)
    {
        return dagx.getAmountsOut(amountIn, path);
    }

    // ------------------------------------------------------------------
    // Swaps: V2 names in, DAGX names out
    // ------------------------------------------------------------------

    function swapExactTokensForTokens(
        uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline
    ) external nonReentrant returns (uint256[] memory amounts) {
        _pullAndApprove(path[0], amountIn);
        return dagx.swapExactTokensForTokens(amountIn, amountOutMin, path, to, deadline);
    }

    function swapExactETHForTokens(
        uint256 amountOutMin, address[] calldata path, address to, uint256 deadline
    ) external payable nonReentrant returns (uint256[] memory amounts) {
        return dagx.swapExactBDAGForTokens{value: msg.value}(amountOutMin, path, to, deadline);
    }

    function swapExactTokensForETH(
        uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline
    ) external nonReentrant returns (uint256[] memory amounts) {
        _pullAndApprove(path[0], amountIn);
        return dagx.swapExactTokensForBDAG(amountIn, amountOutMin, path, to, deadline);
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    /// @dev Pull `amount` of `token` from the caller, then approve DAGX for exactly
    /// that amount. Handles tokens that return no bool (USDT-style) and tokens that
    /// refuse to change a non-zero allowance (by resetting to zero first).
    function _pullAndApprove(address token, uint256 amount) private {
        _call(token, abi.encodeWithSelector(0x23b872dd, msg.sender, address(this), amount)); // transferFrom
        _call(token, abi.encodeWithSelector(0x095ea7b3, address(dagx), 0));                 // approve(dagx, 0)
        _call(token, abi.encodeWithSelector(0x095ea7b3, address(dagx), amount));            // approve(dagx, amount)
    }

    function _call(address token, bytes memory data) private {
        require(token.code.length > 0, "not a token");
        (bool ok, bytes memory ret) = token.call(data);
        require(ok && (ret.length == 0 || abi.decode(ret, (bool))), "token call failed");
    }

    /// @dev Reject stray BDAG. DAGX pays native BDAG straight to `to`, never to this
    /// contract, so there is no legitimate reason for BDAG to arrive here.
    receive() external payable {
        revert("no direct BDAG");
    }
}
