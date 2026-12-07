import { useState, useEffect, useCallback } from "react";

const WEATHER_CACHE_KEY = "agentrateam_weather_cache";
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const FETCH_TIMEOUT_MS = 10000; // 10 seconds

const RAIN_CODES = new Set([
  51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82,
]);
const THUNDER_CODES = new Set([95, 96, 99]);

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
  if (THUNDER_CODES.has(code)) {
    return { icon: "thunderstorms-rain.svg", label: "Thunderstorm" };
  }

  return {
    icon: day ? "partly-cloudy-day.svg" : "partly-cloudy-night.svg",
    label: "Pleasant",
  };
};

const readCachedWeather = (allowStale = false) => {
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

const writeCachedWeather = (data) => {
  try {
    localStorage.setItem(
      WEATHER_CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), data }),
    );
  } catch {
    // Ignore storage quota errors
  }
};

const resolveCoordinates = () =>
  new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
      },
      () => resolve(null),
      { timeout: 5000, maximumAge: 600000 },
    );
  });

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

/**
 * Lightweight hook fetching current weather from Open-Meteo and city/state
 * via BigDataCloud reverse geocoding with browser geolocation and 30-min cache.
 */
export function useWeather() {
  const [weather, setWeather] = useState(() => readCachedWeather());
  const [loading, setLoading] = useState(() => !readCachedWeather());
  const [error, setError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const retryWeather = useCallback(() => {
    setLoading((prevLoading) => {
      if (prevLoading) return prevLoading;
      setRetryCount((count) => count + 1);
      return true;
    });
  }, []);

  useEffect(() => {
    if (retryCount === 0) {
      const cached = readCachedWeather();
      if (cached) {
        setWeather(cached);
        setError(false);
        setLoading(false);
        return;
      }
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, FETCH_TIMEOUT_MS);

    const loadWeather = async () => {
      try {
        const coords = await resolveCoordinates();
        if (cancelled) return;
        if (!coords) {
          throw new Error("Location unavailable");
        }

        const { lat, lon } = coords;
        const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
          lat,
        )}&longitude=${encodeURIComponent(
          lon,
        )}&current=temperature_2m,is_day,weather_code`;

        const geoUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
          lat,
        )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;

        const [weatherRes, geoResult] = await Promise.all([
          fetch(weatherUrl, { signal: controller.signal }),
          fetch(geoUrl, { signal: controller.signal })
            .then((res) => (res.ok ? res.json() : null))
            .catch(() => null),
        ]);

        if (!weatherRes.ok) {
          throw new Error(`Weather API error: ${weatherRes.status}`);
        }

        const json = await weatherRes.json();
        const current = json?.current;
        if (!current || typeof current.temperature_2m !== "number") {
          throw new Error("Invalid weather payload");
        }

        const mapped = mapWeatherCode(current.weather_code, current.is_day);
        const location = formatLocation(geoResult);

        const nextWeather = {
          temperature: Math.round(current.temperature_2m),
          isDay: Boolean(current.is_day),
          icon: mapped.icon,
          label: mapped.label,
          location,
        };

        if (!cancelled) {
          writeCachedWeather(nextWeather);
          setWeather(nextWeather);
          setError(false);
        }
      } catch {
        if (!cancelled) {
          const staleWeather = readCachedWeather(true);
          if (staleWeather) {
            setWeather(staleWeather);
            setError(false);
          } else {
            setError(true);
          }
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadWeather();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [retryCount]);

  return { weather, loading, error, retryWeather };
}

export default useWeather;
