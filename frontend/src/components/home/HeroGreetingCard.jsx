// frontend/src/components/home/HeroGreetingCard.jsx
import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { motion, AnimatePresence } from 'framer-motion';
import { IoSunny, IoPartlySunny, IoRainy, IoChevronForward, IoLocationSharp, IoClose } from 'react-icons/io5';
import { useTheme } from '../../contexts/ThemeProvider';

export default function HeroGreetingCard() {
  const { user } = useSelector((s) => s.auth);
  const { currentTheme } = useTheme();
  const [showWeatherModal, setShowWeatherModal] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const city = (user?.location || 'Mumbai').split(',')[0].trim() || 'Mumbai';
  const [weather, setWeather] = useState({
    temp: null,
    summary: 'Loading weather...',
    humidity: null,
    morning: null,
    afternoon: null,
    night: null,
  });

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const cacheKey = `sv_weather_${city.toLowerCase()}`;
    try {
      const cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
      if (cached && Date.now() - cached.ts < 30 * 60 * 1000 && cached.data) {
        setWeather(cached.data);
        return;
      }
    } catch (_) {}

    let cancelled = false;
    (async () => {
      try {
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
          { signal: AbortSignal.timeout(5000) }
        );
        const geo = await geoRes.json();
        const hit = geo?.results?.[0];
        if (!hit) return;
        const wRes = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,relative_humidity_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto`,
          { signal: AbortSignal.timeout(5000) }
        );
        const w = await wRes.json();
        const curTemp = Math.round(w?.current?.temperature_2m ?? 28);
        const minT = Math.round(w?.daily?.temperature_2m_min?.[0] ?? curTemp - 4);
        const maxT = Math.round(w?.daily?.temperature_2m_max?.[0] ?? curTemp + 3);
        const hum = Math.round(w?.current?.relative_humidity_2m ?? 54);
        const code = Number(w?.current?.weather_code ?? 0);
        const summary = code >= 51 ? 'Showers Expected' : code >= 2 ? 'Partly Cloudy' : 'Clear & Sunny';
        const nextWeather = {
          temp: curTemp,
          summary,
          humidity: hum,
          morning: minT,
          afternoon: maxT,
          night: Math.round((minT + curTemp) / 2),
        };
        if (!cancelled) {
          setWeather(nextWeather);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: nextWeather }));
          } catch (_) {}
        }
      } catch (_) {}
    })();

    return () => {
      cancelled = true;
    };
  }, [city]);

  const formattedDate = currentTime.toLocaleDateString('en-US', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <>
      <div
        className="relative rounded border border-[var(--border-subtle)] bg-[#141013] px-4 py-3 mb-4"
        style={{
          borderColor: currentTheme.border || 'rgba(201, 206, 214, 0.14)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#EFE7DC] truncate">
              Home Feed
            </h2>
            <span className="text-xs text-[#9E968E] hidden sm:inline">{formattedDate}</span>
          </div>

          <button
            type="button"
            onClick={() => setShowWeatherModal(true)}
            className="flex items-center gap-2 rounded border border-[var(--border-subtle)] bg-[#1A1518] px-3 py-1.5 text-xs font-medium text-[#EFE7DC] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            style={{
              borderColor: currentTheme.border || 'rgba(201, 206, 214, 0.16)',
            }}
          >
            <IoSunny className="text-sm text-[#C9957A]" />
            <span>
              {weather.temp !== null ? `${weather.temp}°C` : '--°C'} {city}
            </span>
            <IoChevronForward className="text-xs text-[#9E968E]" />
          </button>
        </div>
      </div>

      {/* Quick Weather Forecast Modal */}
      <AnimatePresence>
        {showWeatherModal && (
          <div
            onClick={() => setShowWeatherModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-sm rounded border border-white/20 bg-[#141013]/95 p-6 text-white"
              style={{ borderColor: currentTheme.border }}
            >
              <button
                type="button"
                aria-label="Close forecast"
                onClick={() => setShowWeatherModal(false)}
                className="absolute top-4 right-4 text-[#9E968E] hover:text-[#EFE7DC] p-1 rounded border border-transparent hover:border-[var(--border-subtle)] transition-colors cursor-pointer"
              >
                <IoClose size={20} />
              </button>

              <div className="flex items-center gap-2 text-xs font-semibold text-[#C9CED6]">
                <IoLocationSharp className="text-[#C9957A]" /> {city} Forecast
              </div>
              <div className="mt-4 flex items-center justify-between">
                <div>
                  <div className="text-4xl font-semibold font-display text-[#EFE7DC] tabular-nums">
                    {weather.temp !== null ? `${weather.temp}°C` : '--°C'}
                  </div>
                  <div className="text-xs text-[#9E968E]">
                    {weather.summary} &bull; Humidity: {weather.humidity !== null ? `${weather.humidity}%` : '--'}
                  </div>
                </div>
                <IoPartlySunny size={48} className="text-[#C9957A]" />
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-4 text-center text-xs tabular-nums">
                <div className="rounded bg-[#1A1518] border border-[var(--border-subtle)] p-2">
                  <span className="text-[11px] text-[#9E968E] block">Morning</span>
                  <span className="font-semibold">{weather.morning !== null ? `${weather.morning}°C` : '--'}</span>
                </div>
                <div className="rounded bg-[#1A1518] border border-[var(--border-strong)] p-2">
                  <span className="text-[11px] text-[#9E968E] block">Afternoon</span>
                  <span className="font-semibold">{weather.afternoon !== null ? `${weather.afternoon}°C` : '--'}</span>
                </div>
                <div className="rounded bg-[#1A1518] border border-[var(--border-subtle)] p-2">
                  <span className="text-[11px] text-[#9E968E] block">Night</span>
                  <span className="font-semibold">{weather.night !== null ? `${weather.night}°C` : '--'}</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
