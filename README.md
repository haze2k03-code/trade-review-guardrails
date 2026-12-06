# Trade Review & Smart Guardrails

**Upload your broker tradebook. See how you actually lose money, and get loss limits set from your own trading history.**

A working prototype for the product idea in my case study, [*Trade Review & Smart Guardrails: Product Case Study for Nubra*](https://claude.ai/artifact/BvFfZT8r7JGAmrDswx8Dne). Built with React and Node.js/Express.

![Trade Review screenshot](docs/screenshot.png)

## Why

SEBI's FY26 study found that **87.7% of individual F&O traders lost money**, and most traders who quit had losses in their final quarter. Platforms already offer kill switches and loss limits, but the trader has to guess the numbers. This prototype sets them from the trader's own data.

## What it does

1. **Trade Review**: net P&L after (estimated) charges, charges as a share of gross profits, win rate, average win vs average loss, P&L by entry hour and by day, and expiry-day vs other-day results.
2. **Pattern flags, with rupee impact**:
   - Trades opened within 10 minutes of a losing trade ("revenge trades")
   - Over-trading days, meaning 1.5x your usual number of orders
   - Trades taken after 3+ losses in a row
3. **Suggested guardrails, from your own numbers**:
   - **Daily loss limit**: the loss on your worst 10% of days, rounded up to Rs 500
   - **Max orders per day**: your 75th-percentile day, so 3 in 4 normal days aren't affected
   - **Cool-off**: a pause after the losing streak (2, 3 or 4 losses) that hurts your next trades most
4. **Replay**: re-runs your history with each guardrail switched on and shows how your net P&L would have changed.

Works with **Angel One** trade history exports (Account → Trades and charges → Download trade history, saved as CSV). Common column names from other brokers are detected automatically. If a column isn't recognised, the app asks you to match it by hand.

## Run it

Needs Node.js 18+.

```bash
# 1. API (port 5000)
cd server
npm install
npm run dev

# 2. Front end (port 5173), in a second terminal
cd client
npm install
npm run dev
```

Open http://localhost:5173 and click **Try sample data**, or upload your own CSV.

To run it as one app, build the front end with `cd client && npm run build`, then run `cd server && npm start`. Open http://localhost:5000.

Tests: `cd server && npm test` (10 tests, using Node's built-in test runner).

The sample file (`server/data/sample_angel_tradebook.csv`) is **synthetic**. It's made by `npm run sample` and models a trader who revenge-trades after losses.

## How it works

```
CSV text ──► csv.js ──► columns.js ──► fills.js ──► charges.js ──► trades.js ──► review.js ──► JSON ──► React
            parse      find columns    clean rows    add costs     pair buys     metrics,
                                       (dates, side,  per fill     & sells into  patterns,
                                       expiry)                     trades        guardrails, replay
```

| File | What to learn from it |
|---|---|
| `server/src/lib/fills.js` | Parsing messy broker data: date formats, buy/sell words, reading the expiry date from `NIFTY02DEC2525900CE` |
| `server/src/lib/charges.js` | How Indian F&O charges work: Rs 20/order brokerage, STT on sell side, exchange fee, SEBI fee, stamp duty, GST |
| `server/src/lib/trades.js` | Turning fills into trades: a trade runs from flat back to flat, including scaling in and out, and a single fill that flips long to short |
| `server/src/lib/review.js` | Percentiles for the limits, pattern detection, and the replay (`simulate`) |
| `client/src/App.jsx` | One state machine: upload → (match columns) → review |

**Key decisions**

- **Percentiles, not averages.** A loss limit set at an average day would trigger all the time. Your worst-10% day is a level you rarely reach, so hitting it means something went wrong.
- **The replay only uses what a live platform would know.** When a trade opens, only trades that had already closed count towards the day's P&L.
- **Honest limits.** The replay blocks new trades but doesn't model the auto-exit price of open trades. A blocked trade could also have been a winner. Charges are estimates; the contract note is exact.
- **Privacy.** The file is processed in memory and never stored.

## Next steps

- Read XLSX directly (Angel One can export XLSX)
- Save reviews in MongoDB to show whether guardrails changed behaviour week by week
- Model the exit price when a loss limit is hit mid-trade
