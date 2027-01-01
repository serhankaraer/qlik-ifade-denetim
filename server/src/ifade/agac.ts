import type { Dugum, Fn } from './ayristir';
import * as F from './fonksiyonlar';

/** Ağaçta gezmek ve düğüm tanımak için ortak yardımcılar */
export const cocuklar = (d: Dugum): Dugum[] => (d.k === 'fn' || d.k === 'liste' ? d.a : d.k === 'iki' ? [d.l, d.r] : d.k === 'tek' || d.k === 'kumeli' ? [d.x] : []);
export const toplamMi = (d: Dugum): d is Fn => d.k === 'fn' && F.TOPLAM.has(d.ad);
export const fnMi = <A extends string>(d: Dugum, ad: A): d is Fn & { ad: A } => d.k === 'fn' && d.ad === ad;
export const sabitMi = (d: Dugum): boolean => d.k === 'sayi' || d.k === 'metin' || (d.k === 'tek' && sabitMi(d.x)) || (d.k === 'fn' && (d.ad === 'null' || F.RENK.has(d.ad) || (d.ad === 'dual' && d.a.every(sabitMi))) && d.a.every(sabitMi)) || (d.k === 'fn' && !d.a.length && !F.TOPLAM.has(d.ad) && /^(light|dark)?(red|green|blue|gray|cyan|magenta|yellow|black|white|brown)$/.test(d.ad));
export function icerir(d: Dugum, f: (x: Dugum) => boolean): boolean {
  return f(d) || cocuklar(d).some((c) => icerir(c, f));
}
export function kes(x: string, n = 60) {
  const t = x.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}
