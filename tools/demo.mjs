// Free tour: sample data, no wallet, no network.
import { judge as trade } from "../skills/trade-curfew/scripts/check.mjs";
import { judge as seller } from "../skills/x402-seller-check/scripts/check.mjs";
import { CONTRACT, judge as stable } from "../skills/stablecoin-exit-check/scripts/check.mjs";

const now = Date.parse("2026-10-14T12:00:00Z");
const show = (title, r) => console.log(`${title}\n  ${r.verdict.toUpperCase().padEnd(5)}${r.reasons.join("\n       ")}\n`);
const payTo = "0x00000000000000000000000000000000000a11ce";
console.log("Sample data, clock set to 2026-10-14 12:00 UTC. Nothing is paid.\n");
show("trade-curfew: swap 200 USDC to ETH", trade({ asOf: new Date(now).toISOString(), coins: [], events: [{ date: "2026-10-14", time: "08:30", title: "US CPI", importance: 3 }] }, now));
show("x402-seller-check: a seller listed three days ago", seller({ payTo, firstSeenDay: "2026-10-11", days: [{ day: "2026-10-14", grade: "A", score: 96, uptime7d: 1 }] }, payTo, now));
show("stablecoin-exit-check: send USDC on Base", stable([{
  chain: "base", token: "USDC", contract: CONTRACT["base:USDC"], asOfDay: "2026-10-13", asOfTime: "2026-10-13T23:59:59Z", totalSupply: 4.4e9,
  supplyChange: { d7: -1.6e6 }, paused: false, lastUpgradeAt: "2023-12-14T18:34:07Z", openGaps: 0, lastControlEvent: null,
}], { chain: "base", token: "USDC", now }));
