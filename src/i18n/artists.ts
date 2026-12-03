// Languages of artists.somedudes.xyz. The English text is the key (as with gettext): a missing translation shows the
// English, and anything the API sends in English (pitch texts, alerts) passes through unchanged.
import it from './artists-it';
import fr from './artists-fr';
import es from './artists-es';

export const LANGS = ['en', 'it', 'fr', 'es'] as const;
export type Lang = (typeof LANGS)[number];
export const LOCALE: Record<Lang, string> = { en: 'en-GB', it: 'it-IT', fr: 'fr-FR', es: 'es-ES' };
export const LANG_NAME: Record<Lang, string> = { en: 'English', it: 'Italiano', fr: 'Français', es: 'Español' };
export const DICTS: Record<Lang, Record<string, string>> = { en: {}, it, fr, es };

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);

/** Fills {name} placeholders. */
export function fill(s: string, vars?: Record<string, string | number>): string {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

/** t('English text', { n: 3 }) in the given language. */
export function translator(lang: Lang) {
  const d = DICTS[lang];
  return (s: string, vars?: Record<string, string | number>) => fill(d[s] ?? s, vars);
}

/** URL prefix of a language ('' for English): /it/sample, /fr/app… */
export const prefix = (lang: Lang) => (lang === 'en' ? '' : `/${lang}`);

/** First supported language in an Accept-Language header, by weight. */
export function fromAcceptLanguage(header: string | null): Lang | null {
  if (!header) return null;
  const items = header.split(',').map(p => {
    const [tag, ...params] = p.trim().split(';');
    const q = params.map(x => x.trim()).find(x => x.startsWith('q='));
    return { lang: tag.toLowerCase().split('-')[0], q: q ? Number(q.slice(2)) || 0 : 1 };
  }).filter(x => x.q > 0).sort((a, b) => b.q - a.q);
  return items.map(x => x.lang).find(isLang) ?? null;
}
