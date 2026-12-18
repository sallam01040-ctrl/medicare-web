import { Language } from '../i18n/translations';

export function formatDateTime(iso: string | null | undefined, lang: Language, timeZone?: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timeZone || undefined,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateOnly(isoOrDate: string | null | undefined, lang: Language): string {
  if (!isoOrDate) return '—';
  try {
    const date = isoOrDate.length === 10 ? new Date(`${isoOrDate}T00:00:00Z`) : new Date(isoOrDate);
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      dateStyle: 'medium',
    }).format(date);
  } catch {
    return isoOrDate;
  }
}

export function specialtyLabel(nameEn: string, nameAr: string, lang: Language): string {
  return lang === 'ar' ? nameAr || nameEn : nameEn || nameAr;
}
