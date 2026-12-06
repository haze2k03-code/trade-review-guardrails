// Estimated trading charges per fill. Rates change (STT on F&O changed on
// 1 April 2026), so they live here in one place. These are ESTIMATES for
// analysis; the broker's contract note is the source of truth.
//
// Sources (checked Dec 2026):
// - Angel One brokerage: Rs 20 per executed F&O order
//   https://angelone.in/support/charges-and-cashbacks/brokerage-charges
// - STT on F&O from 1 Apr 2026 (options sold: 0.15% of premium; futures: 0.05% sell)
//   https://support.zerodha.com/category/account-opening/resident-individual/ri-charges/articles/how-is-the-securities-transaction-tax-stt-calculated
// - NSE transaction charges, SEBI fee, stamp duty, GST: https://zerodha.com/charges
//   (exchange and statutory charges are the same whichever broker you use)

export const RATES = {
  OPT: { brokeragePerOrder: 20, sttSell: 0.0015, txn: 0.0003503, stampBuy: 0.00003 },
  FUT: { brokeragePerOrder: 20, sttSell: 0.0005, txn: 0.0000173, stampBuy: 0.00002 },
  // Equity is treated as intraday: lower of Rs 20 or 0.1% per order, min Rs 5.
  EQ:  { brokeragePerOrder: 20, brokeragePct: 0.001, brokerageMin: 5, sttSell: 0.00025, txn: 0.0000297, stampBuy: 0.00003 },
  sebiPerRupee: 10 / 1e7, // Rs 10 per crore of turnover
  gst: 0.18,              // on brokerage + exchange charges + SEBI fee
};

// Adds `charges` (in rupees) to every fill. Brokerage is per ORDER, so when one
// order fills in several pieces, only its first fill carries the Rs 20.
export function addCharges(fills, rates = RATES) {
  const seenOrders = new Set();
  for (const f of fills) {
    const r = rates[f.segment];
    const turnover = f.qty * f.price; // for options this is premium turnover
    let brokerage = 0;
    if (!seenOrders.has(f.orderId)) {
      seenOrders.add(f.orderId);
      brokerage = r.brokeragePct
        ? Math.max(r.brokerageMin, Math.min(r.brokeragePerOrder, turnover * r.brokeragePct))
        : r.brokeragePerOrder;
    }
    const stt = f.side === 'SELL' ? turnover * r.sttSell : 0;
    const txn = turnover * r.txn;
    const sebi = turnover * rates.sebiPerRupee;
    const stamp = f.side === 'BUY' ? turnover * r.stampBuy : 0;
    const gst = (brokerage + txn + sebi) * rates.gst;
    f.charges = brokerage + stt + txn + sebi + stamp + gst;
  }
  return fills;
}
