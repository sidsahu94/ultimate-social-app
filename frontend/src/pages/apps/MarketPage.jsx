// frontend/src/pages/apps/MarketPage.jsx
import React, { useState, useEffect } from 'react';
import API from '../../services/api';
import { FaChartLine, FaGasPump, FaGem, FaIndustry, FaArrowUp, FaArrowDown, FaSync, FaMoneyBillWave } from 'react-icons/fa';
import Spinner from '../../components/common/Spinner';

const CURRENCIES = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
];

const FALLBACK_MARKETS = {
  source: 'mock',
  rates: { USD: 1, INR: 83.5, EUR: 0.92, GBP: 0.79, JPY: 150.0 },
  metals: [
    { name: 'Gold Bullion', symbol: 'Gold', type: 'precious', unit: 'oz', price: 2740.5, change: 0.85 },
    { name: 'Silver Fine', symbol: 'Silver', type: 'precious', unit: 'oz', price: 34.2, change: 1.4 },
    { name: 'Platinum Sovereign', symbol: 'Plat', type: 'precious', unit: 'oz', price: 1040.1, change: 0.6 },
    { name: 'Palladium Reserve', symbol: 'Pald', type: 'precious', unit: 'oz', price: 1120.0, change: -0.4 },
    { name: 'Copper Grade A', symbol: 'Copper', type: 'industrial', unit: 'lbs', price: 4.65, change: 0.9 },
  ],
  fuel: [
    { name: 'Crude Oil (WTI)', unit: 'Barrel', price: 74.5, change: 1.2 },
    { name: 'Brent Crude', unit: 'Barrel', price: 78.1, change: 0.8 },
    { name: 'Natural Gas', unit: 'MMBtu', price: 2.4, change: -1.5 },
  ],
  crypto: [
    { name: 'Bitcoin', symbol: 'BTC', type: 'crypto', unit: 'USD', price: 88500.0, change: 3.5 },
    { name: 'Ethereum', symbol: 'ETH', type: 'crypto', unit: 'USD', price: 3150.0, change: 2.1 },
  ],
};

export default function MarketPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState('USD');

  const fetchMarket = async () => {
    setLoading(true);
    try {
      const r = await API.get('/integrations/markets');
      const payload = r.data?.data || r.data;
      const sourceHeader = String(r.headers?.['x-data-source'] || r.headers?.get?.('x-data-source') || '').toLowerCase();
      if (payload && payload.metals) {
        setData({ ...payload, source: sourceHeader === 'fallback' ? 'mock' : payload.source || 'live' });
      } else {
        setData(FALLBACK_MARKETS);
      }
    } catch (e) {
      setData(FALLBACK_MARKETS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMarket();
  }, []);

  const isFallback = !data || data.source === 'mock' || data.source === 'fallback';

  const getPrice = (basePriceUSD) => {
    if (!data || !data.rates) return basePriceUSD;
    const rate = data.rates[currency] || 1;
    const converted = basePriceUSD * rate;
    const symbol = CURRENCIES.find((c) => c.code === currency)?.symbol || '$';
    return `${symbol}${converted.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const PriceCard = ({ title, price, unit, change, icon }) => (
    <div className="bg-[#1A1518] border border-[var(--border-subtle)] p-5 rounded relative overflow-hidden hover:border-[var(--border-strong)] transition-colors">
      <div className="flex items-center gap-3 mb-2.5">
        <div className="p-2 rounded bg-[#141013] border border-[var(--border-subtle)] text-[#C9957A]">
          {React.cloneElement(icon, { size: 16 })}
        </div>
        <span className="font-semibold text-[#C9CED6] text-xs">{title}</span>
      </div>
      <div className="text-2xl font-semibold text-[#EFE7DC] mb-1 font-mono tabular-nums">
        {getPrice(price)}
      </div>
      <div className="flex items-center justify-between mt-2 pt-2 border-t border-[var(--border-subtle)]">
        <span className="text-[11px] font-medium text-[#9E968E]">per {unit}</span>
        {change !== undefined && change !== 0 && (
          <span
            className={`text-[11px] font-semibold flex items-center gap-1 tabular-nums ${
              change >= 0 ? 'text-[#23827A]' : 'text-[#E07A85]'
            }`}
          >
            {change >= 0 ? <FaArrowUp size={9} /> : <FaArrowDown size={9} />} {Math.abs(change).toFixed(2)}%
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 min-h-screen pb-24">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="p-3 bg-[#1A1518] border border-[var(--border-subtle)] text-[#C9957A] rounded">
            <FaChartLine size={20} />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-semibold text-[#EFE7DC] tracking-tight font-display">
              Market Overview
            </h1>
            <p className="text-xs text-[#9E968E] mt-0.5">Commodities, energy indices, and foreign exchange.</p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="flex items-center bg-[#1A1518] border border-[var(--border-subtle)] px-3.5 py-2.5 rounded flex-1">
            <FaMoneyBillWave className="text-[#C9957A] mr-2" size={14} />
            <select
              aria-label="Select currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="bg-transparent outline-none text-xs font-semibold text-[#EFE7DC] cursor-pointer"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code} className="bg-[#141013] text-[#EFE7DC]">
                  {c.code} - {c.symbol}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            aria-label="Refresh market quotes"
            onClick={fetchMarket}
            className="p-3 bg-[#1A1518] hover:border-[var(--border-strong)] rounded transition-colors border border-[var(--border-subtle)] text-[#C9CED6] hover:text-[#EFE7DC] cursor-pointer"
          >
            <FaSync size={14} />
          </button>
        </div>
      </div>

      {!loading && isFallback && (
        <div
          role="status"
          className="mb-6 rounded border border-[#C9957A]/40 bg-[#1A1518] px-4 py-2.5 text-xs text-[#C9957A]"
        >
          Showing reference sample market quotes because live market data is currently unavailable.
        </div>
      )}

      {loading ? (
        <div className="flex justify-center p-12">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="text-xs font-semibold mb-4 flex items-center gap-2 text-[#C9957A]">
              <FaGem className="text-[#C9957A]" /> Precious Metals
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {data?.metals
                ?.filter((m) => m.type === 'precious')
                .map((m) => (
                  <PriceCard key={m.symbol} title={m.name} price={m.price} change={m.change} unit={m.unit} icon={<FaGem />} />
                ))}
            </div>
          </section>

          <section>
            <h2 className="text-xs font-semibold mb-4 flex items-center gap-2 text-[#C9CED6]">
              <FaIndustry className="text-[#C9957A]" /> Industrial Metals
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {data?.metals
                ?.filter((m) => m.type === 'industrial')
                .map((m) => (
                  <PriceCard key={m.symbol} title={m.name} price={m.price} change={m.change} unit={m.unit} icon={<FaIndustry />} />
                ))}
            </div>
          </section>

          <section>
            <h2 className="text-xs font-semibold mb-4 flex items-center gap-2 text-[#23827A]">
              <FaGasPump className="text-[#23827A]" /> Global Energy
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {data?.fuel?.map((f) => (
                <PriceCard key={f.name} title={f.name} price={f.price} change={f.change} unit={f.unit} icon={<FaGasPump />} />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
