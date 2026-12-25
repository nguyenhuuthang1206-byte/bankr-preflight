// node check.mjs [--json] [--fresh]
import { buy, isMain, report, verdictOf } from "./biq.mjs";

export const RULES = { stopBeforeMin: 120, stopAfterMin: 45, askBeforeMin: 1440, askMovePct: 7, maxAgeMin: 30 };

const fmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});
const offset = (utc) => {
  const p = Object.fromEntries(fmt.formatToParts(utc).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(utc / 60_000) * 60_000;
};
/** Event times are US Eastern. NaN when there is no usable time. */
export function easternToUtc(date, time) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time ?? "")) return NaN;
  const wall = Date.parse(`${date}T${time}:00Z`);
  return wall - offset(wall - offset(wall));
}
const utc = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";

export function judge(brief, now) {
  if (!Array.isArray(brief?.events) || !Array.isArray(brief?.coins) || Number.isNaN(Date.parse(brief.asOf))) {
    throw new Error("the brief does not have the expected shape");
  }
  const f = [];
  const age = Math.round((now - Date.parse(brief.asOf)) / 60_000);
  if (age > RULES.maxAgeMin) f.push(["ask", `the brief is ${age} minutes old`]);
  for (const e of brief.events) {
    if (!(e.importance >= 3)) continue;
    const at = easternToUtc(e.date, e.time);
    const min = (at - now) / 60_000;
    if (Number.isNaN(at)) {
      if (e.date === new Date(now + offset(now)).toISOString().slice(0, 10)) f.push(["ask", `${e.title} is due today with no set time`]);
    } else if (min <= RULES.stopBeforeMin && min > -RULES.stopAfterMin) {
      f.push(["stop", `${e.title} at ${utc(at)}. Try again after ${utc(at + RULES.stopAfterMin * 60_000)}`]);
    } else if (min > 0 && min <= RULES.askBeforeMin) f.push(["ask", `${e.title} is due at ${utc(at)}`]);
  }
  for (const c of brief.coins) {
    if (/^(btc|eth)$/i.test(c.symbol) && Math.abs(c.change24h ?? 0) >= RULES.askMovePct) {
      f.push(["ask", `${c.symbol.toUpperCase()} moved ${c.change24h}% in 24 hours`]);
    }
  }
  return verdictOf(f, "no high-importance event within 24 hours, BTC and ETH are calm");
}

export async function check({ fresh } = {}, deps = {}) {
  const { body, payment } = await buy("/api/x402/v1/brief", { maxUsd: 0.02, cacheMin: 5, fresh }, deps);
  return { ...judge(body.data, (deps.now ?? Date.now)()), payment };
}

if (isMain(import.meta)) {
  const a = process.argv.slice(2);
  await report(() => check({ fresh: a.includes("--fresh") }), a.includes("--json"));
}
