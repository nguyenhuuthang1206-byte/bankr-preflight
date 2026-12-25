import assert from "node:assert/strict";
import { test } from "node:test";
import { check as trade, easternToUtc, judge as judgeTrade } from "../skills/trade-curfew/scripts/check.mjs";
import { check as seller, judge as judgeSeller } from "../skills/x402-seller-check/scripts/check.mjs";
import { check as stable, CONTRACT, judge as judgeStable } from "../skills/stablecoin-exit-check/scripts/check.mjs";
import { NOW, PAYEE, terms402, world } from "./helpers.mjs";

const at = Date.parse;
const CPI = { date: "2026-10-14", time: "08:30", title: "US CPI", importance: 3 }; // 12:30 UTC

test("trade: windows, moves, minor and untimed events, stale data", () => {
  const v = (t, o = {}) => judgeTrade({ asOf: new Date(at(t)).toISOString(), events: [CPI], coins: [], ...o }, at(t)).verdict;
  assert.equal(v("2026-10-13T12:29:00Z"), "go");
  assert.equal(v("2026-10-13T12:30:00Z"), "ask");
  assert.equal(v("2026-10-14T10:29:00Z"), "ask");
  assert.equal(v("2026-10-14T10:30:00Z"), "stop");
  assert.equal(v("2026-10-14T13:14:00Z"), "stop");
  assert.equal(v("2026-10-14T13:15:00Z"), "go");
  assert.equal(v("2026-10-14T12:00:00Z", { events: [{ ...CPI, importance: 2 }] }), "go");
  assert.equal(v("2026-10-14T12:00:00Z", { events: [{ ...CPI, time: null }] }), "ask");
  assert.equal(v("2026-10-15T12:00:00Z", { events: [{ ...CPI, time: null }] }), "go");
  assert.equal(v("2026-10-20T12:00:00Z", { coins: [{ symbol: "btc", change24h: -7 }] }), "ask");
  assert.equal(v("2026-10-20T12:00:00Z", { coins: [{ symbol: "sol", change24h: -30 }, { symbol: "eth", change24h: null }] }), "go");
  assert.equal(v("2026-10-20T12:00:00Z", { asOf: "2026-10-20T11:00:00Z" }), "ask");
  assert.throws(() => judgeTrade({}, NOW));
});

test("trade: Eastern time across both clock changes", () => {
  const iso = (d, t) => new Date(easternToUtc(d, t)).toISOString().slice(0, 16);
  assert.equal(iso("2026-12-15", "08:30"), "2026-12-15T13:30");
  assert.equal(iso("2026-03-08", "01:30"), "2026-03-08T06:30");
  assert.equal(iso("2026-03-08", "03:30"), "2026-03-08T07:30");
  assert.equal(iso("2026-11-01", "08:30"), "2026-11-01T13:30");
});

test("trade: end to end through the Bankr wallet", async (t) => {
  const s = world(t, { asOf: new Date(NOW).toISOString(), events: [CPI], coins: [] });
  const r = await trade({}, s.deps);
  assert.equal(r.verdict, "stop");
  assert.match(r.reasons[0], /US CPI at 2026-10-14 12:30 UTC. Try again after 2026-10-14 13:15 UTC/);
});

const day = (d, o = {}) => ({ day: d, grade: "A", score: 95, uptime7d: 1, ...o });
const hist = (days, firstSeenDay = "2026-08-01") => ({ payTo: PAYEE, firstSeenDay, days });

test("seller: grades, uptime, score drop, age, gaps", () => {
  const v = (h) => judgeSeller(h, PAYEE, NOW).verdict;
  assert.equal(v(hist([day("2026-10-13")])), "go");
  assert.equal(v(hist([day("2026-10-13", { grade: "C", score: 65 })])), "ask");
  assert.equal(v(hist([day("2026-10-13", { grade: "F", score: 10 })])), "stop");
  assert.equal(v(hist([day("2026-10-13", { uptime7d: 0.7 })])), "ask");
  assert.equal(v(hist([day("2026-10-13", { grade: "B", score: 76 }), day("2026-10-01", { score: 97 })])), "ask"); // unsorted input
  assert.equal(v(hist([day("2026-10-13")], "2026-10-10")), "ask");
  assert.equal(v(hist([day("2026-10-01")])), "ask");
  assert.equal(v(hist([])), "ask");
  assert.throws(() => judgeSeller({ ...hist([day("2026-10-13")]), payTo: "0x1" }, PAYEE, NOW));
});

