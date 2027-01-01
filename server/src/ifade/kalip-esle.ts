import type { Acilmis, YerTutucu } from './ac';
import { ayristir, type Dugum, type Fn, type Kume, type KumeOge } from './ayristir';
import { fnTuru, fnYazimi } from './fonksiyonlar';
import { sadeAd, type FnKalip, type Kalip, type Kosul, type OgeKalip, type SetKalip, type Sorgu } from './kalip';
import { ac, type DegiskenTanimlari } from './ac';
import { yaz } from './yaz';

/** Kalıbı ifadenin ağacıyla karşılaştırır. Ağaç, değişkenleri açılmış ifadedir; $(=…) ve set içindeki aramalar da gezilir */

/** Düğümün içinde bulunduğu metin; $(=…) kendi metnidir */
export interface Metin {
  a: Acilmis;
  /** tırnaksız yazılmış değişken adı (vSecim=1) */
  degiskenMi: (ad: string) => boolean;
  tanimlar: DegiskenTanimlari;
  alt?: Map<number, { d: Dugum; m: Metin } | undefined>;
}
/** ?x ile adlandırılan parçalar; '' boşluğa (??) geleni tutar */
interface Ad {
  ad: string;
  v: string;
  onceki?: Ad;
}
type Devam = (o?: Ad) => boolean;
/** Bir ifadede çok dallanan kalıp sonsuza kadar denenmez */
const EN_COK_ADIM = 200_000;

/** Yıldızlı karşılaştırma. Düzenli ifade değil: çok yıldızlı kalıp uzun metinde takılmasın */
export function globUyar(desen: string, x: string): boolean {
  let [i, j, yildiz, geri] = [0, 0, -1, 0];
  while (j < x.length) {
    if (desen[i] === '*') [yildiz, geri] = [i++, j];
    else if (i < desen.length && (desen[i] === '?' || desen[i] === x[j])) i++, j++;
    else if (yildiz >= 0) [i, j] = [yildiz + 1, ++geri];
    else return false;
  }
  while (desen[i] === '*') i++;
  return i === desen.length;
}
const sadeler = new Map<string, string>();
/** Aynı adlar binlerce kez karşılaştırılır */
function sadesi(x: string): string {
  if (x.length > 60) return sadeAd(x);
  let y = sadeler.get(x);
  if (y === undefined) {
    if (sadeler.size > 50_000) sadeler.clear();
    sadeler.set(x, (y = sadeAd(x)));
  }
  return y;
}
const uyar = (desen: string, x: string) => desen === '*' || globUyar(sadesi(desen), sadesi(x));
const FN_TURU: Record<string, string> = { toplam: 'Toplama', seçme: 'Koşul ve seçme', range: 'Range', satır: 'Satırlar arası ve konum', tarih: 'Tarih ve zaman', biçim: 'Biçim ve tür çevirme', yazı: 'Metin', renk: 'Renk' };
const TUR_ADI = new Map(Object.entries(FN_TURU).map(([ad, tur]) => [tur, ad]));
const turu = new Map<string, string>();
const fnTur = (ad: string) => {
  let t = turu.get(ad);
  if (t === undefined) turu.set(ad, (t = fnTuru(ad)));
  return t;
};
const fnAdiUyar = (l: string[], ad: string) => l.some((x) => (x === '#fonksiyon' ? true : x[0] === '#' ? fnTur(ad) === FN_TURU[x.slice(1)] : uyar(x, ad)));
const KARSILASTIRMA = new Set(['=', '<>', '<', '>', '<=', '>=']);
const BAGLAC = new Set(['and', 'or', 'xor', 'like', 'precedes', 'follows']);
function kosulUyar(l: Kosul[] | undefined, deger: (k: Kosul) => number): boolean {
  return !l || l.every((k) => {
    const x = deger(k);
    return k.op === '=' ? x === k.v : k.op === '<>' ? x !== k.v : k.op === '<' ? x < k.v : k.op === '>' ? x > k.v : k.op === '<=' ? x <= k.v : x >= k.v;
  });
}
const SAYI = /^\s*[-+]?\d+([.,]\d+)?\s*$/;
const sayiDegeri = (x: string) => Number(x.trim().replace(',', '.'));
const ytler = (x: string) => [...x.matchAll(/\uE000(\d+)\uE001/g)].map((m) => Number(m[1]));
/** Kalıbın en üstündeki set'e bakılacak düğüm */
const kumesi = (d: Dugum) => (d.k === 'fn' || d.k === 'kumeli' ? d.kume : undefined);

