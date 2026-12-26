// frontend/src/pages/apps/NewsPage.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import API from '../../services/api';
import { FaSearch, FaNewspaper, FaGlobe } from 'react-icons/fa';
import Spinner from '../../components/common/Spinner';

const COUNTRIES = [
  { code: 'in', name: 'India' },
  { code: 'us', name: 'USA' },
  { code: 'gb', name: 'UK' },
  { code: 'ca', name: 'Canada' },
  { code: 'au', name: 'Australia' },
];

export default function NewsPage() {
  const [news, setNews] = useState([]);
  const [isFallback, setIsFallback] = useState(false);
  const [loading, setLoading] = useState(false);
  const [country, setCountry] = useState('in');
  const [query, setQuery] = useState('');
  const queryRef = useRef(query);
  queryRef.current = query;

  const fetchNews = useCallback(async () => {
    setLoading(true);
    try {
      const r = await API.get(`/integrations/news?country=${country}&q=${encodeURIComponent(queryRef.current)}`);
      const sourceHeader = String(r.headers?.['x-data-source'] || r.headers?.get?.('x-data-source') || '').toLowerCase();
      const data = r.data?.data || r.data;
      setIsFallback(sourceHeader === 'fallback' || r.data?.source === 'fallback');
      setNews(Array.isArray(data) ? data : []);
    } catch (e) {
      setIsFallback(false);
      setNews([]);
    } finally {
      setLoading(false);
    }
  }, [country]);

  useEffect(() => {
    fetchNews();
  }, [fetchNews]);

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 min-h-screen pb-24">
      <div className="flex items-center gap-3.5 mb-6">
        <div className="p-3 bg-[#1A1518] border border-[var(--border-subtle)] text-[#C9957A] rounded">
          <FaNewspaper size={20} />
        </div>
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#EFE7DC] tracking-tight font-display">
            Global Dispatch
          </h1>
          <p className="text-xs text-[#9E968E] mt-0.5">International press coverage and media wires.</p>
        </div>
      </div>

      {isFallback && (
        <div
          role="status"
          className="mb-4 rounded border border-[#C9957A]/40 bg-[#1A1518] px-4 py-2.5 text-xs text-[#C9957A]"
        >
          Showing sample editorial headlines because the live news provider is currently unavailable.
        </div>
      )}

      {/* Controls */}
      <div className="bg-[#1A1518] border border-[var(--border-subtle)] p-4 rounded mb-6 flex flex-col md:flex-row gap-3">
        <div className="flex items-center gap-2 bg-[#141013] border border-[var(--border-subtle)] px-4 rounded flex-1">
          <FaGlobe className="text-[#C9957A]" size={14} />
          <select
            aria-label="Select country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="bg-transparent py-3 outline-none w-full cursor-pointer text-xs font-semibold text-[#EFE7DC]"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code} className="bg-[#141013] text-[#EFE7DC]">
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2 flex-[2]">
          <div className="relative flex-1">
            <FaSearch className="absolute left-4 top-3.5 text-[#9E968E]" size={12} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search topics (e.g. Architecture, Economy, Space)"
              className="w-full pl-10 p-3 bg-[#141013] border border-[var(--border-subtle)] rounded text-xs text-[#EFE7DC] placeholder-[#9E968E] outline-none focus:border-[#C9957A] transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={fetchNews}
            className="px-6 py-3 rounded bg-[#C9957A] hover:bg-[#D6A68D] text-[#140F12] font-semibold text-xs transition-colors cursor-pointer"
          >
            Search
          </button>
        </div>
      </div>

      {/* News Grid */}
      {loading ? (
        <div className="p-12 flex justify-center">
          <Spinner />
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {news.length === 0 && (
            <div className="text-[#9E968E] col-span-2 text-center py-16 bg-[#1A1518] border border-[var(--border-subtle)] rounded text-xs">
              No news dispatches available for this filter.
            </div>
          )}
          {news.map((article, i) => (
            <a
              key={article.link || i}
              href={article.link}
              target="_blank"
              rel="noreferrer"
              className="bg-[#1A1518] border border-[var(--border-subtle)] rounded overflow-hidden hover:border-[var(--border-strong)] transition-colors group flex flex-col h-full"
            >
              {article.image && (
                <div className="h-44 overflow-hidden bg-[#141013]">
                  <img
                    src={article.image}
                    className="w-full h-full object-cover"
                    alt={article.title || 'News article thumbnail'}
                  />
                </div>
              )}
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-[#C9957A] mb-1.5">
                    {article.source || 'Wire'}
                  </div>
                  <h3 className="font-semibold text-base mb-2 leading-snug text-[#EFE7DC] line-clamp-2 group-hover:text-[#C9957A] transition-colors">
                    {article.title}
                  </h3>
                  <p className="text-xs text-[#C9CED6] line-clamp-3 mb-4 leading-relaxed">
                    {article.description}
                  </p>
                </div>
                <div className="text-[11px] text-[#9E968E] font-medium pt-2 border-t border-[var(--border-subtle)]">
                  {article.date ? new Date(article.date).toLocaleDateString() : 'Recent'}
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