test("seller: free refusals cost nothing", async (t) => {
  const url = "https://api.example.com/x";
  for (const [other, spend, verdict] of [
    [() => new Response("ok"), 1, "stop"],
    [() => terms402(url, {}, "https://evil.example/x"), 1, "stop"],
    [() => terms402(url, { payTo: "bad" }), 1, "stop"],
    [() => terms402(url, { network: "eip155:1" }), 1, "ask"],
    [() => terms402(url), undefined, "ask"], // a $0.01 call is not worth a $0.05 check
  ]) {
    const s = world(t, hist([day("2026-10-13")]), { price: { amount: "50000" }, other });
    assert.equal((await seller({ target: url, spend }, s.deps)).verdict, verdict);
    assert.equal(s.bankrCalls.length, 0);
  }
  const s = world(t, hist([day("2026-10-13")]), { price: { amount: "50000" }, other: () => terms402(url) });
  const r = await seller({ target: url, spend: 2 }, s.deps);
  assert.equal(r.verdict, "go");
  assert.match(s.bankrCalls[0][3], new RegExp(`payTo=${PAYEE}$`));
  await assert.rejects(seller({ target: "http://127.0.0.1/x", spend: 2 }, s.deps), /only https/);
});

const row = (o = {}) => ({
  chain: "base", token: "USDC", contract: CONTRACT["base:USDC"], asOfDay: "2026-10-13", asOfTime: "2026-10-13T23:59:59.000Z",
  totalSupply: 4.4e9, supplyChange: { d7: -1e6 }, paused: false, lastUpgradeAt: "2023-12-14T18:34:07.000Z", openGaps: 0,
  lastControlEvent: { type: "MinterConfigured", time: "2026-10-13T22:00:00.000Z" }, ...o,
});

test("stablecoin: pause, upgrade, role change, drain, stale, wrong contract", () => {
  const v = (o) => judgeStable([row(o)], { chain: "base", token: "USDC", now: NOW }).verdict;
  assert.equal(v(), "go");
  assert.equal(v({ paused: true }), "stop");
  assert.equal(v({ paused: null }), "ask");
  assert.equal(v({ lastUpgradeAt: "2026-10-10T00:00:00Z" }), "ask");
  assert.equal(v({ lastControlEvent: { type: "PauserChanged", time: "2026-10-13T00:00:00Z" } }), "ask");
  assert.equal(v({ totalSupply: 850, supplyChange: { d7: -150 } }), "ask");
  assert.equal(v({ totalSupply: 860, supplyChange: { d7: -140 } }), "go");
  assert.equal(v({ asOfTime: "2026-10-11T23:59:59Z" }), "ask");
  assert.equal(v({ openGaps: 1 }), "ask");
  assert.equal(judgeStable([], { chain: "base", token: "USDC", now: NOW }).verdict, "ask");
  assert.throws(() => v({ contract: "0x1" }), /another contract/);
});

test("stablecoin: a frozen recipient stops the transfer before anything is bought", async (t) => {
  const s = world(t, [row()]);
  const rpc = (bit) => async () => new Response(JSON.stringify({ result: "0x" + String(bit).padStart(64, "0") }));
  const to = "0x" + "ab".repeat(20);
  const frozen = await stable({ to }, { ...s.deps, rpcFetch: rpc(1) });
  assert.equal(frozen.verdict, "stop");
  assert.equal(s.quotes, 0);
  assert.equal((await stable({ to }, { ...s.deps, rpcFetch: rpc(0) })).verdict, "go");
  await assert.rejects(stable({ to }, { ...s.deps, rpcFetch: async () => { throw new Error("down"); } }), /could not read/);
  await assert.rejects(stable({ to: "0x12" }, s.deps), /0x address/);
  await assert.rejects(stable({ token: "USDT" }, s.deps), /choose one/);
});