/** ??'ye gelebilecek değerler: kalıpta yazılışı */
export type DelikDegeri = string;

export class Eslestirici {
  private adim = 0;

  /** Kalıp bu düğümün kendisine uyuyor mu */
  uyar(p: Kalip, d: Dugum, m: Metin): boolean {
    this.adim = 0;
    return this.es(p, d, m, undefined, () => true);
  }
  /** ?? yerine gelen değerler; kalıp bu düğüme uymuyorsa boş */
  delik(p: Kalip, d: Dugum, m: Metin): Set<DelikDegeri> {
    this.adim = 0;
    const out = new Set<DelikDegeri>();
    this.es(p, d, m, undefined, (o) => {
      for (let x = o; x; x = x.onceki) if (!x.ad) out.add(x.v);
      return false;
    });
    return out;
  }

  /** k: kalıbın kalanı; olmazsa buradaki öteki seçenekler denenir */
  private es(p: Kalip, d: Dugum, m: Metin, o: Ad | undefined, k: Devam): boolean {
    if (++this.adim > EN_COK_ADIM) return false;
    switch (p.k) {
      case 'her': return d.k !== 'bos' && k(o);
      case 'kalan': return k(o);
      case 'bos': return d.k === 'bos' && k(o);
      case 'delik': return this.etiketler(d, m).some((v) => k({ ad: '', v, onceki: o }));
      case 'secenek': return p.l.some((x) => this.es(x, d, m, o, k));
      case 'degil': return d.k !== 'bos' && !this.es(p.x, d, m, o, () => true) && k(o);
      case 'derin': return this.derin(p.x, d, m, o, k, 1, p.en ?? 1, p.son ?? Infinity);
      case 'ayni': {
        if (d.k === 'bos') return false;
        const v = yaz(d, { yt: m.a.yt, bicim: 'norm' });
        for (let x = o; x; x = x.onceki) if (x.ad === p.ad) return x.v === v && (!p.x || this.es(p.x, d, m, o, k)) && (!!p.x || k(o));
        const yeni = (q?: Ad) => k({ ad: p.ad, v, onceki: q });
        return p.x ? this.es(p.x, d, m, o, yeni) : yeni(o);
      }
      case 'set': {
        const y = kumesi(d);
        return (!!y || !!p.set.degil) && this.set(p.set, y, m, o, k);
      }
      case 'kumeli': return d.k === 'kumeli' && this.set(p.set, d.kume, m, o, (q) => this.es(p.x, d.x, m, q, k));
      case 'degisken': return this.degiskeni(d, m, p.ad) && k(o);
      case 'tur': return this.tur(p.ad, p.kosul, d, m) && k(o);
    }
    // {<…>} Sum(X): yazılmayan set ayrım yapmaz
    if (d.k === 'kumeli') return this.es(p, d.x, m, o, k);
    switch (p.k) {
      case 'alan': return d.k === 'alan' && uyar(p.ad, d.ad) && k(o);
      case 'metin': return d.k === 'metin' && uyar(p.v, d.v) && k(o);
      case 'sayi': return d.k === 'sayi' && d.v === Number(p.ham) && k(o);
      case 'dse': {
        const y = d.k === 'yt' ? this.ac(d.i, m) : undefined;
        return !!y && this.es(p.x, y.d, y.m, o, k);
      }
      case 'tek': return d.k === 'tek' && d.op === p.op && this.es(p.x, d.x, m, o, k);
      case 'iki': return d.k === 'iki' && (d.op === p.op || (p.op === '~' && KARSILASTIRMA.has(d.op))) && this.es(p.l, d.l, m, o, (q) => this.es(p.r, d.r, m, q, k));
      case 'fn': return d.k === 'fn' && this.fn(p, d, m, o, k);
    }
  }

