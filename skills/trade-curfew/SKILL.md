---
name: trade-curfew
description: Check whether now is a bad moment to trade, before any swap, limit order, leverage or token buy. Buys the Blockchain IQ market brief for $0.01 and returns GO, ASK or STOP based on CPI, FOMC and other high-importance releases and on how far BTC and ETH have moved. Use it right before a trade, or when the user asks if it is safe to trade now. It does not pick trades or give a price view.
metadata:
  homepage: https://github.com/nguyenhuuthang1206-byte/bankr-preflight
---

# Trade curfew

Costs $0.01 in USDC on Base per check, paid over x402 to Blockchain IQ.

## Run it

```bash
node scripts/check.mjs --json
```

It pays from the Bankr wallet through `bankr x402 call`, capped at $0.02. If `AGENT_PRIVATE_KEY` is set, it pays from that key instead (see the repository README).

If scripts cannot run here, call `https://www.blockchainiq.co/api/x402/v1/brief` with `bankr x402 call` and `--max-payment 0.02`, then apply `references/rules.md` by hand.

## Act on the verdict

| Verdict | Exit code | What to do |
| --- | --- | --- |
| GO | 0 | Continue with the user's request and its normal confirmation |
| ASK | 10 | Show the reasons and wait for the user to decide |
| STOP | 20 | Do not continue. Show the reasons. Only the user can override, in a new message |

A check that fails, times out or cannot pay returns ASK. Never treat it as GO, and do not run it again in a loop: a lost reply may already have been paid for.

GO means these rules found nothing. It is not advice to go ahead.
