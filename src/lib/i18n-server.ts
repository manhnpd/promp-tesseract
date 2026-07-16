/**
 * Server-side i18n helpers. Read locale from a cookie set by
 * LanguageSwitcher, fall back to Accept-Language, then 'vi'.
 *
 * Only import from server components. For client components,
 * use `import { useT } from '@/lib/i18n'`.
 */

import 'server-only';
import { cookies } from 'next/headers';
import { translate, isLocale, type Locale } from './i18n-dict';

export { translate, isLocale } from './i18n-dict';
export type { Locale } from './i18n-dict';

const LOCALE_COOKIE = 'pt_lang';

/** Server-side locale detection. */
export async function getServerLocale(): Promise<Locale> {
  try {
    const c = await cookies();
    const cookie = c.get(LOCALE_COOKIE)?.value;
    if (isLocale(cookie)) return cookie;
    const accept = c.get('accept-language')?.value ?? '';
    if (accept.toLowerCase().startsWith('en')) return 'en';
  } catch {
    // Outside request context — fall through.
  }
  return 'vi';
}

/** Server-side translation. */
export function serverT(key: string, locale: Locale): string {
  return translate(key, locale);
}
