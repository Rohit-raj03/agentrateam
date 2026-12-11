import { useState, useEffect, useCallback, useRef } from "react";
import { createAbortError, isAbortError } from "../utils/requestCache.js";

export const WEATHER_CACHE_KEY = "agentrateam_weather_cache";
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const FETCH_TIMEOUT_MS = 10000; // 10 seconds
const GEO_TIMEOUT_MS = 5000; // 5 seconds
const GEO_SAFETY_TIMEOUT_MS = GEO_TIMEOUT_MS + 1000;

const RAIN_CODES = new Set([
  51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82,
]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const THUNDER_CODES = new Set([95, 96, 99]);

const TIMEZONE_COORDS = {
  "Asia/Kolkata": { lat: 28.6139, lon: 77.209 },
  "Asia/Calcutta": { lat: 28.6139, lon: 77.209 },
  "Asia/Dubai": { lat: 25.2048, lon: 55.2708 },
  "America/New_York": { lat: 40.7128, lon: -74.006 },
  "America/Chicago": { lat: 41.8781, lon: -87.6298 },
  "America/Denver": { lat: 39.7392, lon: -104.9903 },
  "America/Los_Angeles": { lat: 34.0522, lon: -118.2437 },
  "Europe/London": { lat: 51.5074, lon: -0.1278 },
  "Europe/Paris": { lat: 48.8566, lon: 2.3522 },
  "Europe/Berlin": { lat: 52.52, lon: 13.405 },
  "Asia/Tokyo": { lat: 35.6762, lon: 139.6503 },
  "Asia/Singapore": { lat: 1.3521, lon: 103.8198 },
  "Australia/Sydney": { lat: -33.8688, lon: 151.2093 },
  UTC: { lat: 51.5074, lon: -0.1278 },
};

const DEFAULT_FALLBACK_COORDS = { lat: 40.7128, lon: -74.006 };

export const mapWeatherCode = (weatherCode, isDay = 1) => {
  const day = Boolean(isDay);
  const code = Number(weatherCode);

  if (code === 0) {
    return {
      icon: day ? "clear-day.svg" : "clear-night.svg",
      label: "Clear Sky",
    };
  }
  if (code === 1 || code === 2) {
    return {
      icon: day ? "partly-cloudy-day.svg" : "partly-cloudy-night.svg",
      label: "Partly Cloudy",
    };
  }
  if (code === 3) {
    return { icon: "overcast.svg", label: "Overcast" };
  }
  if (code === 45 || code === 48) {
    return { icon: "mist.svg", label: "Misty" };
  }
  if (RAIN_CODES.has(code)) {
    return { icon: "rain.svg", label: "Rainy" };
  }
  if (SNOW_CODES.has(code)) {
    return { icon: "snow.svg", label: "Snowy" };
  }
  if (THUNDER_CODES.has(code)) {
    return { icon: "thunderstorms-rain.svg", label: "Thunderstorm" };
  }

  return {
    icon: day ? "partly-cloudy-day.svg" : "partly-cloudy-night.svg",
    label: "Pleasant",
  };
};

export const readCachedWeather = (allowStale = false) => {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const isFresh =
      typeof parsed?.timestamp === "number" &&
      Date.now() - parsed.timestamp < CACHE_TTL_MS;
    if (
      parsed?.data &&
      typeof parsed.data.temperature === "number" &&
      typeof parsed.data.icon === "string" &&
      typeof parsed.data.location === "string" &&
      (allowStale || isFresh)
    ) {
      return parsed.data;
    }
  } catch {
    // Ignore storage read/parse errors
  }
  return null;
};

/**
 * Returns the timestamp (ms) of the last successful weather cache write, or
 * null when there is no readable cache. Used to schedule TTL-based refreshes.
 */
export const readCachedTimestamp = () => {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.timestamp === "number" ? parsed.timestamp : null;
  } catch {
    // Ignore storage read/parse errors
  }
  return null;
};

export const readCachedCoords = () => {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed?.coords &&
      typeof parsed.coords.lat === "number" &&
      typeof parsed.coords.lon === "number"
    ) {
      return parsed.coords;
    }
  } catch {
    // Ignore storage read/parse errors
  }
  return null;
};

