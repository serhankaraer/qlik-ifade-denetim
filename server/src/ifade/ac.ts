import { YT_BAS, YT_SON } from './sozcuk';

/** Değeri çalışma anında belli olan genişletme */
export interface YerTutucu {
  /** ifade: $(=...) · degisken: tanımı = ile başlayan değişken · bos: tanımı boş değişken · bilinmeyen: tanımsız değişken · adli: $(vOlcu_$(vSecim)), adı çalışma anında belli olan değişken (ad içinde yer tutucu var) */
  tur: 'ifade' | 'degisken' | 'bos' | 'bilinmeyen' | 'adli';
  ad?: string;
  /** hesaplanan ifade (baştaki = olmadan) */
  ifade?: string;
  /** ekranda gösterilecek yazım */
  ham: string;
  /** adli: parantez içindeki parametreler */
  arg?: string;
}

export interface Parca {
  /** açılmış metindeki aralık */
  s: number;
  e: number;
  /** özgün metinde (açıklamalar atılmış) aralık; değişkense $(...) yazımının tamamı */
  os: number;
  oe: number;
  degisken?: string;
}

export interface Acilmis {
  /** yazıldığı gibi, açıklamalar atılmış */
  ozgun: string;
  metin: string;
  yt: YerTutucu[];
  parcalar: Parca[];
  /** kullanılan değişkenler (iç içe olanlar dahil) */
  degiskenler: string[];
  tanimsiz: string[];
  /** çağrıda tanımın kullandığından ($1, $2…) çok parametre var */
  fazla: { ad: string; verilen: number; beklenen: number; ham: string }[];
  /** tanımdaki $2 gibi parametrelerden çağrıda verilmeyenler; Qlik bunları açmaz, yazı olarak bırakır */
  eksik: { ad: string; verilen: number; eksik: number[]; ham: string }[];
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

/** Parametreleri virgülden böler; tırnak ve parantez içi sayılmaz */
export function bol(x: string): string[] {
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

const PARCALAR = /'(?:[^']|'')*'|"(?:[^"]|"")*"|\[(?:[^\]]|\]\])*\]|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;
/** Değişken tanımında http://… açıklama sayılmaz: tanım tırnak içinde açılıyor olabilir */
const TANIM_PARCALARI = new RegExp(PARCALAR.source.replace(/\\\/\\\/\[\^\\n\]\*$/, '(?<!:)$&'), 'g');

