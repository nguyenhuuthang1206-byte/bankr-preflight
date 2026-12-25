// Buys one Blockchain IQ resource over x402. Shared by the three skills: edit
// lib/biq.mjs, then run "npm run sync" to copy it into each skill folder.
//
// Two ways to pay:
//   Bankr wallet   the `bankr` CLI, logged in. No packages, no private key.
//   Own wallet     AGENT_PRIVATE_KEY, or a signer passed in, plus `npm install` at the repository root.
import { exec, execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const BASE = "eip155:8453";
export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const BIQ_PAY_TO = "0x617dA9383fbA67e86137BC4924b8b7E400fB7C9e";
const ORIGIN = "https://www.blockchainiq.co";
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

/** Read the x402 terms of any endpoint without paying. Returns null if it does not answer 402. */
export async function quote(url, fetchFn = fetch) {
  const res = await fetchFn(url, { headers: { accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(20_000) });
  if (res.status !== 402) return { status: res.status, terms: null };
  const header = res.headers.get("payment-required");
  try {
    const terms = header ? JSON.parse(Buffer.from(header, "base64").toString("utf8")) : await res.json();
    return { status: 402, terms: Array.isArray(terms?.accepts) ? terms : null };
  } catch {
    return { status: 402, terms: null };
  }
}

/** The USDC-on-Base offer, or an error that explains what is wrong. Nothing is signed here. */
export function vet(terms, url, maxUsd, payTo = BIQ_PAY_TO) {
  if (terms.resource?.url && terms.resource.url.split("?")[0] !== url.split("?")[0]) {
    throw new Error(`refused: the terms are for ${terms.resource.url}`);
  }
  const offer = terms.accepts.find((a) => a.scheme === "exact" && a.network === BASE && same(a.asset, USDC_BASE));
  if (!offer) throw new Error("refused: no USDC on Base offer");
  if (!same(offer.payTo, payTo)) throw new Error(`refused: unexpected payee ${offer.payTo}`);
  if (!/^[1-9]\d*$/.test(offer.amount)) throw new Error(`refused: invalid price ${offer.amount}`);
  if (BigInt(offer.amount) > BigInt(Math.round(maxUsd * 1e6))) {
    throw new Error(`refused: price $${Number(offer.amount) / 1e6} is above the $${maxUsd} cap`);
  }
  return offer;
}

function run(file, args) {
  return new Promise((ok, no) => {
    const done = (e, out, err) => {
      if (!e) return ok(out);
      if (e.code === "ENOENT" || e.code === 127 || /not recognized|not found/i.test(err)) {
        return no(new Error("no way to pay: log in with the bankr CLI, or set AGENT_PRIVATE_KEY. Nothing was paid"));
      }
      no(new Error((err || e.message).trim().split("\n").pop()));
    };
    const o = { timeout: 90_000, maxBuffer: 8 << 20 };
    // npm installs a .cmd shim on Windows, which needs a shell. Every argument is built in this file, never user text.
    if (process.platform === "win32") exec([file, ...args.map((x) => `"${x}"`)].join(" "), o, done);
    else execFile(file, args, o, done);
  });
}

async function payWithBankr(url, maxUsd, runFn) {
  const out = await runFn("bankr", ["x402", "call", url, "--max-payment", String(maxUsd), "-y", "--raw"]);
  const r = JSON.parse(out.slice(out.indexOf("{")));
  if (!r.success) throw new Error(`Bankr did not complete the call: ${r.error ?? "unknown error"}`);
  if (r.status >= 400) throw new Error(`the seller answered ${r.status}`);
  const body = typeof r.response === "string" ? JSON.parse(r.response) : r.response;
  return { body, payment: { by: "bankr wallet", usd: r.paymentMade?.amountUsd ?? 0, transaction: r.paymentMade?.transaction ?? null } };
}

async function payWithSigner(url, terms, offer, { key, signer }, fetchFn) {
  let core, evm, accounts;
  try {
    [core, evm, accounts] = await Promise.all([import("@x402/core/client"), import("@x402/evm/exact/client"), import("viem/accounts")]);
  } catch {
    throw new Error("paying without the Bankr CLI needs `npm install` at the repository root");
  }
  const http = new core.x402HTTPClient(new core.x402Client().register(BASE, new evm.ExactEvmScheme(signer ?? accounts.privateKeyToAccount(key))));
  const headers = http.encodePaymentSignatureHeader(await http.createPaymentPayload({ ...terms, accepts: [offer] }));
  let why = "no reply";
  // A retry resends the same authorization. Its nonce lets USDC settle it once at most.
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetchFn(url, { headers: { accept: "application/json", ...headers }, redirect: "error", signal: AbortSignal.timeout(30_000) });
      const text = await res.text();
      let settled = null;
      try { settled = http.getPaymentSettleResponse((h) => res.headers.get(h)); } catch { /* no receipt */ }
      if (res.ok && settled?.success) {
        return { body: JSON.parse(text), payment: { by: signer ? "browser wallet" : "own key", usd: Number(offer.amount) / 1e6, transaction: settled.transaction } };
      }
      if (settled?.success) throw Object.assign(new Error(`paid in ${settled.transaction}, but the seller answered ${res.status}`), { final: true });
      if (res.status === 402 && i === 0) throw Object.assign(new Error("payment rejected: check the wallet's USDC on Base"), { final: true });
      why = `HTTP ${res.status} without a receipt`;
    } catch (e) {
      if (e.final || e instanceof SyntaxError) throw e;
      why = e.message;
    }
  }
  throw new Error(`payment sent, outcome unknown (${why}). Check the wallet before running this again`);
}