  private fn(p: FnKalip, d: Fn, m: Metin, o: Ad | undefined, k: Devam): boolean {
    if (!fnAdiUyar(p.ad, d.ad)) return false;
    for (const [n, v] of Object.entries(p.nit ?? {})) if (!!d[n as 'distinct'] !== v) return false;
    if (p.totalAlan && !p.totalAlan.every((x) => Array.isArray(d.total) && d.total.some((y) => uyar(x, y)))) return false;
    if (!kosulUyar(p.kosul, (x) => (x.ad === 'kat' ? this.kat(p.ad, d, m) : d.a.length))) return false;
    const a = (q?: Ad) => this.liste(p.a, 0, d.a, 0, m, q, k);
    return p.set ? this.set(p.set, d.kume, m, o, a) : a(o);
  }
  /** Parametreler sırayla; ... istediği kadarını atlar */
  private liste(p: Kalip[], i: number, l: Dugum[], n: number, m: Metin, o: Ad | undefined, k: Devam): boolean {
    if (i === p.length) return n === l.length && k(o);
    if (p[i].k === 'kalan') {
      for (let y = i === p.length - 1 ? l.length : n; y <= l.length; y++) if (this.liste(p, i + 1, l, y, m, o, k)) return true;
      return false;
    }
    return n < l.length && this.es(p[i], l[n], m, o, (q) => this.liste(p, i + 1, l, n + 1, m, q, k));
  }

  /** Düğümün kendisinde ve içindeki her yerde; her fonksiyon bir düzey derindir */
  private derin(p: Kalip, d: Dugum, m: Metin, o: Ad | undefined, k: Devam, duzey: number, en: number, son: number): boolean {
    if (duzey > son || d.k === 'bos') return false;
    if (duzey >= en && this.es(p, d, m, o, k)) return true;
    return this.icleri(d, m, (x, y) => this.derin(p, x, y, o, k, duzey + (d.k === 'fn' ? 1 : 0), en, son));
  }
  private icleri(d: Dugum, m: Metin, f: (d: Dugum, m: Metin) => boolean): boolean {
    switch (d.k) {
      case 'fn': return d.a.some((x) => f(x, m)) || (!!d.kume && this.kumeIci(d.kume, m, f));
      case 'liste': return d.a.some((x) => f(x, m));
      case 'iki': return f(d.l, m) || f(d.r, m);
      case 'tek': return f(d.x, m);
      case 'kumeli': return f(d.x, m) || this.kumeIci(d.kume, m, f);
      case 'yt': return this.ytIci(d.i, m, f);
      default: return false;
    }
  }
  private ytIci(i: number, m: Metin, f: (d: Dugum, m: Metin) => boolean): boolean {
    const y = this.ac(i, m);
    return !!y && f(y.d, y.m);
  }
  /** Set'teki $(=…) açılımları, hesaplamalı aramalar ve P(), E() içindekiler */
  private kumeIci(s: Kume, m: Metin, f: (d: Dugum, m: Metin) => boolean): boolean {
    return s.terimler.some((t) => t.d.some((x) => (x.alanYt !== undefined && this.ytIci(x.alanYt, m, f)) || x.ogeler.some((y) => {
      if (y.t === 'pe') return !!y.kume && this.kumeIci(y.kume, m, f);
      if (y.t === 'yt') return this.ytIci(y.i, m, f);
      if (y.t !== 'deger') return false;
      const a = this.arama(y);
      return a ? f(a, m) : ytler(y.v).some((i) => this.ytIci(i, m, f));
    })));
  }
  /** "=Sum(X)>0" */
  private arama(y: Extract<KumeOge, { t: 'deger' }>): Dugum | undefined {
    if (y.q === 'metin' || !/^\s*=/.test(y.v)) return undefined;
    try {
      return ayristir(y.v);
    } catch {
      return undefined;
    }
  }
  private ac(i: number, m: Metin): { d: Dugum; m: Metin } | undefined {
    const y: YerTutucu | undefined = m.a.yt[i];
    if (y?.ifade === undefined) return undefined;
    m.alt ??= new Map();
    if (!m.alt.has(i)) {
      let z: { d: Dugum; m: Metin } | undefined;
      try {
        const a = ac(y.ifade, m.tanimlar);
        z = { d: ayristir(a.metin), m: { a, tanimlar: m.tanimlar, degiskenMi: m.degiskenMi } };
      } catch {
        z = undefined;
      }
      m.alt.set(i, z);
    }
    return m.alt.get(i);
  }

