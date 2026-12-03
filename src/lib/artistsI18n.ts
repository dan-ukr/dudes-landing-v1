// Browser side of the site's languages: the page puts the current language and its dictionary in window.MD_LANG /
// window.MD_T (see ArtistsLayout.astro). Outside a browser (tests) everything stays English.
import { fill } from '../i18n/artists';

type W = { MD_LANG?: string; MD_T?: Record<string, string> };
const w = (): W => (typeof window === 'undefined' ? {} : (window as unknown as W));

export const lang = (): string => w().MD_LANG || 'en';
export const T = (s: string, vars?: Record<string, string | number>) => fill(w().MD_T?.[s] ?? s, vars);
const LOCALES: Record<string, string> = { en: 'en-GB', it: 'it-IT', fr: 'fr-FR', es: 'es-ES' };
export const LOC = () => LOCALES[lang()] ?? 'en-GB';
/** A site path in the current language: u('/app') → '/it/app'. */
export const u = (path: string) => (lang() === 'en' ? '' : `/${lang()}`) + path;