export const writeCachedWeather = (data, coords = null) => {
  try {
    const nextCoords =
      coords &&
      typeof coords.lat === "number" &&
      typeof coords.lon === "number"
        ? coords
        : readCachedCoords();
    localStorage.setItem(
      WEATHER_CACHE_KEY,
      JSON.stringify({
        timestamp: Date.now(),
        data,
        ...(nextCoords ? { coords: nextCoords } : {}),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
};

const getTimezoneFallbackCoords = () => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_COORDS[tz]) {
      return TIMEZONE_COORDS[tz];
    }
  } catch {
    // Ignore Intl errors
  }
  return DEFAULT_FALLBACK_COORDS;
};

export const resolveCoordinates = ({
  navigatorObj = typeof navigator !== "undefined" ? navigator : undefined,
  readCoordsFn = readCachedCoords,
  signal,
  geoTimeoutMs = GEO_SAFETY_TIMEOUT_MS,
} = {}) => {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let safetyTimerId = null;
    let onAbort = null;

    const cleanup = () => {
      if (safetyTimerId !== null) {
        globalThis.clearTimeout(safetyTimerId);
        safetyTimerId = null;
      }
      if (signal && onAbort) {
        signal.removeEventListener("abort", onAbort);
      }
    };

    const resolveOnce = (coords) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(coords);
    };

    const fallback = () =>
      resolveOnce(readCoordsFn() || getTimezoneFallbackCoords());

    if (!navigatorObj?.geolocation?.getCurrentPosition) {
      fallback();
      return;
    }

    if (signal) {
      if (signal.aborted) {
        settled = true;
        reject(createAbortError());
        return;
      }
      onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(createAbortError());
      };
      signal.addEventListener("abort", onAbort, { once: true });
    }

    if (typeof geoTimeoutMs === "number" && geoTimeoutMs >= 0) {
      safetyTimerId = globalThis.setTimeout(() => {
        fallback();
      }, geoTimeoutMs);
    }

    try {
      navigatorObj.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos?.coords?.latitude;
          const lon = pos?.coords?.longitude;
          if (typeof lat === "number" && typeof lon === "number") {
            resolveOnce({ lat, lon });
          } else {
            fallback();
          }
        },
        () => fallback(),
        { timeout: GEO_TIMEOUT_MS, maximumAge: 600000 }
      );
    } catch {
      fallback();
    }
  });
};

const formatLocation = (geoJson) => {
  const city = (geoJson?.city || geoJson?.locality || "").trim();
  const state = (geoJson?.principalSubdivision || "").trim();
  if (city && state) {
    return city.toLowerCase() === state.toLowerCase()
      ? city
      : `${city}, ${state}`;
  }
  return city || state || "";
};

const isBrowserOffline = (navigatorObj) =>
  typeof navigatorObj !== "undefined" && navigatorObj?.onLine === false;

/**
 * Pure weather loader supporting immediate offline short-circuit, geolocation denial
 * fallback (last-known cached coords -> timezone/default coords), and `Promise.allSettled`
 * across Open-Meteo + BigDataCloud reverse geocoding.
 */
