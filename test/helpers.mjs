import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyTypedData } from "viem";

export const NOW = Date.parse("2026-10-14T12:00:00Z");
export const PAYEE = "0x617dA9383fbA67e86137BC4924b8b7E400fB7C9e";
const ASSET = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
const TYPES = { TransferWithAuthorization: [["from", "address"], ["to", "address"], ["value", "uint256"], ["validAfter", "uint256"], ["validBefore", "uint256"], ["nonce", "bytes32"]].map(([name, type]) => ({ name, type })) };

export const offer = (o = {}) => ({ scheme: "exact", network: "eip155:8453", amount: "10000", asset: ASSET, payTo: PAYEE, maxTimeoutSeconds: 300, extra: { name: "USD Coin", version: "2" }, ...o });
export const terms402 = (url, o, resource = url) =>
  new Response("{}", { status: 402, headers: { "PAYMENT-REQUIRED": b64({ x402Version: 2, resource: { url: resource }, accepts: [offer(o)] }) } });

/** An in-memory seller plus a fake `bankr` command. It checks real signatures and reused nonces. */
export function world(t, data, { price, drop = 0, bankr, other } = {}) {
  const s = { quotes: 0, bankrCalls: [], settled: new Set(), sent: [] };
  const cacheDir = mkdtempSync(join(tmpdir(), "preflight-"));
  t.after(() => rmSync(cacheDir, { recursive: true }));
  s.deps = {
    cacheDir, env: {}, now: () => NOW,
    fetch: async (url, init) => {
      const sig = init.headers["PAYMENT-SIGNATURE"];
      if (other && !url.startsWith("https://www.blockchainiq.co")) return other(url);
      if (!sig) { s.quotes++; return terms402(url, price); }
      s.sent.push(sig);
      const { payload } = JSON.parse(Buffer.from(sig, "base64").toString());
      const a = payload.authorization;
      const ok = await verifyTypedData({ address: a.from, signature: payload.signature, primaryType: "TransferWithAuthorization", types: TYPES, message: a, domain: { name: "USD Coin", version: "2", chainId: 8453, verifyingContract: ASSET } });
      if (!ok) return terms402(url, price);
      s.settled.add(a.nonce);
      if (drop-- > 0) throw new Error("socket closed");
      return new Response(JSON.stringify({ data }), { headers: { "PAYMENT-RESPONSE": b64({ success: true, transaction: "0xabc", network: "eip155:8453" }) } });
    },
    run: async (file, args) => {
      s.bankrCalls.push([file, ...args]);
      return JSON.stringify(bankr ?? { success: true, status: 200, response: { data }, paymentMade: { amountUsd: 0.01, network: "base" } });
    },
  };
  return s;
}
