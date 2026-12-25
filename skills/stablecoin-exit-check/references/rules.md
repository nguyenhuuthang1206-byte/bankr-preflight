# Rules

The strictest match decides.

| Verdict | When |
| --- | --- |
| STOP | The recipient is on the token's blacklist on that chain |
| STOP | Transfers are paused |
| ASK | The contract was upgraded in the last 7 days, or an owner, pauser or other role changed in the last 3 |
| ASK | Supply on that chain fell 15% or more in 7 days |
| ASK | The data is over 2 days old, has gaps, or could not be bought |
| GO | None of the above |

Supported pairs: USDC on Base, Ethereum and Arbitrum; EURC on Base and Ethereum. The blacklist is read live from the token contract. The paid snapshot is dated by day, so a pause from the last few hours may not show in it. For a bridge, run it once for the source chain and once for the destination: the second run reuses the first purchase. A snapshot is reused for 1 hour.
