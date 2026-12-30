export type VisaCategory = 'free' | 'voa' | 'evisa' | 'sticker' | 'none' | 'n/a' | 'other';

/** Parse a passport-index-dataset requirement ("90", "visa free", "e-visa", ...); numbers are visa-free days. */
export const normalizeVisaRequirement = (raw: string): { category: VisaCategory; days?: number } => {
  const v = (raw || '').trim().toLowerCase();
  if (v === '' || v === '-1') return { category: 'n/a' };
  if (/^\d+$/.test(v)) return { category: 'free', days: Number(v) };
  if (v === 'visa free' || v === 'freedom of movement') return { category: 'free' };
  if (v === 'visa on arrival') return { category: 'voa' };
  if (v === 'e-visa' || v === 'evisa' || v === 'eta') return { category: 'evisa' };
  if (v === 'visa required') return { category: 'sticker' };
  if (v === 'no admission' || v === 'ban') return { category: 'none' };
  return { category: 'other' };
};

export const VISA_COLORS: Record<VisaCategory, string> = {
  free: 'hsl(145, 60%, 45%)',     // green
  voa: 'hsl(35, 90%, 55%)',       // orange
  evisa: 'hsl(210, 75%, 55%)',    // blue
  sticker: 'hsl(0, 70%, 55%)',    // red
  none: 'hsl(0, 0%, 55%)',        // dark gray
  'n/a': 'hsl(0, 0%, 85%)',       // light gray
  other: 'hsl(270, 40%, 60%)',    // purple
};

// Special color for the passport holder's home country
export const HOME_COUNTRY_COLOR = 'hsl(280, 70%, 50%)'; // bright purple with white stripes pattern

export const getVisaColor = (category: VisaCategory): string => {
  return VISA_COLORS[category] || VISA_COLORS['other'];
};
