// One live stablecoin-exit-check ($0.02 USDC on Base), signed in your browser wallet. No key needed.
import { report } from "../lib/biq.mjs";
import { check } from "../skills/stablecoin-exit-check/scripts/check.mjs";
import { walletSigner } from "./wallet-signer.mjs";

const signer = await walletSigner();
await report(() => check({ token: "USDC", chain: "base", to: signer.address, fresh: true }, { signer }), process.argv.includes("--json"));
signer.close();
