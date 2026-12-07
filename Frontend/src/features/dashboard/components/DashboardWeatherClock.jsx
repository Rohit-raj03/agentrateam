import React, { useState, useEffect } from "react";
import { CloudOff, MapPin, RefreshCw } from "lucide-react";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { useWeather } from "../hooks/useWeather.js";

/**
 * Isolated real-time clock component so per-second ticks never re-render the parent dashboard.
 */
const LiveClock = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timerId);
  }, []);

  const formattedTime = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const weekday = now.toLocaleDateString("en-US", { weekday: "short" });
  const day = now.getDate();
  const month = now.toLocaleDateString("en-US", { month: "short" });
  const formattedDate = `${weekday}, ${day} ${month}`;

  return (
    <div className="text-right shrink-0">
      <div className="text-lg font-bold text-slate-900 leading-none tabular-nums">
        {formattedTime}
      </div>
      <div className="mt-1.5 text-xs text-slate-400 leading-none">
        {formattedDate}
      </div>
    </div>
  );
};

/**
 * Right-side greeting card widget displaying live Open-Meteo weather + local clock.
 */
export const DashboardWeatherClock = () => {
  const { weather, loading, error, retryWeather } = useWeather();
  const showWeatherBlock = loading || Boolean(weather) || error;

  return (
    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3.5 border-t border-slate-100 pt-3 mt-3 sm:border-t-0 sm:pt-0 sm:mt-0 shrink-0">
      {error && !weather ? (
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
            <CloudOff className="w-5 h-5 text-slate-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-700 leading-none whitespace-nowrap">
                Weather unavailable
              </span>
              <Button
                type="button"
                variant="subtle"
                size="sm"
                onClick={retryWeather}
                disabled={loading}
                leftIcon={
                  <RefreshCw
                    className={`w-3 h-3 ${loading ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                }
                className="px-2.5 py-1 text-[11px] leading-none shrink-0"
              >
                Retry
              </Button>
            </div>
            <div className="mt-1.5 text-xs text-slate-400 leading-none">
              Offline or service unreachable
            </div>
          </div>
        </div>
      ) : loading && !weather ? (
        <div
          className="flex items-center gap-3.5 animate-pulse"
          aria-label="Loading weather"
        >
          <div className="w-10 h-10 rounded-xl bg-surface-subtle shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <div className="h-4.5 w-11 rounded bg-surface-subtle" />
              <div className="h-4 w-16 rounded-full bg-surface-subtle" />
            </div>
            <div className="mt-1.5 h-3 w-24 rounded bg-surface-subtle" />
          </div>
        </div>
      ) : weather ? (
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src={`/weather-icons/${weather.icon}`}
            alt={weather.label}
            className="w-10 h-10 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-slate-900 leading-none tabular-nums">
                {weather.temperature}°C
              </span>
              <span className="text-[11px] font-medium text-slate-500 bg-slate-100/80 px-2.5 py-0.5 rounded-full leading-none whitespace-nowrap">
                {weather.label}
              </span>
            </div>
            {weather.location && (
              <div className="mt-1.5 flex items-center gap-1 text-xs text-slate-400 leading-none">
                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-40">{weather.location}</span>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {showWeatherBlock && (
        <div
          className="h-9 w-px bg-slate-200/80 mx-1 shrink-0"
          aria-hidden="true"
        />
      )}

      <LiveClock />
    </div>
  );
};

export default DashboardWeatherClock;
