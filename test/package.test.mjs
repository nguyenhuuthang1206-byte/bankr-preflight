import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { toFunctionSelector } from "viem";

const root = fileURLToPath(new URL("..", import.meta.url));
const skills = readdirSync(root + "skills");

test("three skills, each complete, with the shared file in sync", () => {
  assert.equal(skills.length, 3);
  for (const s of skills) {
    const dir = `${root}skills/${s}/`;
    const md = readFileSync(dir + "SKILL.md", "utf8");
    assert.equal(md.match(/^---\r?\nname: (.+?)\r?\n/)[1], s);
    assert.ok(md.match(/^description: (.+)$/m)[1].length < 1024);
    assert.equal(JSON.parse(readFileSync(dir + "catalog.json", "utf8")).slug, s);
    assert.ok(existsSync(dir + "logo.svg") && existsSync(dir + "references/rules.md"));
    assert.equal(readFileSync(dir + "scripts/biq.mjs", "utf8"), readFileSync(root + "lib/biq.mjs", "utf8"), "run npm run sync");
  }
});

test("the blacklist selector matches the function name", () => {
  assert.equal(toFunctionSelector("isBlacklisted(address)"), "0xfe575a87");
});

test("bad command-line input gives ASK and exit code 10, without a purchase", () => {
  for (const [s, args] of [["x402-seller-check", []], ["x402-seller-check", ["https://a.example", "--spend", "lots"]], ["stablecoin-exit-check", ["--to", "bob"]], ["stablecoin-exit-check", ["--chain", "solana"]]]) {
    const r = spawnSync(process.execPath, [`${root}skills/${s}/scripts/check.mjs`, "--json", ...args], { encoding: "utf8" });
    assert.equal(r.status, 10, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.verdict, "ask");
    assert.equal(out.payment, null);
  }
});

test("no private key is committed", () => {
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: root, encoding: "utf8" }).trim().split("\n");
  for (const f of files.filter((f) => !f.includes("package-lock"))) {
    assert.doesNotMatch(readFileSync(root + f, "utf8"), /(KEY|key)\s*[=:]\s*["']?0x[0-9a-fA-F]{64}/, f);
  }
});
