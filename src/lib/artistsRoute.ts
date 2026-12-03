// URL ↔ language for artists.somedudes.xyz: English unprefixed, /it /fr /es for the others.
import { fromAcceptLanguage, isLang, type Lang } from '../i18n/artists';

/** '/it/sample' → { lang: 'it', path: '/sample' }; '/fr' → { lang: 'fr', path: '/' }; '/login' → { lang: 'en', path: '/login' }. */
export function splitLang(pathname: string): { lang: Lang; path: string } {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
  const m = p.match(/^\/(it|fr|es)(\/.*)?$/);
  return m ? { lang: m[1] as Lang, path: m[2] || '/' } : { lang: 'en', path: p };
}

/** On an unprefixed page: the language to send the visitor to, if not English. A remembered pick (cookie md_lang)
 *  wins over the browser's languages; English stays where it is. */
export function preferredLang(cookieHeader: string | null, acceptLanguage: string | null): Lang | null {
  const c = cookieHeader?.match(/(?:^|;\s*)md_lang=([a-z]{2})/)?.[1];
  const pick = isLang(c) ? c : fromAcceptLanguage(acceptLanguage);
  return pick && pick !== 'en' ? pick : null;
}
