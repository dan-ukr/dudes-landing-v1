import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DICTS } from './artists';

// Every t('…') / T('…') / mdT('…') key in the artists site must have an Italian, French and Spanish translation,
// with the same {placeholders}. (Text the API sends stays as sent: those keys are optional.)
// The files are found, not listed: every artists file in src (not tests, not the dictionaries) and public/artists.
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name).split(String.fromCharCode(92)).join('/')]));
const FILES = [
  ...walk('src').filter(f => /artists/i.test(f) && /\.(astro|ts)$/.test(f) && !/\.test\.ts$/.test(f) && !f.startsWith('src/i18n/')),
  ...walk('public/artists').filter(f => f.endsWith('.js')),
];
const BS = String.fromCharCode(92);
const unesc = (s: string) => s.split(BS + 'n').join('\n').replace(/\\(['"`])/g, '$1');
/** The plain string literals in the first argument of every t(…) / T(…) / mdT(…) call, both sides of a ternary
 *  included: t(n === 1 ? '1 track' : '{n} tracks'). Literals nested in another call or object are left alone. */
function callKeys(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/(?<![\w.$])(?:t|T|mdT)\(/g)) {
    let depth = 0;
    for (let i = m.index! + m[0].length; i < src.length; i++) {
      const c = src[i];
      if (c === "'" || c === '"' || c === '`') {
        let j = i + 1;
        while (j < src.length && src[j] !== c) j += src[j] === BS ? 2 : 1;
        const lit = src.slice(i + 1, j);
        if (depth === 0 && !(c === '`' && lit.includes('${'))) out.push(unesc(lit));
        i = j;
      } else if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) { if (depth-- === 0) break; }
      else if (c === ',' && depth === 0) break;
    }
  }
  return out;
}
function keys(): string[] {
  const out = new Set<string>();
  for (const f of FILES) for (const k of callKeys(readFileSync(f, 'utf8'))) out.add(k);
  for (const f of ['src/lib/artistsClient.ts', 'src/lib/artistsApp.ts']) { // message tables, translated where used
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(?:\[\/[^\n]*\/, |^\s+[a-z_]+: )'((?:[^'\\]|\\.)*)'/gm)) out.add(unesc(m[1]));
  }
  out.delete('note '); // t('note ' + letter): the note names are listed in the dictionaries
  return [...out];
}
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');

describe('artists site translations', () => {
  const all = keys();
  it('finds the keys', () => expect(all.length).toBeGreaterThan(400));
  it('report.js never names a local t (it would shadow the translate function)', () => {
    const src = readFileSync('public/artists/report.js', 'utf8').replace(/^\s*\/\/.*$/gm, ''); // not the comments
    expect(src.match(/\b(?:let|const|var)\s+t\b|[[(,]\s*t\s*(?=[,\])])|\bt\s*=>/g)).toEqual(['const t']);
  });
  for (const lang of ['it', 'fr', 'es'] as const) {
    it(`${lang}: every key is translated, with the same placeholders`, () => {
      const d = DICTS[lang];
      expect(all.filter(k => !(k in d))).toEqual([]);
      expect(all.filter(k => k in d && holes(k) !== holes(d[k]))).toEqual([]);
    });
  }
});