  private kat(ad: string[], d: Dugum, m: Metin): number {
    let n = 0;
    const gez = (x: Dugum, y: Metin, ust: number): boolean => {
      const b = ust + (x.k === 'fn' && fnAdiUyar(ad, x.ad) ? 1 : 0);
      n = Math.max(n, b);
      if (++this.adim <= EN_COK_ADIM) this.icleri(x, y, (z, w) => gez(z, w, b));
      return false;
    };
    gez(d, m, 0);
    return n;
  }

  private degiskeni(d: { s: number; e: number; k?: string }, m: Metin, ad: string): boolean {
    const dd = d as Dugum;
    if (dd.k === 'alan' && dd.q === 'ad' && m.degiskenMi(dd.ad)) return uyar(ad, dd.ad);
    if (dd.k === 'yt') {
      const y = m.a.yt[dd.i];
      if (y && y.tur !== 'ifade') return uyar(ad, (y.ad ?? y.ham).replace(/\uE000\d+\uE001/g, '*'));
    }
    return m.a.parcalar.some((x) => x.degisken !== undefined && x.e > x.s && x.s <= d.s && x.e >= d.e && m.a.metin.slice(x.s, d.s).trim() === '' && m.a.metin.slice(d.e, x.e).trim() === '' && uyar(ad, x.degisken));
  }
  private tur(ad: string, kosul: Kosul[] | undefined, d: Dugum, m: Metin): boolean {
    if (d.k === 'kumeli' && ad !== 'değişken') return this.tur(ad, kosul, d.x, m);
    switch (ad) {
      case 'sayı': {
        const v = d.k === 'sayi' ? d.v : d.k === 'tek' && d.x.k === 'sayi' ? (d.op === '-' ? -d.x.v : d.x.v) : undefined;
        return v !== undefined && kosulUyar(kosul, () => v);
      }
      case 'metin': return d.k === 'metin';
      case 'alan': return d.k === 'alan' && !m.degiskenMi(d.ad);
      case 'değişken': return this.degiskeni(d, m, '*');
      case 'dse': return d.k === 'yt' && m.a.yt[d.i]?.tur === 'ifade';
      case 'koşul': return (d.k === 'iki' && (KARSILASTIRMA.has(d.op) || BAGLAC.has(d.op))) || (d.k === 'tek' && d.op === 'not');
      case 'işlem': return d.k === 'iki' && !KARSILASTIRMA.has(d.op) && !BAGLAC.has(d.op);
      default: return d.k === 'fn' && fnAdiUyar([`#${ad}`], d.ad);
    }
  }

