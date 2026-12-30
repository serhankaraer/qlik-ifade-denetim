import { YT_BAS, YT_SON } from './sozcuk';

/** Değeri çalışma anında belli olan genişletme */
export interface YerTutucu {
  /** ifade: $(=...) · degisken: tanımı = ile başlayan değişken · bos: tanımı boş değişken · bilinmeyen: tanımsız değişken */
  tur: 'ifade' | 'degisken' | 'bos' | 'bilinmeyen';
  ad?: string;
  /** hesaplanan ifade (baştaki = olmadan) */
  ifade?: string;
  /** ekranda gösterilecek yazım */
  ham: string;
}

export interface Parca {
  /** açılmış metindeki aralık */
  s: number;
  e: number;
  /** özgün metindeki aralık (değişkense $(...) yazımının tamamı) */
  os: number;
  oe: number;
  degisken?: string;
}

export interface Acilmis {
  metin: string;
  yt: YerTutucu[];
  parcalar: Parca[];
  /** kullanılan değişkenler (iç içe olanlar dahil) */
  degiskenler: string[];
  tanimsiz: string[];
  /** iç içe değişken zinciri: ['v1','v2'] (2 ve daha derinse) */
  zincir?: string[];
}

export type DegiskenTanimlari = Map<string, string>;
const EN_DERIN = 12;

/** $( açılışından sonraki eşleşen kapanış parantezi; tırnak içindeki parantezler sayılmaz */
function kapanis(x: string, ac: number): number {
  let d = 0;
  for (let i = ac; i < x.length; i++) {
    const c = x[i];
    if (c === "'" || c === '"') {
      const k = x.indexOf(c, i + 1);
      if (k > 0) i = k;
    } else if (c === '(') d++;
    else if (c === ')' && --d === 0) return i;
  }
  return -1;
}

function bol(x: string): string[] {
  const out: string[] = [];
  let d = 0;
  let b = 0;
  for (let i = 0; i < x.length; i++) {
    const c = x[i];
    if (c === "'" || c === '"') {
      const k = x.indexOf(c, i + 1);
      if (k > 0) i = k;
    } else if (c === '(') d++;
    else if (c === ')') d--;
    else if (c === ',' && d === 0) {
      out.push(x.slice(b, i));
      b = i + 1;
    }
  }
  out.push(x.slice(b));
  return out;
}

/** Değişkenleri ($(v), $(v(a,b))) metin olarak açar; hesaplanan genişletmelerin yerine yer tutucu koyar. */
export function ac(ozgun: string, tanimlar: DegiskenTanimlari): Acilmis {
  const kucuk = new Map([...tanimlar.keys()].map((k) => [k.toLowerCase(), k]));
  const r: Acilmis = { metin: '', yt: [], parcalar: [], degiskenler: [], tanimsiz: [] };
  const koy = (y: YerTutucu) => `${YT_BAS}${r.yt.push(y) - 1}${YT_SON}`;

  const cevir = (x: string, yol: string[], parca?: (metin: string, s: number, e: number, degisken?: string) => void): string => {
    let out = '';
    let i = 0;
    const ekle = (m: string, s: number, e: number, v?: string) => {
      parca?.(m, s, e, v);
      out += m;
    };
    while (i < x.length) {
      const k = x.indexOf('$(', i);
      if (k < 0) {
        ekle(x.slice(i), i, x.length);
        break;
      }
      const son = kapanis(x, k + 1);
      if (son < 0) {
        ekle(x.slice(i), i, x.length);
        break;
      }
      if (k > i) ekle(x.slice(i, k), i, k);
      const ham = x.slice(k, son + 1);
      const ic = x.slice(k + 2, son).trim();
      i = son + 1;
      if (ic.startsWith('=')) {
        ekle(koy({ tur: 'ifade', ifade: ic.slice(1), ham }), k, i);
        continue;
      }
      // $(v$(x)) gibi yazımlarda ad önce açılır
      const duz = ic.includes('$(') && !/^[^(]*\(/.test(ic.replace(/\$\(/g, '')) ? cevir(ic, yol) : ic;
      const m = /^([^()]+?)\s*(?:\(([\s\S]*)\))?$/.exec(duz);
      const ad = (m?.[1] ?? duz).trim().replace(/^\[(.*)\]$/, '$1');
      const gercek = tanimlar.has(ad) ? ad : kucuk.get(ad.toLowerCase());
      if (gercek === undefined) {
        if (!r.tanimsiz.includes(ad)) r.tanimsiz.push(ad);
        ekle(koy({ tur: 'bilinmeyen', ad, ham }), k, i, ad);
        continue;
      }
      if (!r.degiskenler.includes(gercek)) r.degiskenler.push(gercek);
      const yeniYol = [...yol, gercek];
      if (yeniYol.length > 1 && yeniYol.length > (r.zincir?.length ?? 1)) r.zincir = yeniYol;
      let tanim = tanimlar.get(gercek) ?? '';
      if (yol.includes(gercek) || yeniYol.length > EN_DERIN) {
        ekle(koy({ tur: 'bilinmeyen', ad: gercek, ham }), k, i, gercek);
        continue;
      }
      const arg = m?.[2] !== undefined ? bol(m[2]).map((a) => a.trim()) : [];
      tanim = tanim.replace(/\$([1-9])/g, (_, n) => arg[Number(n) - 1] ?? '');
      if (!tanim.trim()) ekle(koy({ tur: 'bos', ad: gercek, ham }), k, i, gercek);
      else if (tanim.trimStart().startsWith('=')) ekle(koy({ tur: 'degisken', ad: gercek, ifade: tanim.trimStart().slice(1), ham }), k, i, gercek);
      else ekle(cevir(tanim, yeniYol), k, i, gercek);
    }
    return out;
  };
  r.metin = cevir(ozgun, [], (m, os, oe, degisken) => {
    if (!m && !degisken) return;
    const s = r.parcalar.length ? r.parcalar[r.parcalar.length - 1].e : 0;
    r.parcalar.push({ s, e: s + m.length, os, oe, degisken });
  });
  return r;
}

/** Yer tutucuları özgün yazımıyla gösterir */
export function goster(x: string, yt: YerTutucu[]): string {
  return x.replace(/\uE000(\d+)\uE001/g, (_, n) => yt[Number(n)]?.ham ?? '$(?)');
}
