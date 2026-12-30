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
