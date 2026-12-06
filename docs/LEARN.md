# Learning this codebase (about one day)

Read in this order. Run `cd server && npm test` first, so you can change something and watch a test catch it.

| # | File | Time | Check yourself |
|---|---|---|---|
| 1 | `client/src/App.jsx`, `api.js` | 30 min | Trace one click on "Try sample data" all the way to the screen |
| 2 | `server/src/index.js` | 15 min | Why is the CSV sent as JSON text instead of a file upload? (It keeps the server to one dependency, Express.) |
| 3 | `server/src/lib/csv.js`, `columns.js` | 45 min | What happens with a header called "Buy/Sell"? |
| 4 | `server/src/lib/fills.js` | 1 hr | Parse `NIFTY02DEC2525900CE` by hand: expiry, strike, CE or PE |
| 5 | `server/src/lib/charges.js` | 45 min | Work out the charges on one round trip on paper and compare with the test (Rs 106.73) |
| 6 | `server/src/lib/trades.js` | 1.5 hr | Walk through the "flip" test: long 10, sell 15, buy 5 |
| 7 | `server/src/lib/review.js` | 2 hr | Why the 10th percentile for the loss limit? Why does `simulate` only count trades that had already closed? |
| 8 | `client/src/components/*` | 1 hr | Add a new stat card, for example average holding time |

## Questions to be ready for

- **Why percentiles?** An average loss day would trigger the limit too often. The worst-10% day is rare, so hitting it is a real warning sign.
- **What can go wrong with the replay?** It assumes a blocked trade never happened. It could have been a winner, and a real auto-exit fills at market, not exactly at the limit.
- **How would you measure this feature at Nubra?** North star: 90-day retention of active F&O traders. Counter-metric: brokerage per user. Run it as an A/B test with a two-proportion z-test.
- **Why might a broker not want this?** It reduces order volume and so brokerage. Argue lifetime value: traders who blow up their account leave.
- **Is it investment advice?** No. It describes the trader's own past trades and never says what to trade.
