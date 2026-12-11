import { useCallback, useEffect, useState } from "react";

/**
 * Shared preference: Living Weather Sky Backdrop
 * Layer: shared/utils/
 * Responsibility: Persists the dashboard weather-sky toggle in localStorage and
 * keeps every consumer in sync (Settings page + DashboardWeatherClock) without a
 * page reload. Mirrors the presence.js storage/custom-event pattern.
 *
 * Stored as the raw strings "true" / "false" (not JSON) per product spec.
 */

export const WEATHER_SKY_BG_STORAGE_KEY = "zyra_weather_sky_bg";
export const WEATHER_SKY_BG_CHANGE_EVENT = "zyra:weather-sky-bg-change";

const isBrowser = () => typeof window !== "undefined";

// Session-only fallback used when storage is blocked (private mode, quota).
// Keeps the toggle functional for the current page even if it cannot persist.
let fallbackEnabled = false;

/**
 * Reads the persisted preference. Defaults to `false` when unset, invalid or
 * when storage is unavailable.
 */
export const isWeatherSkyBgEnabled = () => {
  if (!isBrowser()) return fallbackEnabled;
  try {
    const stored = window.localStorage.getItem(WEATHER_SKY_BG_STORAGE_KEY);
    if (stored !== null) return stored === "true";
  } catch {
    // Fall through to the session fallback below.
  }
  return fallbackEnabled;
};

/**
 * Persists the preference and notifies same-tab listeners via a custom event.
 * Cross-tab listeners are handled by the native "storage" event.
 */
export const setWeatherSkyBgEnabled = (enabled) => {
  const next = Boolean(enabled);
  fallbackEnabled = next;

  if (!isBrowser()) return next;

  try {
    window.localStorage.setItem(
      WEATHER_SKY_BG_STORAGE_KEY,
      next ? "true" : "false",
    );
  } catch {
    // Storage can be unavailable (private mode / quota). The in-memory
    // fallback above keeps the toggle working for the current session.
  }

  window.dispatchEvent(new Event(WEATHER_SKY_BG_CHANGE_EVENT));
  return next;
};

/**
 * React hook exposing `[enabled, setEnabled]` for the weather sky backdrop.
 * Syncs on the custom event (same tab) and on the native storage event.
 */
export const useWeatherSkyBg = () => {
  const [enabled, setEnabledState] = useState(isWeatherSkyBgEnabled);

  useEffect(() => {
    if (!isBrowser()) return undefined;

    const sync = () => setEnabledState(isWeatherSkyBgEnabled());
    const handleStorage = (event) => {
      if (event.key === WEATHER_SKY_BG_STORAGE_KEY) sync();
    };

    window.addEventListener(WEATHER_SKY_BG_CHANGE_EVENT, sync);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener(WEATHER_SKY_BG_CHANGE_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const setEnabled = useCallback((next) => {
    setEnabledState(setWeatherSkyBgEnabled(next));
  }, []);

  return [enabled, setEnabled];
};