export async function loadWeatherData({
  signal,
  navigatorObj = typeof navigator !== "undefined" ? navigator : undefined,
  fetchImpl = globalThis.fetch,
  readCache = readCachedWeather,
  writeCache = writeCachedWeather,
  readCoords = readCachedCoords,
  geoTimeoutMs,
} = {}) {
  if (signal?.aborted) {
    throw createAbortError();
  }

  if (isBrowserOffline(navigatorObj)) {
    const offlineCached = readCache(true);
    if (offlineCached) {
      return { weather: offlineCached, error: false, fromCache: true };
    }
    return { weather: null, error: true, fromCache: false };
  }

  try {
    const coords = await resolveCoordinates({
      navigatorObj,
      readCoordsFn: readCoords,
      signal,
      ...(geoTimeoutMs !== undefined ? { geoTimeoutMs } : {}),
    });
    if (signal?.aborted) {
      throw createAbortError();
    }

    const { lat, lon } = coords;
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(
      lon
    )}&current=temperature_2m,is_day,weather_code`;

    const geoUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;

    const [weatherSettled, geoSettled] = await Promise.allSettled([
      fetchImpl(weatherUrl, { signal }),
      fetchImpl(geoUrl, { signal }).then((res) => (res.ok ? res.json() : null)),
    ]);

    if (signal?.aborted) {
      throw createAbortError();
    }

    if (weatherSettled.status !== "fulfilled") {
      throw weatherSettled.reason || new Error("Weather API request failed");
    }

    const weatherRes = weatherSettled.value;
    if (!weatherRes?.ok) {
      throw new Error(`Weather API error: ${weatherRes?.status}`);
    }

    const json = await weatherRes.json();
    const current = json?.current;
    if (!current || typeof current.temperature_2m !== "number") {
      throw new Error("Invalid weather payload");
    }

    const geoResult =
      geoSettled.status === "fulfilled" ? geoSettled.value : null;
    const mapped = mapWeatherCode(current.weather_code, current.is_day);
    const location = formatLocation(geoResult);

    const nextWeather = {
      temperature: Math.round(current.temperature_2m),
      isDay: Boolean(current.is_day),
      icon: mapped.icon,
      label: mapped.label,
      location,
    };

    writeCache(nextWeather, coords);
    return { weather: nextWeather, error: false, fromCache: false };
  } catch (err) {
    if (signal?.aborted || isAbortError(err, signal)) {
      throw err;
    }
    const staleWeather = readCache(true);
    if (staleWeather) {
      return { weather: staleWeather, error: false, fromCache: true };
    }
    return { weather: null, error: true, fromCache: false };
  }
}

/**
 * Lightweight hook fetching current weather from Open-Meteo and city/state
 * via BigDataCloud reverse geocoding with browser geolocation, offline fallback,
 * online auto-recovery, and 30-min cache.
 */
export function useWeather() {
  const initialCachedRef = useRef(undefined);
  if (initialCachedRef.current === undefined) {
    initialCachedRef.current = readCachedWeather();
  }

  const [weather, setWeather] = useState(() => initialCachedRef.current);
  const [loading, setLoading] = useState(() => !initialCachedRef.current);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(() =>
    isBrowserOffline(typeof navigator !== "undefined" ? navigator : undefined)
  );
  const [retryCount, setRetryCount] = useState(0);

  const loadingRef = useRef(loading);
  const errorRef = useRef(error);
  loadingRef.current = loading;
  errorRef.current = error;

  const retryWeather = useCallback(() => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError(false);
    setRetryCount((count) => count + 1);
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function"
    ) {
      return undefined;
    }

    const syncOfflineState = () => {
      setOffline(
        isBrowserOffline(typeof navigator !== "undefined" ? navigator : undefined)
      );
    };

    const handleOnline = () => {
      syncOfflineState();
      if (!loadingRef.current && (errorRef.current || !readCachedWeather())) {
        loadingRef.current = true;
        setLoading(true);
        setError(false);
        setRetryCount((count) => count + 1);
      }
    };

    const handleOffline = () => {
      syncOfflineState();
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  /**
   * The mount effect returns early while a fresh (<30 min) cache is present,
   * and nothing else ever re-fetches it — so without this the very first cache
   * would be displayed for the entire session. Refreshes when the cache goes
   * stale: on a 30-minute cadence while visible, and immediately whenever the
   * tab becomes visible again.
   */
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof document === "undefined" ||
      typeof document.addEventListener !== "function"
    ) {
      return undefined;
    }

    const refreshIfStale = () => {
      if (loadingRef.current) return;
      const timestamp = readCachedTimestamp();
      if (timestamp === null) return;
      if (Date.now() - timestamp < CACHE_TTL_MS) return; // still fresh
      loadingRef.current = true;
      setLoading(true);
      setError(false);
      setRetryCount((count) => count + 1);
    };

    const intervalId = globalThis.setInterval(() => {
      if (document.visibilityState !== "hidden") refreshIfStale();
    }, CACHE_TTL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") refreshIfStale();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      globalThis.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (retryCount === 0 && initialCachedRef.current) {
      setWeather(initialCachedRef.current);
      setError(false);
      loadingRef.current = false;
      setLoading(false);
      return undefined;
    }

    if (
      typeof navigator !== "undefined" &&
      navigator.onLine === false
    ) {
      const offlineCached = readCachedWeather(true);
      if (offlineCached) {
        setWeather(offlineCached);
        setError(false);
      } else {
        setError(true);
      }
      loadingRef.current = false;
      setLoading(false);
      return undefined;
    }

    let unmounted = false;
    let timedOut = false;
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, FETCH_TIMEOUT_MS);

    const applyFallbackOrError = () => {
      const staleWeather = readCachedWeather(true);
      if (staleWeather) {
        setWeather(staleWeather);
        setError(false);
      } else {
        setError(true);
      }
    };

    const run = async () => {
      try {
        const result = await loadWeatherData({ signal: controller.signal });
        if (unmounted) return;
        if (timedOut) {
          applyFallbackOrError();
          return;
        }
        if (result.weather) {
          setWeather(result.weather);
        }
        setError(Boolean(result.error));
      } catch {
        if (unmounted) return;
        applyFallbackOrError();
      } finally {
        globalThis.clearTimeout(timeoutId);
        if (!unmounted) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    };

    run();

    return () => {
      unmounted = true;
      globalThis.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [retryCount]);

  return { weather, loading, error, offline, retryWeather };
}

export default useWeather;
