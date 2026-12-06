// Broker exports name their columns differently ("Trade Type", "Buy/Sell",
// "Transaction Type"...). We normalise header names and look for known aliases.
// If a required column can't be found, the API asks the user to map it by hand.

const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

const ALIASES = {
  date: ['tradedate', 'date', 'orderdate', 'transactiondate', 'tradeday'],
  time: ['tradetime', 'time', 'ordertime', 'executiontime', 'orderexecutiontime',
         'exchangetime', 'exchtime', 'tradeexecutiontime'],
  datetime: ['tradedatetime', 'datetime', 'executiontimestamp', 'timestamp', 'orderexecutiontime'],
  symbol: ['symbol', 'tradingsymbol', 'scrip', 'scripname', 'instrument', 'contract',
           'securityname', 'symbolname', 'contractdescription', 'stock', 'instrumentname'],
  side: ['tradetype', 'buysell', 'side', 'transactiontype', 'action', 'bs', 'buyorsell', 'type'],
  qty: ['quantity', 'qty', 'tradeqty', 'tradedqty', 'filledqty', 'tradequantity', 'tradedquantity'],
  price: ['price', 'tradeprice', 'rate', 'tradedprice', 'avgprice', 'averageprice', 'marketrate'],
  orderId: ['orderid', 'orderno', 'ordernumber', 'exchangeorderid', 'exchorderno', 'orderref'],
  tradeId: ['tradeid', 'tradeno', 'tradenumber', 'exchangetradeid'],
  // Some brokers use separate buy/sell columns instead of one side column.
  buyQty: ['buyqty', 'buyquantity'],
  sellQty: ['sellqty', 'sellquantity'],
  buyPrice: ['buyrate', 'buyprice', 'buyavg', 'buyavgprice'],
  sellPrice: ['sellrate', 'sellprice', 'sellavg', 'sellavgprice'],
};

export function detectColumns(headers) {
  const byNorm = new Map(headers.map(h => [norm(h), h]));
  const pick = key => {
    for (const a of ALIASES[key]) if (byNorm.has(a)) return byNorm.get(a);
    return null;
  };
  const m = {};
  for (const key of Object.keys(ALIASES)) m[key] = pick(key);
  // A "time" column that is the same as the datetime column should not be used twice.
  if (m.time && m.time === m.datetime && !m.date) m.time = null;
  return m;
}

// Which required fields are still missing after detection (or a manual mapping)?
export function missingColumns(m) {
  const missing = [];
  if (!m.symbol) missing.push('symbol');
  const hasSide = m.side || (m.buyQty && m.sellQty);
  if (!hasSide) missing.push('side');
  if (!m.qty && !(m.buyQty && m.sellQty)) missing.push('qty');
  if (!m.price && !(m.buyPrice && m.sellPrice)) missing.push('price');
  if (!m.date && !m.datetime) missing.push('date');
  return missing;
}
