import { expect } from "chai";
import hre from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { parseEther, getAddress, type Address } from "viem";
import WETH9 from "@uniswap/v2-periphery/build/WETH9.json";
import Factory from "@uniswap/v2-core/build/UniswapV2Factory.json";
import Router from "@uniswap/v2-periphery/build/UniswapV2Router02.json";

const DEAD = "0x000000000000000000000000000000000000dEaD" as Address;
const PAIR_ABI = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "totalSupply", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "transfer", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "getReserves", stateMutability: "view", inputs: [], outputs: [{ type: "uint112" }, { type: "uint112" }, { type: "uint32" }] },
] as const;

async function setup() {
  const [dev, team, buyer, fee] = await hre.viem.getWalletClients();
  const pub = await hre.viem.getPublicClient();
  const deployRaw = async (art: any, args: any[] = []) => {
    const hash = await dev.deployContract({ abi: art.abi, bytecode: (art.bytecode.startsWith("0x") ? art.bytecode : "0x" + art.bytecode) as `0x${string}`, args });
    const r = await pub.waitForTransactionReceipt({ hash });
    return r.contractAddress as Address;
  };
  const weth = await deployRaw(WETH9);
  const v2f = await deployRaw(Factory, [dev.account.address]);
  const router = await deployRaw(Router, [v2f, weth]);
  const locker = await hre.viem.deployContract("LpLocker");
  const factory = await hre.viem.deployContract("LaunchFactory", [router, locker.address]);
  return { dev, team, buyer, fee, pub, weth, v2f, router, locker, factory };
}

const supply = parseEther("1000000000");
function params(over: Partial<any> = {}, team?: Address) {
  return {
    name: "Lumen Moth", symbol: "MOTH", supply,
    allocations: team ? [{ to: team, amount: supply / 20n }] : [],
    feeWallet: "0x0000000000000000000000000000000000000000" as Address,
    buyTaxBps: 0, sellTaxBps: 0, maxWalletBps: 0, lockBps: 0, unlockAt: 0n, burnBps: 0, ...over,
  };
}

async function launch(ctx: any, p: any, eth = parseEther("1")) {
  const { factory, pub, dev } = ctx;
  const { result } = await factory.simulate.launch([p], { value: eth, account: dev.account });
  const hash = await factory.write.launch([p], { value: eth });
  await pub.waitForTransactionReceipt({ hash });
  const [token, pair] = result as [Address, Address, bigint];
  return { token: await hre.viem.getContractAt("LaunchToken", token), pair };
}

