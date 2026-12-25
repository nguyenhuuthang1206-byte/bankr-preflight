---
name: stablecoin-exit-check
description: Check USDC or EURC before a large transfer, bridge or payout on Base, Ethereum or Arbitrum. Reads for free whether the recipient is blacklisted, then buys Blockchain IQ's Circle snapshot for $0.02 to see if the token is paused, was just upgraded, or is draining from that chain. Returns GO, ASK or STOP. Use it before sending or bridging USDC or EURC when the amount matters to the user. It does not cover USDT or other stablecoins.
metadata:
  homepage: https://github.com/nguyenhuuthang1206-byte/bankr-preflight
---

# Stablecoin exit check

Costs $0.02 in USDC on Base per check, paid over x402 to Blockchain IQ.

## Run it

```bash
node scripts/check.mjs --token USDC --chain base --to <recipient> --json
```

It pays from the Bankr wallet through `bankr x402 call`, capped at $0.02. If `AGENT_PRIVATE_KEY` is set, it pays from that key instead (see the repository README).

If scripts cannot run here, call `https://www.blockchainiq.co/api/x402/v1/stablecoins` with `bankr x402 call` and `--max-payment 0.02`, then apply `references/rules.md` by hand.

## Act on the verdict

| Verdict | Exit code | What to do |
| --- | --- | --- |
| GO | 0 | Continue with the user's request and its normal confirmation |
| ASK | 10 | Show the reasons and wait for the user to decide |
| STOP | 20 | Do not continue. Show the reasons. Only the user can override, in a new message |

A check that fails, times out or cannot pay returns ASK. Never treat it as GO, and do not run it again in a loop: a lost reply may already have been paid for.

GO means these rules found nothing. It is not advice to go ahead.
