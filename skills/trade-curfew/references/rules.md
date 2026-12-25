# Rules

The strictest match decides.

| Verdict | When |
| --- | --- |
| STOP | A high-importance event is within 2 hours, or was less than 45 minutes ago |
| ASK | A high-importance event is within 24 hours, or is due today with no set time |
| ASK | BTC or ETH moved 7% or more in 24 hours |
| ASK | The brief is over 30 minutes old, or could not be bought |
| GO | None of the above |

Event times in the brief are US Eastern. The script converts them to UTC and handles daylight saving. The brief lists upcoming events, so shortly after a release the 45-minute wait depends on the event still being listed. A brief is reused for 5 minutes.
