import { useEffect, useRef, useState } from 'react';
import type { Secim } from './secim';

/** Seçimlerde geri ve ileri. Sıralama seçim değildir; aynı arama kutusuna art arda yazılanlar tek adımdır */
export interface Gecmis {
  geri: Secim[];
  simdi: Secim;
  ileri: Secim[];
  /** son adım bu arama kutusuna yazmaktı */
  metin?: string;
}
const EN_COK = 100;
const METINLER = ['suz.q', 'f.q'];
const duz = (s: Secim): [string, string][] => [...Object.entries(s.suz).map(([k, v]) => [`suz.${k}`, v]), ...Object.entries(s.f).map(([k, v]) => [`f.${k}`, v])].filter(([k]) => k !== 'suz.sira').map(([k, v]) => [k as string, JSON.stringify(v)]);
const ayni = (a: Secim, b: Secim) => JSON.stringify(duz(a)) === JSON.stringify(duz(b));

export const gecmisBasla = (s: Secim): Gecmis => ({ geri: [], simdi: s, ileri: [] });
export function gecmisYaz(g: Gecmis, s: Secim): Gecmis {
  if (ayni(g.simdi, s)) return g;
  const eski = new Map(duz(g.simdi));
  const degisen = duz(s).filter(([k, v]) => eski.get(k) !== v).map(([k]) => k);
  const metin = degisen.length === 1 && METINLER.includes(degisen[0]) ? degisen[0] : undefined;
  if (metin && metin === g.metin) {
    const son = g.geri[g.geri.length - 1];
    // yazılan silindi: başa dönüldü, adım kalmaz
    return son && ayni(son, s) ? { geri: g.geri.slice(0, -1), simdi: s, ileri: [] } : { ...g, simdi: s, ileri: [] };
  }
  return { geri: [...g.geri, g.simdi].slice(-EN_COK), simdi: s, ileri: [], metin };
}
export const geriAl = (g: Gecmis): Gecmis => (g.geri.length ? { geri: g.geri.slice(0, -1), simdi: g.geri[g.geri.length - 1], ileri: [g.simdi, ...g.ileri] } : g);
export const ileriAl = (g: Gecmis): Gecmis => (g.ileri.length ? { geri: [...g.geri, g.simdi], simdi: g.ileri[0], ileri: g.ileri.slice(1) } : g);

/** Seçim nereden değişirse değişsin (çubuk, pencere, tablo, arama) izlenir. kapsam değişince (ortam) geçmiş sıfırlanır */
export function useGecmis(secim: Secim, setSecim: (s: Secim) => void, kapsam: string) {
  const [g, setG] = useState(() => gecmisBasla(secim));
  const son = useRef(kapsam);
  useEffect(() => {
    if (son.current === kapsam) return setG((x) => gecmisYaz(x, secim));
    son.current = kapsam;
    setG(gecmisBasla(secim));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secim.suz, secim.f, kapsam]);
  const git = (y: Gecmis) => {
    setG(y);
    setSecim({ ...y.simdi, suz: { ...y.simdi.suz, sira: secim.suz.sira } });
  };
  return { geri: g.geri.length ? () => git(geriAl(g)) : undefined, ileri: g.ileri.length ? () => git(ileriAl(g)) : undefined };
}