describe("LaunchFactory + LpLocker on a real Uniswap V2", () => {
  it("launches, splits LP into burned / locked / free, and pays allocations", async () => {
    const ctx = await setup();
    const now = BigInt(await time.latest());
    const { token, pair } = await launch(ctx, params({ lockBps: 5000, burnBps: 2500, unlockAt: now + 86400n }, ctx.team.account.address));
    const lp = (a: Address) => ctx.pub.readContract({ address: pair, abi: PAIR_ABI, functionName: "balanceOf", args: [a] });
    const free = await lp(ctx.dev.account.address), dead = await lp(DEAD), locked = await lp(ctx.locker.address);
    expect(free > 0n && dead > 0n && locked > 0n).to.equal(true);
    expect(locked / 1000n).to.equal((free * 2n) / 1000n);
    expect(await token.read.balanceOf([ctx.team.account.address])).to.equal(supply / 20n);
    expect(await token.read.balanceOf([ctx.factory.address])).to.equal(0n);
    const [amt] = await ctx.locker.read.lockedAmount([pair]);
    expect(amt).to.equal(locked);
  });

  it("charges buy and sell tax to the fee wallet and still lets the dev remove liquidity", async () => {
    const ctx = await setup();
    const { token, pair } = await launch(ctx, params({ buyTaxBps: 300, sellTaxBps: 300, feeWallet: ctx.fee.account.address }));
    const router = await hre.viem.getContractAt("contracts/interfaces/IUniswapV2.sol:IUniswapV2Router02", ctx.router);
    const path = [ctx.weth, token.address];
    const dl = BigInt(await time.latest()) + 600n;
    await router.write.swapExactETHForTokensSupportingFeeOnTransferTokens([0n, path, ctx.buyer.account.address, dl], { value: parseEther("0.1"), account: ctx.buyer.account });
    const got = await token.read.balanceOf([ctx.buyer.account.address]);
    const feeAfterBuy = await token.read.balanceOf([ctx.fee.account.address]);
    expect(got > 0n).to.equal(true);
    const bps = feeAfterBuy * 10000n / (got + feeAfterBuy); expect(bps >= 299n && bps <= 300n).to.equal(true);
    await token.write.approve([ctx.router, got], { account: ctx.buyer.account });
    await router.write.swapExactTokensForETHSupportingFeeOnTransferTokens([got, 0n, [token.address, ctx.weth], ctx.buyer.account.address, dl], { account: ctx.buyer.account });
    expect(await token.read.balanceOf([ctx.fee.account.address]) > feeAfterBuy).to.equal(true);

    // remove 100% of the dev's LP
    const lpBal = await ctx.pub.readContract({ address: pair, abi: PAIR_ABI, functionName: "balanceOf", args: [ctx.dev.account.address] });
    await ctx.dev.writeContract({ address: pair, abi: PAIR_ABI, functionName: "approve", args: [ctx.router, lpBal] });
    const before = await ctx.pub.getBalance({ address: ctx.dev.account.address });
    await router.write.removeLiquidityETHSupportingFeeOnTransferTokens([token.address, lpBal, 0n, 0n, ctx.dev.account.address, dl]);
    const after = await ctx.pub.getBalance({ address: ctx.dev.account.address });
    expect(after - before > parseEther("0.9")).to.equal(true);
  });

  it("enforces max wallet until the owner lifts it, and taxes can only go down", async () => {
    const ctx = await setup();
    const { token } = await launch(ctx, params({ maxWalletBps: 100, buyTaxBps: 200, feeWallet: ctx.fee.account.address }));
    const router = await hre.viem.getContractAt("contracts/interfaces/IUniswapV2.sol:IUniswapV2Router02", ctx.router);
    const dl = BigInt(await time.latest()) + 600n;
    let failed = false;
    try { await router.write.swapExactETHForTokensSupportingFeeOnTransferTokens([0n, [ctx.weth, token.address], ctx.buyer.account.address, dl], { value: parseEther("0.5"), account: ctx.buyer.account }); } catch { failed = true; }
    expect(failed).to.equal(true);
    await token.write.removeLimits();
    await router.write.swapExactETHForTokensSupportingFeeOnTransferTokens([0n, [ctx.weth, token.address], ctx.buyer.account.address, dl], { value: parseEther("0.5"), account: ctx.buyer.account });
    let raised = false;
    try { await token.write.lowerTaxes([300, 0]); } catch { raised = true; }
    expect(raised).to.equal(true);
    await token.write.lowerTaxes([0, 0]);
    expect(await token.read.buyTaxBps()).to.equal(0);
  });

  it("locks later from the dev wallet, withdraws after expiry, burns, and adds liquidity", async () => {
    const ctx = await setup();
    const { token, pair } = await launch(ctx, params({}, ctx.team.account.address));
    const lpBal = await ctx.pub.readContract({ address: pair, abi: PAIR_ABI, functionName: "balanceOf", args: [ctx.dev.account.address] });
    const half = lpBal / 2n;
    await ctx.dev.writeContract({ address: pair, abi: PAIR_ABI, functionName: "approve", args: [ctx.locker.address, half] });
    const until = BigInt(await time.latest()) + 3600n;
    await ctx.locker.write.lock([pair, half, until, ctx.dev.account.address]);
    let early = false;
    try { await ctx.locker.write.withdraw([0n]); } catch { early = true; }
    expect(early).to.equal(true);
    await time.increase(3601);
    await ctx.locker.write.withdraw([0n]);
    // burn a quarter
    await ctx.dev.writeContract({ address: pair, abi: PAIR_ABI, functionName: "transfer", args: [DEAD, lpBal / 4n] });
    expect(await ctx.pub.readContract({ address: pair, abi: PAIR_ABI, functionName: "balanceOf", args: [DEAD] })).to.equal(lpBal / 4n);
    // add liquidity with the team's tokens (team -> dev first)
    const amt = supply / 100n;
    await token.write.transfer([ctx.dev.account.address, amt], { account: ctx.team.account });
    await token.write.approve([ctx.router, amt]);
    const router = await hre.viem.getContractAt("contracts/interfaces/IUniswapV2.sol:IUniswapV2Router02", ctx.router);
    const dl = BigInt(await time.latest()) + 600n;
    const before = await ctx.pub.readContract({ address: pair, abi: PAIR_ABI, functionName: "balanceOf", args: [ctx.dev.account.address] });
    await router.write.addLiquidityETH([token.address, amt, 0n, 0n, ctx.dev.account.address, dl], { value: parseEther("0.05") });
    const after = await ctx.pub.readContract({ address: pair, abi: PAIR_ABI, functionName: "balanceOf", args: [ctx.dev.account.address] });
    expect(after > before).to.equal(true);
  });

  it("rejects bad parameters", async () => {
    const ctx = await setup();
    const bad = async (p: any, eth = parseEther("1")) => { try { await ctx.factory.write.launch([p], { value: eth }); return false; } catch { return true; } };
    expect(await bad(params(), 0n)).to.equal(true);
    expect(await bad(params({ lockBps: 6000, burnBps: 5000, unlockAt: BigInt(await time.latest()) + 100n }))).to.equal(true);
    expect(await bad(params({ buyTaxBps: 600, feeWallet: ctx.fee.account.address }))).to.equal(true);
    expect(await bad(params({ lockBps: 1000, unlockAt: 1n }))).to.equal(true);
  });
});
