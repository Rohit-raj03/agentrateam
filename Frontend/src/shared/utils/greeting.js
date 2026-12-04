/**
 * Resolves the current hour (0-23) in the user's active local timezone.
 */
const getCurrentTimezoneHour = (date = new Date()) => {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parts = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: false,
      ...(timeZone && { timeZone }),
    }).formatToParts(date);
    const hourPart = parts.find((p) => p.type === "hour")?.value;
    const parsed = Number(hourPart);
    if (!Number.isNaN(parsed)) {
      return parsed === 24 ? 0 : parsed;
    }
  } catch {
    // Fallback to browser local hour if Intl timezone lookup is unavailable
  }
  return date.getHours();
};

/**
 * Returns a time-of-day greeting for the user's current local timezone:
 * - 05:00 - 11:59 -> Good Morning
 * - 12:00 - 16:59 -> Good Afternoon
 * - 17:00 - 04:59 -> Good Evening
 */
export const getTimeBasedGreeting = (date = new Date()) => {
  const hour = getCurrentTimezoneHour(date);
  if (hour >= 5 && hour < 12) return "Good Morning";
  if (hour >= 12 && hour < 17) return "Good Afternoon";
  return "Good Evening";
};

export default getTimeBasedGreeting;