  // ---------- set ----------
  private set(p: SetKalip, s: Kume | undefined, m: Metin, o: Ad | undefined, k: Devam): boolean {
    if (p.degil) return !(s && this.set({ ...p, degil: undefined }, s, m, o, () => true)) && k(o);
    if (!s) return false;
    if (p.derin) return this.kumeIci(s, m, (d, y) => this.derin(p.derin!, d, y, o, k, 1, 1, Infinity));
    if (!p.t.length) return k(o);
    const terim = (i: number, n: number, q: Ad | undefined, sonra: Devam): boolean => {
      const [a, b] = [p.t[i], s.terimler[n]];
      if (a.kimlik !== undefined && !uyar(a.kimlik, b.kimlik ?? '$')) return false;
      const d = (j: number, r?: Ad): boolean => (j === (a.d?.length ?? 0) ? sonra(r) : b.d.some((x) => this.kosul(a.d![j], x, m, r, (z) => d(j + 1, z))));
      return d(0, q);
    };
    if (p.t.length === 1) return s.terimler.some((_, n) => terim(0, n, o, k));
    if (p.t.length !== s.terimler.length || p.t.some((t, i) => i > 0 && t.op !== (s.terimler[i].op ?? '+'))) return false;
    const sirayla = (i: number, q?: Ad): boolean => (i === p.t.length ? k(q) : terim(i, i, q, (z) => sirayla(i + 1, z)));
    return sirayla(0, o);
  }
  private kosul(p: NonNullable<SetKalip['t'][number]['d']>[number], x: Kume['terimler'][number]['d'][number], m: Metin, o: Ad | undefined, k: Devam): boolean {
    let q = o;
    if (p.alan === '??') q = { ad: '', v: x.alanYt !== undefined ? '#dse' : x.alan, onceki: o };
    else if (p.alan === '#dse' ? x.alanYt === undefined : p.alan !== '*' && (x.alanYt !== undefined || !uyar(p.alan, x.alan))) return false;
    if (p.op && p.op !== x.op) return false;
    const kalkar = x.op === '=' && !x.ogeler.length;
    if (p.kaldir) return kalkar && k(q);
    if (!p.deger) return k(q);
    const d = (i: number, r?: Ad): boolean => (i === p.deger!.length ? k(r) : p.deger![i].t === 'delik' && kalkar ? d(i + 1, { ad: '', v: '#kaldır', onceki: r }) : x.ogeler.some((y) => this.oge(p.deger![i], y, m, r, (z) => d(i + 1, z))));
    return d(0, q);
  }
  private ogeTurleri(y: KumeOge, m: Metin): string[] {
    if (y.t === 'alan') return ['seçim'];
    if (y.t === 'pe') return [y.fn.toUpperCase()];
    const dv = this.degiskeni({ s: y.s, e: y.e }, m, '*') || (y.t === 'yt' && m.a.yt[y.i]?.tur !== 'ifade');
    if (y.t === 'yt') return dv ? ['değişken'] : ['dse'];
    const l = [...(dv ? ['değişken'] : []), ...(ytler(y.v).some((i) => m.a.yt[i]?.tur === 'ifade') ? ['dse'] : [])];
    if (y.q !== 'metin' && /^\s*=/.test(y.v)) return [...l, 'hesaplama', 'arama'];
    if (y.q !== 'metin' && /^\s*[<>]/.test(y.v)) return [...l, 'aralık', 'arama'];
    if (y.q !== 'metin' && /[*?]/.test(y.v)) return [...l, 'joker', 'arama'];
    return y.v.replace(/\uE000\d+\uE001/g, '').trim() ? [...l, SAYI.test(y.v) ? 'sayı' : 'metin'] : l;
  }
  private ogeEtiketleri(y: KumeOge, m: Metin): DelikDegeri[] {
    const l = this.ogeTurleri(y, m).map((t) => (t.length > 1 ? `#${t}` : `${t}(...)`));
    // yazılı değerin kendisi de seçilebilir; yıldız kalıpta joker olduğundan aramalar yalnız türüyle
    return y.t === 'deger' && !/[\uE000*?]|\$[1-9]/.test(y.v) && !l.includes('#arama') && y.v.length <= 80 ? [...l, SAYI.test(y.v) ? y.v.trim() : `'${y.v.replace(/'/g, "''")}'`] : l;
  }
  private oge(p: OgeKalip, y: KumeOge, m: Metin, o: Ad | undefined, k: Devam): boolean {
    switch (p.t) {
      case 'her': return k(o);
      case 'delik': return this.ogeEtiketleri(y, m).some((v) => k({ ad: '', v, onceki: o }));
      case 'tur': return this.ogeTurleri(y, m).includes(p.ad) && (!p.kosul || (y.t === 'deger' && SAYI.test(y.v) && kosulUyar(p.kosul, () => sayiDegeri(y.v)))) && k(o);
      case 'degisken': return (this.degiskeni({ s: y.s, e: y.e }, m, p.ad) || (y.t === 'yt' && this.degiskeni({ s: y.s, e: y.e, k: 'yt', i: y.i } as Dugum, m, p.ad))) && k(o);
      case 'dse': {
        const i = y.t === 'yt' ? y.i : y.t === 'deger' && /^\s*\uE000\d+\uE001\s*$/.test(y.v) ? ytler(y.v)[0] : undefined;
        const z = i === undefined ? undefined : this.ac(i, m);
        return !!z && this.es(p.x, z.d, z.m, o, k);
      }
      case 'arama': {
        const d = y.t === 'deger' ? this.arama(y) : undefined;
        return !!d && this.es(p.x, d, m, o, k);
      }
      case 'pe': return y.t === 'pe' && y.fn === p.fn && (p.alan === undefined || p.alan === '*' || (y.alan !== undefined && uyar(p.alan, y.alan))) && (p.set ? this.set(p.set, y.kume, m, o, k) : k(o));
      case 'metin': {
        if (y.t !== 'deger' || (p.q === 'tek' && y.q !== 'metin') || (p.q === 'cift' && y.q !== 'cift' && y.q !== 'koseli')) return false;
        // açılımların sırası aynı kalır, numaraları kalıpta yoktur
        if (!uyar(p.v, y.v.replace(/\uE000\d+\uE001/g, '\uE000'))) return false;
        const yt = ytler(y.v);
        if (p.x.length && yt.length !== p.x.length) return false;
        const d = (i: number, q?: Ad): boolean => {
          if (i === p.x.length) return k(q);
          const z = this.ac(yt[i], m);
          return !!z && this.es(p.x[i], z.d, z.m, q, (r) => d(i + 1, r));
        };
        return d(0, o);
      }
    }
  }

