import { describe, it, expect } from 'vitest';
import { splitLang, preferredLang } from './artistsRoute';
import { fromAcceptLanguage, translator } from '../i18n/artists';

describe('splitLang', () => {
  it('reads the language prefix', () => {
    expect(splitLang('/')).toEqual({ lang: 'en', path: '/' });
    expect(splitLang('/sample/')).toEqual({ lang: 'en', path: '/sample' });
    expect(splitLang('/it')).toEqual({ lang: 'it', path: '/' });
    expect(splitLang('/fr/app')).toEqual({ lang: 'fr', path: '/app' });
    expect(splitLang('/es/login/')).toEqual({ lang: 'es', path: '/login' });
    expect(splitLang('/de/app')).toEqual({ lang: 'en', path: '/de/app' });
    expect(splitLang('/items')).toEqual({ lang: 'en', path: '/items' });
  });
});

describe('preferredLang', () => {
  it('uses the remembered pick first, then the browser', () => {
    expect(preferredLang('a=1; md_lang=fr', 'it-IT,it;q=0.9')).toBe('fr');
    expect(preferredLang('md_lang=en', 'it-IT')).toBeNull();
    expect(preferredLang(null, 'es-ES,es;q=0.9,en;q=0.8')).toBe('es');
    expect(preferredLang(null, 'de-DE,de;q=0.9,it;q=0.5')).toBe('it');
    expect(preferredLang(null, 'en-US,it;q=0.5')).toBeNull();
    expect(preferredLang(null, null)).toBeNull();
  });
  it('weighs Accept-Language', () => {
    expect(fromAcceptLanguage('fr;q=0.4, es;q=0.8')).toBe('es');
    expect(fromAcceptLanguage('pt-BR')).toBeNull();
  });
});

describe('translator', () => {
  it('translates, fills placeholders and falls back to English', () => {
    const en = translator('en');
    expect(en('{n} tracks', { n: 3 })).toBe('3 tracks');
    expect(translator('it')('Log in')).not.toBe('Log in');
    expect(translator('it')('An English sentence the API sent')).toBe('An English sentence the API sent');
  });
});
