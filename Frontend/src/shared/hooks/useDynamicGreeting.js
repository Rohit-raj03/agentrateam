import { useState, useEffect } from "react";
import { getTimeBasedGreeting } from "../utils/greeting.js";

/**
 * Subscribes a component to the user's current-timezone greeting and updates
 * automatically as time advances or when the tab regains visibility.
 */
export const useDynamicGreeting = (intervalMs = 60000) => {
  const [greeting, setGreeting] = useState(() => getTimeBasedGreeting());

  useEffect(() => {
    const syncGreeting = () => {
      const next = getTimeBasedGreeting();
      setGreeting((prev) => (prev === next ? prev : next));
    };

    syncGreeting();
    const timerId = window.setInterval(syncGreeting, intervalMs);
    window.addEventListener("focus", syncGreeting);
    document.addEventListener("visibilitychange", syncGreeting);

    return () => {
      window.clearInterval(timerId);
      window.removeEventListener("focus", syncGreeting);
      document.removeEventListener("visibilitychange", syncGreeting);
    };
  }, [intervalMs]);

  return greeting;
};

export default useDynamicGreeting;
