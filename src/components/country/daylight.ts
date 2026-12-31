import { sunLat } from '../map/theme';

const RAD = Math.PI / 180;

/**
 * Hours of daylight mid-month at latitude `lat` (degrees north). This is the sunrise equation with the sun's
 * centre 0.833° below the horizon (refraction plus the solar disc), as NOAA uses. Declination comes from sunLat().
 * The result is clamped to 0 or 24 in polar night and midnight sun.
 */
export const daylightHours = (lat: number, m: number) => {
  const d = sunLat(m) * RAD, p = lat * RAD;
  const cos = (Math.sin(-0.833 * RAD) - Math.sin(p) * Math.sin(d)) / (Math.cos(p) * Math.cos(d));
  return (24 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, cos)));
};

/** 14.53 → "14h 32m" */
export const formatHours = (h: number) => {
  const min = Math.round(h * 60);
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
};
