# Rules

The strictest match decides.

| Verdict | When |
| --- | --- |
| STOP | The endpoint does not return valid x402 terms, or its terms name another site |
| STOP | Latest grade is D or F |
| ASK | The payee is not in the index, or was first seen under 7 days ago |
| ASK | Latest grade is C, 7-day uptime is under 80%, or the score fell 20 points or more |
| ASK | The planned spend is less than the check costs |
| GO | None of the above |

`--spend` is the total the user expects to pay this seller, not the price of one call. Without it the script uses the price of one call. The grade measures how the seller's endpoints answer the x402 handshake. It does not measure whether the data is good or the seller is honest, so say that when you report GO. A record is reused for 12 hours. Index data: x402-list.com (CC BY 4.0), Coinbase x402 discovery and Blockchain IQ's own probe.