/** Açıklamaları (yorum) çıkarır, bıraktıkları boşluğu kapatır; tırnak ve köşeli parantez içine dokunmaz. Açıklama yoksa metin aynen döner. */
export function yorumsuz(x: string, desen = PARCALAR): string {
  if (!/\/[/*]/.test(x)) return x;
  let var_ = false;
  const y = x.replace(desen, (m) => (m[0] === '/' ? ((var_ = true), ' ') : m));
  if (!var_) return x;
  return y.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|\[(?:[^\]]|\]\])*\]|\s{2,}|\s+$/g, (m) => (/^\s/.test(m) ? (m.includes('\n') ? '\n' : ' ') : m)).trim();
}

/** Bir app'in binlerce ifadesi aynı tanımlarla açılır */
const KUCUK = new WeakMap<DegiskenTanimlari, { n: number; m: Map<string, string> }>();
function kucukAdlar(t: DegiskenTanimlari): Map<string, string> {
  let x = KUCUK.get(t);
  if (x?.n !== t.size) KUCUK.set(t, (x = { n: t.size, m: new Map([...t.keys()].map((k) => [k.toLowerCase(), k])) }));
  return x!.m;
}

/** Değişkenleri ($(v), $(v(a,b))) metin olarak açar; hesaplanan genişletmelerin yerine yer tutucu koyar. Açıklamalar atılır. */
export function ac(ozgun: string, tanimlar: DegiskenTanimlari): Acilmis {
  const kucuk = kucukAdlar(tanimlar);
  const r: Acilmis = { ozgun: yorumsuz(ozgun), metin: '', yt: [], parcalar: [], degiskenler: [], tanimsiz: [], fazla: [], eksik: [] };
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
      const duz = /^[^(]*\$\(/.test(ic) ? cevir(ic, yol) : ic;
      const m = /^([^()]+?)\s*(?:\(([\s\S]*)\))?$/.exec(duz);
      const ad = (m?.[1] ?? duz).trim().replace(/^\[(.*)\]$/, '$1');
      const gercek = tanimlar.has(ad) ? ad : kucuk.get(ad.toLowerCase());
      if (gercek === undefined && ad.includes(YT_BAS)) {
        ekle(koy({ tur: 'adli', ad, ham, arg: m?.[2] }), k, i, ad);
        continue;
      }
      if (gercek === undefined) {
        if (!r.tanimsiz.includes(ad)) r.tanimsiz.push(ad);
        ekle(koy({ tur: 'bilinmeyen', ad, ham }), k, i, ad);
        continue;
      }
      if (!r.degiskenler.includes(gercek)) r.degiskenler.push(gercek);
      const yeniYol = [...yol, gercek];
      if (yeniYol.length > 1 && yeniYol.length > (r.zincir?.length ?? 1)) r.zincir = yeniYol;
      let tanim = yorumsuz(tanimlar.get(gercek) ?? '', TANIM_PARCALARI);
      if (yol.includes(gercek) || yeniYol.length > EN_DERIN) {
        ekle(koy({ tur: 'bilinmeyen', ad: gercek, ham }), k, i, gercek);
        continue;
      }
      const arg = m?.[2] !== undefined ? bol(m[2]).map((a) => a.trim()) : [];
      const verilen = arg.map((a) => a !== '').lastIndexOf(true) + 1;
      const beklenen = Math.max(0, ...[...tanim.matchAll(/\$([1-9])/g)].map((y) => Number(y[1])));
      if (verilen > beklenen && !r.fazla.some((y) => y.ham === ham)) r.fazla.push({ ad: gercek, verilen, beklenen, ham });
      const eksik = [...new Set([...tanim.matchAll(/\$([1-9])/g)].map((y) => Number(y[1])))].filter((n) => n > arg.length).sort();
      // ReplaceRegEx(X,'(..)','$1') içindeki $1 parametre değildir
      if (eksik.length && (arg.length || !/regex/i.test(tanim)) && !r.eksik.some((y) => y.ham === ham)) r.eksik.push({ ad: gercek, verilen: arg.length, eksik, ham });
      tanim = tanim.replace(/\$([1-9])/g, (m, n) => arg[Number(n) - 1] ?? m);
      if (!tanim.trim()) ekle(koy({ tur: 'bos', ad: gercek, ham }), k, i, gercek);
      else if (tanim.trimStart().startsWith('=')) ekle(koy({ tur: 'degisken', ad: gercek, ifade: tanim.trimStart().slice(1), ham }), k, i, gercek);
      else ekle(cevir(tanim, yeniYol), k, i, gercek);
    }
    return out;
  };
  r.metin = cevir(r.ozgun, [], (m, os, oe, degisken) => {
    if (!m && !degisken) return;
    const s = r.parcalar.length ? r.parcalar[r.parcalar.length - 1].e : 0;
    r.parcalar.push({ s, e: s + m.length, os, oe, degisken });
  });
  return r;
}

/** Açılmış metindeki aralığın değişkenler açılmadan önceki yazımı; aralık bir değişkenin ortasından geçiyorsa undefined */
export function ozgunYazim(a: Acilmis, s: number, e: number): string | undefined {
  let out = '';
  for (const p of a.parcalar) {
    if (p.e <= s || p.s >= e) continue;
    if (p.degisken !== undefined || p.oe - p.os !== p.e - p.s) {
      if (p.s < s || p.e > e) return undefined;
      out += a.ozgun.slice(p.os, p.oe);
    } else out += a.ozgun.slice(p.os + Math.max(0, s - p.s), p.oe - Math.max(0, p.e - e));
  }
  return out.trim();
}

/** Yer tutucuları özgün yazımıyla gösterir */
export function goster(x: string, yt: YerTutucu[]): string {
  return x.replace(/\uE000(\d+)\uE001/g, (_, n) => yt[Number(n)]?.ham ?? '$(?)');
}

export interface Katmanlar {
  /** [0] yazıldığı gibi (açıklamalar atılmış), sonuncusu bütün değişkenler açılmış */
  metin: string[];
  /** her katmanda açılan değişkenler: ad[0] ilk katmanda */
  ad: string[][];
}

/**
 * Değişkenleri katman katman açar; $(=…) içindekiler de açılır. Tanımı = ile başlayan değişken $(=tanım) olarak yazılır.
 * Adı ya da tanımı bilinmeyen, boş ya da kendini çağıran değişken olduğu gibi kalır.
 */
export function katmanlar(ozgun: string, tanimlar: DegiskenTanimlari): Katmanlar {
  const kucuk = new Map([...tanimlar.keys()].map((k) => [k.toLowerCase(), k]));
  const ad: string[][] = [];
  const cevir = (x: string, yol: string[], en: number): string => {
    let out = '';
    let i = 0;
    for (;;) {
      const k = x.indexOf('$(', i);
      if (k < 0) return out + x.slice(i);
      out += x.slice(i, k);
      const son = kapanis(x, k + 1);
      if (son < 0 || /^\s*=/.test(x.slice(k + 2, k + 40))) {
        out += '$(';
        i = k + 2;
        continue;
      }
      i = son + 1;
      const ham = x.slice(k, i);
      // $(v$(x)): önce ad açılır; ad hâlâ $( içeriyorsa değeri çalışma anında belli olur
      const ic = x.slice(k + 2, son).trim();
      const duz = /^[^(]*\$\(/.test(ic) ? cevir(ic, yol, en) : ic;
      const m = /^([^()]+?)\s*(?:\(([\s\S]*)\))?$/.exec(duz);
      const yazilan = (m?.[1] ?? duz).trim().replace(/^\[(.*)\]$/, '$1');
      const v = tanimlar.has(yazilan) ? yazilan : kucuk.get(yazilan.toLowerCase());
      const tanim = v === undefined ? '' : yorumsuz(tanimlar.get(v) ?? '', TANIM_PARCALARI).trim();
      if (v === undefined || !tanim || yol.includes(v) || yol.length >= en) {
        out += v === undefined && duz !== ic ? `$(${duz})` : ham;
        continue;
      }
      const d = (ad[yol.length] ??= []);
      if (!d.includes(v)) d.push(v);
      const arg = m?.[2] !== undefined ? bol(m[2]).map((a) => a.trim()) : [];
      const dolu = tanim.replace(/\$([1-9])/g, (m, n) => arg[Number(n) - 1] ?? m);
      out += dolu.startsWith('=') ? `$(${cevir(dolu, [...yol, v], en)})` : cevir(dolu, [...yol, v], en);
    }
  };
  const x = yorumsuz(ozgun);
  const son = cevir(x, [], EN_DERIN);
  const metin = [x];
  for (let n = 1; n < ad.length; n++) metin.push(cevir(x, [], n));
  if (ad.length) metin.push(son);
  return { metin, ad };
}
