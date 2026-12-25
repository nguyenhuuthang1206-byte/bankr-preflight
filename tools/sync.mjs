import { copyFileSync, readdirSync } from "node:fs";
const root = new URL("../", import.meta.url);
for (const s of readdirSync(new URL("skills/", root))) copyFileSync(new URL("lib/biq.mjs", root), new URL(`skills/${s}/scripts/biq.mjs`, root));