  /** ??'ye konabilecek kalıplar */
  private etiketler(d: Dugum, m: Metin): DelikDegeri[] {
    const dv = this.degiskeni(d, m, '*') ? ['#değişken'] : [];
    switch (d.k) {
      case 'fn': return [...dv, `${fnYazimi(d.ad) ?? d.ozgunAd}(...)`, ...(TUR_ADI.has(fnTur(d.ad)) ? [`#${TUR_ADI.get(fnTur(d.ad))}(...)`] : [])];
      case 'alan': return dv.length ? dv : [`[${d.ad}]`, '#alan'];
      case 'sayi': return [...dv, d.ham, '#sayı'];
      case 'metin': return [...dv, '#metin'];
      case 'yt': return m.a.yt[d.i]?.tur === 'ifade' ? ['#dse'] : ['#değişken'];
      case 'kumeli': return this.etiketler(d.x, m);
      case 'tek': return [...dv, d.op === 'not' ? '#koşul' : d.x.k === 'sayi' ? '#sayı' : '#işlem'];
      case 'iki': return [...dv, KARSILASTIRMA.has(d.op) || BAGLAC.has(d.op) ? '#koşul' : '#işlem'];
      default: return [];
    }
  }
}

// ---------- hızlı eleme ----------
/** Kalıba uyan ifadede bulunması gereken fonksiyonlar: her grupta en az biri (küçük harf) */
export function gerekenFonksiyonlar(s: Sorgu): string[][] {
  if (s.k === 'kalip') return kalipta(s.x);
  if (s.k === 've') return s.l.flatMap(gerekenFonksiyonlar);
  if (s.k === 'veya') return biri(s.l.map(gerekenFonksiyonlar));
  return [];
}
const biri = (l: string[][][]): string[][] => (l.every((x) => x.length) ? [[...new Set(l.flatMap((x) => x[0]))]] : []);
function kalipta(p: Kalip): string[][] {
  switch (p.k) {
    case 'fn': return [...(p.ad.every((x) => !/^#|[*?]/.test(x)) ? [p.ad.map(sadeAd)] : []), ...p.a.flatMap(kalipta), ...(p.set ? sette(p.set) : [])];
    case 'derin': case 'tek': case 'dse': return kalipta(p.x);
    case 'ayni': return p.x ? kalipta(p.x) : [];
    case 'secenek': return biri(p.l.map(kalipta));
    case 'iki': return [...kalipta(p.l), ...kalipta(p.r)];
    case 'set': return sette(p.set);
    case 'kumeli': return [...sette(p.set), ...kalipta(p.x)];
    default: return [];
  }
}
function sette(s: SetKalip): string[][] {
  if (s.degil) return [];
  if (s.derin) return kalipta(s.derin);
  return s.t.flatMap((t) => (t.d ?? []).flatMap((d) => (d.deger ?? []).flatMap((o) => (o.t === 'dse' || o.t === 'arama' ? kalipta(o.x) : o.t === 'metin' ? o.x.flatMap(kalipta) : o.t === 'pe' && o.set ? sette(o.set) : []))));
}
