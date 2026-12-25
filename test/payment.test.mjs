import assert from "node:assert/strict";
import { test } from "node:test";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { buy } from "../lib/biq.mjs";
import { world } from "./helpers.mjs";

const go = (s, o) => buy("/api/x402/v1/brief", { maxUsd: 0.02, cacheMin: 5, ...o }, s.deps);

test("the Bankr wallet pays with a cap, and the copy is reused", async (t) => {
  const s = world(t, { n: 1 });
  const a = await go(s);
  assert.deepEqual(a.body, { data: { n: 1 } });
  assert.deepEqual(s.bankrCalls, [["bankr", "x402", "call", "https://www.blockchainiq.co/api/x402/v1/brief", "--max-payment", "0.02", "-y", "--raw"]]);
  assert.equal((await go(s)).payment.cached, true);
  assert.equal(s.bankrCalls.length, 1);
  await go(s, { fresh: true });
  assert.equal(s.bankrCalls.length, 2);
  const later = s.deps.now() + 5 * 60_000;
  s.deps.now = () => later;
  await go(s);
  assert.equal(s.bankrCalls.length, 3);
});

test("an own key signs a valid USDC authorization", async (t) => {
  const s = world(t, { n: 1 });
  s.deps.env = { AGENT_PRIVATE_KEY: generatePrivateKey() };
  const r = await go(s);
  assert.equal(r.payment.transaction, "0xabc");
  assert.equal(r.payment.usd, 0.01);
  assert.equal(s.bankrCalls.length, 0);
  assert.equal(s.settled.size, 1);
});

test("an outside signer pays and AGENT_PRIVATE_KEY is not read", async (t) => {
  const s = world(t, { n: 1 });
  s.deps.signer = privateKeyToAccount(generatePrivateKey());
  s.deps.env = { AGENT_PRIVATE_KEY: "0xnot-a-key" };
  assert.equal((await go(s)).payment.by, "browser wallet");
  assert.equal(s.settled.size, 1);
});

test("a lost reply resends the same authorization", async (t) => {
  const s = world(t, { n: 1 }, { drop: 1 });
  s.deps.env = { AGENT_PRIVATE_KEY: generatePrivateKey() };
  await go(s);
  assert.equal(s.sent.length, 2);
  assert.equal(s.sent[0], s.sent[1]);
  assert.equal(s.settled.size, 1);
});

test("two lost replies are reported as unknown", async (t) => {
  const s = world(t, {}, { drop: 2 });
  s.deps.env = { AGENT_PRIVATE_KEY: generatePrivateKey() };
  await assert.rejects(go(s), /outcome unknown/);
});

test("a malformed key is refused and never echoed", async (t) => {
  const s = world(t, {});
  s.deps.env = { AGENT_PRIVATE_KEY: "0xnot-a-key" };
  await assert.rejects(go(s), (e) => /64 hex/.test(e.message) && !e.message.includes("not-a-key"));
});

for (const [name, price, why] of [
  ["payee", { payTo: "0x000000000000000000000000000000000000dEaD" }, /unexpected payee/],
  ["price", { amount: "20001" }, /above the/],
  ["zero price", { amount: "0" }, /invalid price/],
  ["token", { asset: "0x000000000000000000000000000000000000dEaD" }, /no USDC/],
  ["network", { network: "eip155:1" }, /no USDC/],
]) {
  test(`changed ${name}: refused before either wallet is asked`, async (t) => {
    const s = world(t, {}, { price });
    await assert.rejects(go(s), why);
    s.deps.env = { AGENT_PRIVATE_KEY: generatePrivateKey() };
    await assert.rejects(go(s), why);
    assert.equal(s.bankrCalls.length + s.sent.length, 0);
  });
}

test("a failed Bankr call is an error and is not cached", async (t) => {
  const s = world(t, {}, { bankr: { success: false, error: "daily limit reached" } });
  await assert.rejects(go(s), /daily limit reached/);
  await assert.rejects(go(s), /daily limit reached/);
});
