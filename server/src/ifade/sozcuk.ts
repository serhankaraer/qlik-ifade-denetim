/** Qlik ifade sözcükleyicisi. Yer tutucu (\uE000<n>\uE001): değeri çalışma anında belli olan $-genişletmesi (bkz. ac.ts). */
export const YT_BAS = '\uE000';
export const YT_SON = '\uE001';
export const YT_DESEN = /\uE000(\d+)\uE001/g;

export type SozcukTuru = 'sayi' | 'metin' | 'cift' | 'koseli' | 'ad' | 'yt' | 'im' | 'son';
export interface Sozcuk {
  t: SozcukTuru;
  /** metin/cift/koseli: tırnaksız içerik; ad: yazıldığı gibi; im: işaret */
  v: string;
  s: number;
  e: number;
}

export class AyristirmaHatasi extends Error {
  constructor(
    message: string,
    readonly konum: number,
  ) {
    super(message);
  }
}

const AD_ILK = /[\p{L}_@#$%]/u;
const AD_DEVAM = /[\p{L}\p{M}\p{N}_@#$%.]/u;
const IKILI = new Set(['<=', '>=', '<>', '::', '<<', '>>']);

export function sozcukler(x: string): Sozcuk[] {
  const out: Sozcuk[] = [];
  let i = 0;
  while (i < x.length) {
    const c = x[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '/' && x[i + 1] === '/') {
      while (i < x.length && x[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && x[i + 1] === '*') {
      const k = x.indexOf('*/', i + 2);
      if (k < 0) throw new AyristirmaHatasi('Kapanmayan açıklama (/*)', i);
      i = k + 2;
      continue;
    }
    const s = i;
    if (c === "'" || c === '"' || c === '[') {
      const kapat = c === '[' ? ']' : c;
      let v = '';
      i++;
      for (;;) {
        if (i >= x.length) throw new AyristirmaHatasi(`Kapanmayan ${c === '[' ? 'köşeli parantez' : 'tırnak'}`, s);
        if (x[i] === kapat) {
          if (x[i + 1] === kapat) {
            v += kapat;
            i += 2;
            continue;
          }
          i++;
          break;
        }
        v += x[i++];
      }
      out.push({ t: c === "'" ? 'metin' : c === '"' ? 'cift' : 'koseli', v, s, e: i });
      continue;
    }
    if (c === YT_BAS) {
      const k = x.indexOf(YT_SON, i);
      out.push({ t: 'yt', v: x.slice(i + 1, k), s, e: (i = k + 1) });
      continue;
    }
    if (/\d/.test(c) || (c === '.' && /\d/.test(x[i + 1] ?? ''))) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(x.slice(i, i + 60))!;
      i += m[0].length;
      out.push({ t: 'sayi', v: m[0], s, e: i });
      continue;
    }
    if (AD_ILK.test(c)) {
      i++;
      while (i < x.length && AD_DEVAM.test(x[i])) i++;
      out.push({ t: 'ad', v: x.slice(s, i), s, e: i });
      continue;
    }
    const iki = x.slice(i, i + 2);
    i += IKILI.has(iki) ? 2 : 1;
    out.push({ t: 'im', v: x.slice(s, i), s, e: i });
  }
  out.push({ t: 'son', v: '', s: x.length, e: x.length });
  return out;
}
