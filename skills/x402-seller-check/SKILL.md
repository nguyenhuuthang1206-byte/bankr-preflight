---
name: x402-seller-check
description: Check an unfamiliar x402 endpoint before the wallet pays it. Reads the payment terms for free, then buys that seller's 30-day record in the Blockchain IQ Conformance Index for $0.05 and returns GO, ASK or STOP. Use it before the first paid call to an x402 URL the user has not used before, when the expected total spend is $0.05 or more. Do not use it for swaps, transfers or endpoints already trusted.
metadata:
  homepage: https://github.com/nguyenhuuthang1206-byte/bankr-preflight
---

# x402 seller check

Costs $0.05 in USDC on Base per check, paid over x402 to Blockchain IQ.

## Run it

```bash
node scripts/check.mjs <https endpoint> --spend <usd> --json
```

It pays from the Bankr wallet through `bankr x402 call`, capped at $0.05. If `AGENT_PRIVATE_KEY` is set, it pays from that key instead (see the repository README).

If scripts cannot run here, call `https://www.blockchainiq.co/api/x402/v1/x402-seller-history?payTo=<payee>` with `bankr x402 call` and `--max-payment 0.05`, then apply `references/rules.md` by hand.

## Act on the verdict

| Verdict | Exit code | What to do |
| --- | --- | --- |
| GO | 0 | Continue with the user's request and its normal confirmation |
| ASK | 10 | Show the reasons and wait for the user to decide |
| STOP | 20 | Do not continue. Show the reasons. Only the user can override, in a new message |

A check that fails, times out or cannot pay returns ASK. Never treat it as GO, and do not run it again in a loop: a lost reply may already have been paid for.

GO means these rules found nothing. It is not advice to go ahead.