function agentKey(env) {
  if (!env.AGENT_PRIVATE_KEY) {
    for (let d = dirname(fileURLToPath(import.meta.url)), i = 0; i < 5; i++, d = resolve(d, "..")) {
      if (existsSync(join(d, ".env"))) { process.loadEnvFile(join(d, ".env")); break; }
    }
  }
  const key = env.AGENT_PRIVATE_KEY;
  if (key && !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error("AGENT_PRIVATE_KEY must be 0x followed by 64 hex characters");
  return key;
}

/**
 * Buy a resource, or reuse a copy younger than cacheMin.
 * deps lets the tests replace fetch, the bankr command, the clock and the cache folder.
 */
export async function buy(path, { maxUsd, cacheMin, fresh = false }, deps = {}) {
  const { fetch: fetchFn = fetch, run: runFn = run, now = Date.now, env = process.env, origin = ORIGIN,
    cacheDir = join(homedir(), ".cache", "bankr-preflight") } = deps;
  const url = origin + path;
  const file = join(cacheDir, createHash("sha256").update(url).digest("hex").slice(0, 24) + ".json");
  if (!fresh && existsSync(file)) {
    try {
      const c = JSON.parse(readFileSync(file, "utf8"));
      if (now() - c.at < cacheMin * 60_000) return { ...c, payment: { ...c.payment, cached: true } };
    } catch { /* unreadable cache: buy again */ }
  }

  const { status, terms } = await quote(url, fetchFn);
  if (!terms) throw new Error(`Blockchain IQ answered ${status} without a price. Nothing was paid`);
  const offer = vet(terms, url, maxUsd);
  const { signer } = deps;
  const key = signer ? null : agentKey(env);
  const paid = signer || key ? await payWithSigner(url, terms, offer, { key, signer }, fetchFn) : await payWithBankr(url, maxUsd, runFn);

  const record = { at: now(), ...paid };
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(`${file}.${process.pid}`, JSON.stringify(record));
  renameSync(`${file}.${process.pid}`, file);
  return record;
}

export const EXIT = { go: 0, ask: 10, stop: 20 };

/** Print one verdict and set the exit code. Any failure becomes "ask", never "go". */
export async function report(check, json) {
  let r;
  try {
    r = await check();
  } catch (e) {
    r = { verdict: "ask", reasons: [`check not completed: ${e.message}`], payment: null };
  }
  if (json) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`verdict  ${r.verdict.toUpperCase()}`);
    for (const x of r.reasons) console.log(`         ${x}`);
    const p = r.payment;
    if (p) console.log(`paid     ${p.cached ? "nothing, reused an earlier purchase" : `$${p.usd.toFixed(2)} by ${p.by}`}${p.transaction ? `\ntx       ${p.transaction}` : ""}`);
  }
  process.exitCode = EXIT[r.verdict];
}

/** Collects findings; the strictest one decides. */
export function verdictOf(findings, ok) {
  for (const level of ["stop", "ask"]) {
    const hit = findings.filter((f) => f[0] === level).map((f) => f[1]);
    if (hit.length) return { verdict: level, reasons: hit };
  }
  return { verdict: "go", reasons: [ok] };
}

export const isMain = (meta) => process.argv[1] && resolve(process.argv[1]) === fileURLToPath(meta.url);
