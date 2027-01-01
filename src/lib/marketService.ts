import type { MarketPoint, MarketQuote } from '../types';

const MC_MAP = {
  NIFTY: { code: 'in;NSX', name: 'NIFTY 50', exchange: 'NSE' as const },
  SENSEX: { code: 'in;SEN', name: 'SENSEX', exchange: 'BSE' as const },
};

function parseQuotePayload(sym: 'NIFTY' | 'SENSEX', raw: unknown): MarketQuote | null {
  try {
    const d = (raw as { data?: Record<string, string | number> })?.data;
    if (!d) return null;
    const price = Number(String(d.pricecurrent ?? d.lastPrice ?? '').replace(/,/g, ''));
    if (!Number.isFinite(price) || price <= 0) return null;
    const change = Number(String(d.pricechange ?? d.change ?? 0).replace(/,/g, '')) || 0;
    const changePct = Number(String(d.pricepercentchange ?? d.percentChange ?? 0).replace(/,/g, '')) || 0;
    const prevClose = Number(String(d.priceprevclose ?? 0).replace(/,/g, '')) || undefined;
    const high = Number(String(d.HIGH ?? 0).replace(/,/g, '')) || undefined;
    const low = Number(String(d.LOW ?? 0).replace(/,/g, '')) || undefined;
    return {
      sym,
      name: MC_MAP[sym].name,
      exchange: MC_MAP[sym].exchange,
      price,
      change,
      changePct,
      prevClose,
      high,
      low,
      updatedAt: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      }),
      source: 'live',
    };
  } catch {
    return null;
  }
}

export async function fetchIndianMarketSnapshot(
  sym: 'NIFTY' | 'SENSEX',
  range: '1D' | '1W' | '1M' | '1Y',
): Promise<{
  quotes: Partial<Record<'NIFTY' | 'SENSEX', MarketQuote>>;
  series: MarketPoint[];
  error?: string;
}> {
  const to = Math.floor(Date.now() / 1000);
  const rangeMap: Record<'1D' | '1W' | '1M' | '1Y', [string, number, number]> = {
    '1D': ['5', 4 * 86400, 90],
    '1W': ['30', 10 * 86400, 100],
    '1M': ['60', 36 * 86400, 150],
    '1Y': ['1D', 375 * 86400, 260],
  };
  const [res, span, cb] = rangeMap[range];
  const cfg = MC_MAP[sym];

  try {
    const [qNRes, qSRes, chRes] = await Promise.all([
      fetch(`https://priceapi.moneycontrol.com/pricefeed/notapplicable/inidicesindia/${encodeURIComponent('in;NSX')}`),
      fetch(`https://priceapi.moneycontrol.com/pricefeed/notapplicable/inidicesindia/${encodeURIComponent('in;SEN')}`),
      fetch(
        `https://priceapi.moneycontrol.com/techCharts/indianMarket/index/history?symbol=${encodeURIComponent(cfg.code)}&resolution=${res}&from=${to - span}&to=${to}&countback=${cb}&currencyCode=INR`,
      ),
    ]);

    const quotes: Partial<Record<'NIFTY' | 'SENSEX', MarketQuote>> = {};
    if (qNRes.ok) {
      const q = parseQuotePayload('NIFTY', await qNRes.json());
      if (q) quotes.NIFTY = q;
    }
    if (qSRes.ok) {
      const q = parseQuotePayload('SENSEX', await qSRes.json());
      if (q) quotes.SENSEX = q;
    }

    const series: MarketPoint[] = [];
    if (chRes.ok) {
      const ch = (await chRes.json()) as { s?: string; t?: number[]; c?: number[] };
      if (ch && ch.s === 'ok' && Array.isArray(ch.t) && Array.isArray(ch.c)) {
        for (let i = 0; i < ch.t.length; i++) {
          const ts = Number(ch.t[i]) * 1000;
          const val = Number(ch.c[i]);
          if (!Number.isFinite(ts) || !Number.isFinite(val)) continue;
          const d = new Date(ts);
          const label =
            range === '1D'
              ? d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
              : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
          series.push({ ts, label, value: val });
        }
      }
    }

    if (!quotes.NIFTY && !quotes.SENSEX && !series.length) {
      return {
        quotes,
        series,
        error: 'Live market feed is temporarily unreachable (CORS or network). Manual prices remain active.',
      };
    }
    return { quotes, series };
  } catch {
    return {
      quotes: {},
      series: [],
      error: 'Unable to fetch live NSE/BSE quotes in this browser environment. No fabricated prices are shown.',
    };
  }
}
