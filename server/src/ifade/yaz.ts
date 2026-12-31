import type { Dugum, Kume, KumeOge } from './ayristir';
import { oncelik } from './ayristir';
import type { YerTutucu } from './ac';

export interface YazSecenek {
  yt: YerTutucu[];
  /** norm: karşılaştırma için tek biçim (fonksiyon adı küçük, boşluksuz ayrıntı) · kalip: anlam + set değerleri yerine ? · anlam: norm + set içinde sonucu değiştirmeyen sıra ve tırnak farkları giderilmiş */
  bicim?: 'norm' | 'kalip' | 'anlam';
}

const AD = /^[\p{L}_][\p{L}\p{N}_]*$/u;
export const alanYaz = (ad: string) => (AD.test(ad) ? ad : `[${ad.replace(/]/g, ']]')}]`);
export const metinYaz = (v: string) => `'${v.replace(/'/g, "''")}'`;

const yt = (i: number, o: YazSecenek) => (o.yt[i]?.ham ?? '$(?)').replace(/\s+/g, o.bicim ? '' : ' ');
const metin = (v: string, o: YazSecenek) => v.replace(/\uE000(\d+)\uE001/g, (_, n) => yt(Number(n), o));

/** set içinde sıra, tırnak ve $ farkı sonucu değiştirmez */
const esnek = (o: YazSecenek) => o.bicim === 'anlam' || o.bicim === 'kalip';

function oge(x: KumeOge, o: YazSecenek): string {
  if (x.t === 'yt') return yt(x.i, o);
  if (x.t === 'alan') return (x.durum ? `${x.durum}::` : '') + alanYaz(x.ad);
  if (x.t === 'pe') return `${x.fn.toUpperCase()}(${x.kume ? `${kumeYaz(x.kume, o)} ` : ''}${x.alan ? alanYaz(x.alan) : ''})`;
  const v = metin(x.v, o);
  if (esnek(o) && (x.q === 'ciplak' || x.q === 'koseli') && !/[*?]/.test(v)) return metinYaz(v);
  return x.q === 'metin' ? metinYaz(v) : x.q === 'cift' ? `"${v.replace(/"/g, '""')}"` : x.q === 'koseli' ? `[${v}]` : v;
}

export function kumeYaz(k: Kume, o: YazSecenek): string {
  const sirala = (l: string[]) => (esnek(o) ? [...l].sort() : l);
  const t = k.terimler.map((t) => {
    const d = t.d.map((d) => {
      const alan = d.alanYt !== undefined ? yt(d.alanYt, o) : alanYaz(d.alan);
      if (!d.op) return alan;
      if (o.bicim === 'kalip' && !d.terim && d.ogeler.length && d.ogeler.every((x) => x.t === 'deger')) return `${alan}${d.op}{?}`;
      const duz = d.ogeler.every((x) => x.t === 'deger' || x.t === 'yt');
      if (d.terim) {
        const t = d.terim.map((t) => {
          const l = d.ogeler.slice(t.bas, t.bit).map((x) => oge(x, o));
          return `${t.op ?? ''}${t.on ?? ''}${t.liste ? `{${sirala(l).join(',')}}` : l.join('')}${t.son ?? ''}`;
        });
        return `${alan}${d.op}${t.join('')}`;
      }
      return `${alan}${d.op}${!d.ogeler.length ? '' : duz ? `{${sirala(d.ogeler.map((x) => oge(x, o))).join(',')}}` : d.ogeler.map((x) => oge(x, o)).join('+')}`;
    });
    const kimlik = esnek(o) && t.kimlik === '$' && t.d.length ? '' : metin(t.kimlik ?? '', o);
    return `${kimlik}${t.d.length || t.kimlik === undefined ? `<${sirala(d).join(', ')}>` : ''}`;
  });
  // A+B ile B+A, A*B ile B*A aynı kümedir; fark (-) ve karışık işlemlerde sıra korunur
  const op = k.terimler.slice(1).map((x) => x.op);
  if (esnek(o) && !k.terimler.some((x) => x.on || x.son) && op.length && op.every((x) => x === op[0]) && (op[0] === '+' || op[0] === '*')) return `{${sirala(t).join(op[0])}}`;
  return `{${t.map((x, i) => `${k.terimler[i].op ?? ''}${k.terimler[i].on ?? ''}${x}${k.terimler[i].son ?? ''}`).join('')}}`;
}

export function yaz(d: Dugum, o: YazSecenek): string {
  const p = (x: Dugum, en: number) => {
    const m = yaz(x, o);
    return (x.k === 'iki' && oncelik(x.op) < en) || x.k === 'kumeli' ? `(${m})` : m;
  };
  switch (d.k) {
    case 'sayi':
      return d.ham;
    case 'metin':
      return metinYaz(metin(d.v, o));
    case 'alan':
      return alanYaz(metin(d.ad, o));
    case 'yt':
      return yt(d.i, o);
    case 'bos':
      return '';
    case 'liste':
      return `(${d.a.map((x) => yaz(x, o)).join(',')})`;
    case 'tek':
      return /\w/.test(d.op) ? `${d.op} ${p(d.x, 4)}` : `${d.op}${p(d.x, 8)}`;
    case 'iki': {
      const n = oncelik(d.op);
      const sol = p(d.l, n);
      const sag = p(d.r, n + 1);
      return o.bicim || /\w/.test(d.op) || d.op === '&' ? `${sol} ${d.op} ${sag}` : `${sol}${d.op}${sag}`;
    }
    case 'kumeli':
      return `${kumeYaz(d.kume, o)} ${yaz(d.x, o)}`;
    case 'fn': {
      const n: string[] = [];
      if (d.kume) n.push(kumeYaz(d.kume, o));
      if (d.distinct) n.push('distinct');
      if (d.nodistinct) n.push('nodistinct');
      if (d.all) n.push('all');
      if (d.total) n.push(d.total === true ? 'total' : `total <${d.total.map(alanYaz).join(',')}>`);
      const a = d.a.map((x) => yaz(x, o)).join(',');
      return `${o.bicim ? d.ad : d.ozgunAd}(${[...n, ...(a ? [a] : [])].join(' ')})`;
    }
  }
}
