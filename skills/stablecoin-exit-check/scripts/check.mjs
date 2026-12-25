// node check.mjs --token USDC --chain base [--to 0x...] [--json] [--fresh]
import { buy, isMain, report, verdictOf } from "./biq.mjs";

const RPC = {
  base: ["https://mainnet.base.org", "https://base-rpc.publicnode.com"],
  ethereum: ["https://ethereum-rpc.publicnode.com", "https://eth.drpc.org"],
  arbitrum: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com"],
};
/** Circle's published contracts. The paid data must name the same one. */
export const CONTRACT = {
  "base:USDC": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
  "ethereum:USDC": "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
  "arbitrum:USDC": "0xaf88d065e77c8cc2239327c5edb3a432268e5831",
  "base:EURC": "0x60a3e35cc302bfa44cb288bc5a4f316fdb1adb42",
  "ethereum:EURC": "0x1abaea1f7c830bd89acc67ec4af516284b1bc33c",
};
const DAY = 86_400_000;

/** Free: ask the token contract whether the recipient is frozen. */
export async function isBlacklisted(chain, contract, address, fetchFn = fetch) {
  const data = "0xfe575a87" + address.slice(2).toLowerCase().padStart(64, "0"); // isBlacklisted(address)
  for (const url of RPC[chain]) {
    try {
      const res = await fetchFn(url, {
        method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: contract, data }, "latest"] }),
      });
      const { result } = await res.json();
      if (/^0x[0-9a-f]{64}$/i.test(result ?? "")) return BigInt(result) !== 0n;
    } catch { /* try the next node */ }
  }
  throw new Error("could not read the recipient's status on chain");
}

export function judge(rows, { chain, token, now }) {
  const r = Array.isArray(rows) && rows.find((x) => x.chain === chain && x.token === token);
  if (!r) return verdictOf([["ask", `no data for ${token} on ${chain}`]]);
  if (r.contract?.toLowerCase() !== CONTRACT[`${chain}:${token}`]) throw new Error(`the data names another contract: ${r.contract}`);
  const f = [];
  if (r.paused === true) f.push(["stop", `${token} transfers are paused on ${chain}`]);
  else if (r.paused !== false) f.push(["ask", "the pause status is unknown"]);
  const old = now - Date.parse(r.asOfTime);
  if (!(old <= 2 * DAY)) f.push(["ask", `the data ends at ${r.asOfTime}`]);
  if (r.lastUpgradeAt && now - Date.parse(r.lastUpgradeAt) < 7 * DAY) f.push(["ask", `the token contract was upgraded on ${r.lastUpgradeAt.slice(0, 10)}`]);
  const e = r.lastControlEvent;
  if (e && !/^(Minter|Blacklisted|UnBlacklisted)/.test(e.type) && now - Date.parse(e.time) < 3 * DAY) f.push(["ask", `recent control event: ${e.type} on ${e.time.slice(0, 10)}`]);
  const d7 = r.supplyChange?.d7;
  const before = r.totalSupply - d7;
  if (typeof d7 === "number" && before > 0 && d7 / before <= -0.15) f.push(["ask", `supply on ${chain} fell ${Math.round((-d7 / before) * 100)}% in 7 days`]);
  if (r.openGaps > 0) f.push(["ask", `the history has ${r.openGaps} unread gap(s)`]);
  return verdictOf(f, `${token} on ${chain} is not paused, no recent upgrade, supply steady (as of ${r.asOfDay})`);
}

export async function check({ token = "USDC", chain = "base", to, fresh }, deps = {}) {
  const contract = CONTRACT[`${chain}:${token}`];
  if (!contract) throw new Error(`choose one of ${Object.keys(CONTRACT).join(", ")}`);
  if (to !== undefined && !/^0x[0-9a-fA-F]{40}$/.test(to)) throw new Error("--to needs a 0x address");
  // Free check first: if the recipient is frozen there is nothing to buy.
  if (to && (await isBlacklisted(chain, contract, to, deps.rpcFetch))) {
    return { verdict: "stop", reasons: [`${to} is on the ${token} blacklist on ${chain}: the transfer would fail`], payment: null };
  }
  const { body, payment } = await buy("/api/x402/v1/stablecoins", { maxUsd: 0.02, cacheMin: 60, fresh }, deps);
  return { ...judge(body.data, { chain, token, now: (deps.now ?? Date.now)() }), payment };
}

if (isMain(import.meta)) {
  const a = process.argv.slice(2);
  const opt = (n) => (a.includes(n) ? (a[a.indexOf(n) + 1] ?? "") : undefined);
  await report(() => check({ token: opt("--token")?.toUpperCase(), chain: opt("--chain")?.toLowerCase(), to: opt("--to"), fresh: a.includes("--fresh") }), a.includes("--json"));
}
