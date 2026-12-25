# bankr-preflight

Three [Bankr](https://bankr.bot) skills that check something before the wallet acts. Each one buys a single [Blockchain IQ](https://www.blockchainiq.co) resource over x402 and answers GO, ASK or STOP.

| Before the wallet | Skill | Question | Cost |
| --- | --- | --- | --- |
| trades | `trade-curfew` | Is CPI, FOMC or another big release about to hit? | $0.01 |
| pays a stranger | `x402-seller-check` | Does this x402 seller have a record, and is it any good? | $0.05 |
| moves USDC or EURC | `stablecoin-exit-check` | Is the recipient frozen, the token paused, or supply draining from this chain? | $0.02 |

The verdict comes from fixed rules in code, so the same data always gives the same answer. The agent gets an exit code (0, 10 or 20) and the reasons. If a check fails for any reason, the answer is ASK.

## Install in Bankr

```
install the trade-curfew skill from https://github.com/nguyenhuuthang1206-byte/bankr-preflight/tree/main/skills/trade-curfew
install the x402-seller-check skill from https://github.com/nguyenhuuthang1206-byte/bankr-preflight/tree/main/skills/x402-seller-check
install the stablecoin-exit-check skill from https://github.com/nguyenhuuthang1206-byte/bankr-preflight/tree/main/skills/stablecoin-exit-check
```

Each folder works alone. With the Bankr CLI logged in, the scripts pay from the Bankr wallet and need no packages and no private key.

## Run it from a clone

Node 22 or later.

```bash
git clone https://github.com/nguyenhuuthang1206-byte/bankr-preflight
cd bankr-preflight
npm install
npm run demo          # free: sample data
```

To make a real paid call, use either wallet:

```bash
bankr login           # option 1: your Bankr wallet

cp .env.example .env  # option 2: a dedicated wallet's key in AGENT_PRIVATE_KEY
```

```bash
npm run demo:paid     # trade-curfew, $0.01
node skills/x402-seller-check/scripts/check.mjs https://www.blockchainiq.co/api/x402/v1/brief --spend 1
node skills/stablecoin-exit-check/scripts/check.mjs --token USDC --chain base --to 0xYourRecipient
```

No key at hand? `npm run demo:wallet` opens a local page where a browser wallet signs one $0.02 payment.

The scripts print the verdict, the reasons, what was paid and, when the wallet reports it, the transaction hash. Add `--json` for machine output.

## Spending less

Free checks run first. If an x402 endpoint returns broken terms, or the recipient is already blacklisted on chain, the answer comes back without buying anything. `x402-seller-check` also declines to spend $0.05 on vetting a $0.01 purchase, unless you say you plan to spend more there.

Purchases are reused: 5 minutes for the market brief, 1 hour for the stablecoin snapshot, 12 hours for a seller's record. `--fresh` buys again.

## Payment safety

Before either wallet is asked to pay, the script reads the 402 terms and refuses anything that is not USDC on Base, to Blockchain IQ's published address, at or under the skill's cap.

With your own key, a lost reply is retried with the same signed authorization, whose nonce can settle once at most. With the Bankr wallet, the cap is passed as `--max-payment` and Bankr handles settlement.

## Tests

```bash
npm test
```

They verify real EIP-712 signatures against an in-memory seller, altered payment terms, lost replies, rule edges to the minute, daylight-saving changes and the command line. The Bankr path is tested against a stand-in for the `bankr` command that returns the CLI's `--raw` format.

## Limits

- A seller's grade says how its endpoints answer the x402 handshake. It does not say whether its data is good.
- The stablecoin snapshot is dated by day. The recipient's blacklist status is read live.
- These are safety checks. GO is not trading or investment advice.

MIT licence. Built for the Blockchain IQ Happy Holidays Build Contest, Bankr skills package slot.
