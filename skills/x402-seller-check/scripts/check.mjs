// node check.mjs <https x402 endpoint> [--spend <usd>] [--json] [--fresh]
import { BASE, USDC_BASE, buy, isMain, quote, report, verdictOf } from "./biq.mjs";

const COST = 0.05;
const DAY = 86_400_000;

/** Free checks on what the endpoint asks for. */
export function readOffer(target, { status, terms }) {
  if (!terms) return { finding: ["stop", `the endpoint answered ${status} without valid x402 terms`] };
  const named = terms.resource?.url;
  if (named) {
    let host;
    try { host = new URL(named).host; } catch { host = null; }
    if (host !== new URL(target).host) return { finding: ["stop", `the payment terms name another site: ${named}`] };
  }
  const offer = terms.accepts.find((a) => a.network === BASE && String(a.asset).toLowerCase() === USDC_BASE.toLowerCase());
  if (!offer) return { finding: ["ask", "no USDC on Base offer, so this seller cannot be looked up"] };
  const raw = offer.amount ?? offer.maxAmountRequired;
  if (!/^0x[0-9a-fA-F]{40}$/.test(offer.payTo) || !/^\d+$/.test(raw ?? "")) return { finding: ["stop", "the payee or the price is malformed"] };
  return { payTo: offer.payTo, price: Number(raw) / 1e6 };
}

export function judge(history, payTo, now) {
  if (!history || !Array.isArray(history.days)) throw new Error("the seller history does not have the expected shape");
  const days = [...history.days].sort((a, b) => a.day.localeCompare(b.day));
  const last = days.at(-1);
  if (!last) return verdictOf([["ask", `${payTo} is not in the index: no track record`]]);
  if (history.payTo && history.payTo.toLowerCase() !== payTo.toLowerCase()) throw new Error("the history is for another wallet");
  const f = [];
  if (now - Date.parse(last.day) > 3 * DAY) f.push(["ask", `last seen in the index on ${last.day}`]);
  if (["D", "F"].includes(last.grade)) f.push(["stop", `grade ${last.grade} (${last.score}/100) on ${last.day}: its endpoints mostly fail the x402 handshake`]);
  else if (last.grade === "C") f.push(["ask", `grade C (${last.score}/100) on ${last.day}`]);
  if (last.uptime7d != null && last.uptime7d < 0.8) f.push(["ask", `answered correctly ${Math.round(last.uptime7d * 100)}% of the last 7 days`]);
  const best = Math.max(...days.map((d) => d.score));
  if (best - last.score >= 20) f.push(["ask", `score fell from ${best} to ${last.score} within ${days.length} days`]);
  const first = Date.parse(history.firstSeenDay ?? days[0].day);
  if (now - first < 7 * DAY) f.push(["ask", `first seen only ${Math.max(0, Math.floor((now - first) / DAY))} days ago`]);
  return verdictOf(f, `grade ${last.grade} (${last.score}/100), listed since ${history.firstSeenDay ?? days[0].day}`);
}

export async function check({ target, spend, fresh }, deps = {}) {
  let url;
  try { url = new URL(target); } catch { throw new Error("give the full https address of the x402 endpoint"); }
  if (url.protocol !== "https:") throw new Error("only https endpoints are checked");
  const offer = readOffer(target, await quote(target, deps.fetch));
  if (offer.finding) return { ...verdictOf([offer.finding]), payment: null };
  const planned = spend ?? offer.price;
  const seller = { payTo: offer.payTo, priceUsd: offer.price };
  if (planned < COST) {
    return { verdict: "ask", reasons: [`you would spend $${planned}, less than this $${COST.toFixed(2)} check. Pass --spend with the total you expect to pay this seller`], seller, payment: null };
  }
  const { body, payment } = await buy(`/api/x402/v1/x402-seller-history?payTo=${offer.payTo}`, { maxUsd: COST, cacheMin: 720, fresh }, deps);
  return { ...judge(body.data, offer.payTo, (deps.now ?? Date.now)()), seller, payment };
}

if (isMain(import.meta)) {
  const a = process.argv.slice(2);
  const i = a.indexOf("--spend");
  const spend = i < 0 ? undefined : Number(a[i + 1]);
  const target = a.find((x, n) => !x.startsWith("--") && (i < 0 || n !== i + 1));
  await report(async () => {
    if (!target) throw new Error("usage: node check.mjs <https endpoint> [--spend <usd>]");
    if (spend !== undefined && !(spend > 0)) throw new Error("--spend needs a dollar amount");
    return check({ target, spend, fresh: a.includes("--fresh") });
  }, a.includes("--json"));
}
