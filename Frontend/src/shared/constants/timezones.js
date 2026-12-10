/**
 * Shared Constant: Timezones
 * Layer: shared/constants/
 * Responsibility: Single source of truth for the curated timezone options used
 * across personal profile, organization, and team-facing surfaces.
 */

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export const CURATED_TIMEZONES = [
  { value: "Asia/Kolkata", label: "(GMT+05:30) India Standard Time — Kolkata, New Delhi" },
  { value: "Asia/Dubai", label: "(GMT+04:00) Gulf Standard Time — Dubai, Abu Dhabi" },
  { value: "Asia/Singapore", label: "(GMT+08:00) Singapore Standard Time — Singapore" },
  { value: "Asia/Tokyo", label: "(GMT+09:00) Japan Standard Time — Tokyo" },
  { value: "Europe/London", label: "(GMT+00:00) Greenwich Mean Time — London" },
  { value: "Europe/Berlin", label: "(GMT+01:00) Central European Time — Berlin, Paris" },
  { value: "America/New_York", label: "(GMT-05:00) Eastern Time — New York, Toronto" },
  { value: "America/Chicago", label: "(GMT-06:00) Central Time — Chicago, Dallas" },
  { value: "America/Los_Angeles", label: "(GMT-08:00) Pacific Time — San Francisco, LA" },
  { value: "Australia/Sydney", label: "(GMT+10:00) Australian Eastern Time — Sydney" },
  { value: "UTC", label: "(GMT+00:00) Coordinated Universal Time — UTC" },
];

/**
 * Normalizes legacy stored values such as "Asia/Kolkata (GMT+05:30)" or
 * "UTC (GMT+0:00)" into bare IANA identifiers ("Asia/Kolkata", "UTC").
 * Values that are already clean (or unrecognized) are returned trimmed.
 */
export const normalizeTimezone = (value) => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/^(.*?)\s*\((?:GMT|UTC)[^)]*\)\s*$/i);
  return (match && match[1] ? match[1] : trimmed).trim();
};

/**
 * Returns the curated timezone options, ensuring any saved value that is not
 * part of the curated list is surfaced as a "Current: ..." entry at the top
 * so the existing selection is never silently dropped from the select.
 */
export const getTimezoneOptions = (current) => {
  const normalized = normalizeTimezone(current);
  if (!normalized) return CURATED_TIMEZONES;
  const exists = CURATED_TIMEZONES.some((tz) => tz.value === normalized);
  return exists
    ? CURATED_TIMEZONES
    : [{ value: normalized, label: `Current: ${normalized}` }, ...CURATED_TIMEZONES];
};

export default CURATED_TIMEZONES;
