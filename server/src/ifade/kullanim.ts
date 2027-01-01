import type { AppIcerik, Bulgu, HamDegisken, IfadeOzet, NesneOzet, Yer } from '../tipler';
import { ac, bol, goster, ozgunYazim, yorumsuz, type Acilmis, type DegiskenTanimlari, type Parca } from './ac';
import { cocuklar, icerir } from './agac';
import { DIS_SET, FN_YOK } from './arama-alanlari';
import { ayristir, tersiMi, type Dugum, type Fn, type Kume, type KumeOge } from './ayristir';
import { Acilimlar } from './dinamik';
import { fnBilinir, fnTuru, fnYazimi } from './fonksiyonlar';
import { AyristirmaHatasi } from './sozcuk';
import { yaz } from './yaz';

/** Set analysis içindeki tek koşul: alan, işleç, değerler */
export interface KosulSatiri {
  alan: string;
  op: string;
  tur: string;
  dtur: string[];
  yazim: string[];
  deger: string[];
  ic?: true;
  bas: number;
  son: number;
  /** koşul bu değişkenin tanımından geliyor: fonksiyonda aranır, koşul listesinde tanımında bir kez sayılır */
  degisken?: string;
}
/** Tek fonksiyon kullanımı */
export interface FnSatiri {
  fn: string;
  tur: string;
  kaynak: string;
  /** boş olabilen listeler yazılmaz */
  p?: [deger: string, tur: string][];
  nit?: string[];
  dis?: string[];
  ic?: string[];
  alan?: string[];
  degisken?: string[];
  derin: number;
  set?: { kume: number; op?: string[]; kimlik: string[]; kosul: number; kaldir: number };
  k?: KosulSatiri[];
  /** ifade metnindeki yeri */
  bas: number;
  son: number;
  /** yazımın özeti; boşluk ve harf farkı ayrı yazım sayılmaz */
  yazim: number;
}
export interface IfadeKullanimi {
  /** nesneler içindeki sıra */
  nesne: number;
  yer: string;
  konum?: string;
  /** yazıldığı gibi, yorumları atılmış */
  metin: string;
  durum: string;
  kural?: string[];
  alan?: string[];
  degisken?: string[];
  /** ifadedeki bütün fonksiyonlar, değişkenden gelenler dahil */
  fnler?: string[];
  /** değişken ve ana öğe tanımı: kaç ifadede kullanılıyor, hangi nesnelerde */
  cagiran?: number;
  nesneler?: number[];
  /** ifade değil, düz alan adı */
  duz?: true;
  f: FnSatiri[];
}
/** Yapı sorgusu ifadeleri yeniden ayrıştırır; değişken ve alan adlarını bunlarla tanır */
export interface KullanimBaglami {
  degiskenler: [ad: string, tanim: string][];
  alanlar: [ad: string, sayisal?: boolean | null][];
  acikta: string[];
}
export interface AppKullanimi {
  baglam: KullanimBaglami;
  nesneler: { id: string; baslik: string; tip: string; sayfa?: string; grup?: true }[];
  ifadeler: IfadeKullanimi[];
}

const DUZ = 'Doğrudan';
const ACILIM = '$(=…) içinde';
const METINDE = 'Metin içinden';
const SETTE = 'Set içindeki aramada';
const TAM = 'Tamamı okundu';
const DINAMIK = 'Metni çalışırken üretiliyor';
const KISMI = 'Bir kısmı okundu';
const OKUNAMADI = 'Ayrıştırılamadı';
export const EKSIK_DURUMLAR = [KISMI, DINAMIK, OKUNAMADI];

const OP_AD: Record<string, string> = { '=': '= seçimin yerine geçer', '+=': '+= ekleme', '-=': '-= çıkarma', '*=': '*= kesişim', '/=': '/= yalnız birinde olan', '': 'işleçsiz' };
const KUME_OP: Record<string, string> = { '+': '+ birleşim', '-': '- fark', '*': '* kesişim', '/': '/ yalnız birinde olan' };
const SAYI = /^\s*[-+]?\d+([.,]\d+)?\s*$/;
const KARSILASTIRMA = new Set(['=', '<', '>', '<=', '>=', '<>', 'like', 'and', 'or', 'xor', 'precedes', 'follows']);
/** Set parçası tutan metin bunlardan biriyle ifadeye tamamlanır: koşul, küme, {küme} */
const SARMALAR = [['Count({<', '>} 1)'], ['Count({', '} 1)'], ['Count(', ' 1)']];
const EN_UZUN = 160;
const sade = (x: string) => {
  const t = x.replace(/\s+/g, ' ').trim();
  return t.length > EN_UZUN ? `${t.slice(0, EN_UZUN - 1)}…` : t;
};
const tekil = (l: string[]) => [...new Set(l)];
const dolu = <T>(l: T[]) => (l.length ? l : undefined);
/** 53 bitlik özet (cyrb53) */
function ozetle(x: string): number {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < x.length; i++) {
    const c = x.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

/** Bir ifadenin toplanan satırları */
export interface Toplam {
  f: FnSatiri[];
  fnler: Set<string>;
  alan: Set<string>;
  degisken: Set<string>;
  kismi?: boolean;
}
interface Baglam {
  kaynak: string;
  /** metnin ifadedeki başlangıcı */
  taban: number;
  /** metin ifadede bire bir bulunmuyorsa bütün satırlar bu aralığı gösterir */
  sabit?: [number, number];
  /** set parçası tutan değişken tanımı ayrıştırılabilsin diye eklenen sarma */
  sarma?: true;
}

/** Ağaç gezilirken her düğüm buna da sorulur. satir: düğümün kendi satırı ya da içindeki ilk, yoksa onu saran fonksiyonun satırı */
export type Gozcu = (d: Dugum, a: Acilmis, g: Gezgin, satir?: FnSatiri) => void;

export class Cikarici {
  readonly tanimlar: DegiskenTanimlari;
  private readonly adlar: Map<string, string>;
  private readonly modelde: Set<string>;
  private readonly sayisal: Map<string, boolean | undefined>;
  /** tanımı tek başına okunamayan değişkenler: içlerindekiler kullanıldıkları yerde sayılır */
  readonly acikta: Set<string>;

  constructor(b: KullanimBaglami, readonly gozcu?: Gozcu) {
    this.tanimlar = new Map(b.degiskenler);
    this.adlar = new Map(b.degiskenler.map(([ad]) => [ad.toLowerCase(), ad]));
    this.modelde = new Set(b.alanlar.map(([ad]) => ad));
    this.sayisal = new Map(b.alanlar.map(([ad, s]) => [ad, s ?? undefined]));
    this.acikta = new Set(b.acikta);
  }

  ifade(metin: string): Toplam {
    const t: Toplam = { f: [], fnler: new Set(), alan: new Set(), degisken: new Set() };
    if (!this.isle(metin, t, { kaynak: DUZ, taban: 0 })) t.kismi = true;
    return t;
  }

  /** Değişken tanımı: ifade, set ya da set koşulu olabilir. undefined: ifadeye benzemiyor */
  tanim(d: Pick<HamDegisken, 'ad' | 'tanim'>): Toplam | undefined {
    const metin = yorumsuz(d.tanim);
    const yeni = (): Toplam => ({ f: [], fnler: new Set(), alan: new Set(), degisken: new Set() });
    let t = yeni();
    if (this.isle(metin, t, { kaynak: DUZ, taban: 0 }, true)) return t;
    if (!/[(<{]/.test(metin) || metin.trimStart().startsWith('=')) return undefined;
    for (const [on, son] of SARMALAR) {
      t = yeni();
      if (this.isle(on + metin + son, t, { kaynak: DUZ, taban: -on.length, sarma: true }, true)) return t;
    }
    this.acikta.add(d.ad);
    return undefined;
  }

  /** kati: bütünü ayrıştırılamazsa hiçbir şey eklenmez */
  private isle(x: string, t: Toplam, b: Baglam, kati = false): boolean {
    const a = ac(x, this.tanimlar);
    let kok: Dugum;
    let tam = true;
    try {
      kok = ayristir(a.metin);
    } catch (e) {
      if (!(e instanceof AyristirmaHatasi)) throw e;
      if (kati) return false;
      tam = false;
      try {
        // açılımın yeri boş bırakılırsa kalanı çoğu zaman okunur: Sum(A) $(vKosul)
        kok = ayristir(a.metin.replace(/\uE000\d+\uE001/g, (m) => ' '.repeat(m.length)));
      } catch {
        kok = { k: 'bos', s: 0, e: 0 };
      }
    }
    a.degiskenler.forEach((v) => t.degisken.add(v));
    new Gezgin(a, t, b, this).gez(kok, [], !!b.sarma);
    this.acilimlar(a, t, b);
    if (b.kaynak === ACILIM || (b.kaynak === DUZ && !b.sarma && x.trimStart().startsWith('=') && kati)) this.metinSonuclari(kok, a, t, b);
    return tam;
  }

  /** İfadenin kendisinde yazılı $(=…) ve parametreli değişken çağrıları */
  private acilimlar(a: Acilmis, t: Toplam, b: Baglam) {
    for (const p of a.parcalar) {
      const ham = a.ozgun.slice(p.os, p.oe);
      const yt = p.degisken === undefined && /^\uE000(\d+)\uE001$/.exec(a.metin.slice(p.s, p.e));
      if (yt && a.yt[Number(yt[1])].tur === 'ifade') this.isle(a.yt[Number(yt[1])].ifade!, t, { kaynak: b.kaynak === METINDE ? METINDE : ACILIM, taban: b.taban + p.os + ham.indexOf('=') + 1, sabit: b.sabit });
      else if (p.degisken !== undefined) {
        const m = /^\$\(([^()]*)\(([\s\S]*)\)\s*\)$/.exec(ham);
        let yer = p.os + 2 + (m ? m[1].length + 1 : 0);
        if (m && /[(]/.test(m[2])) for (const y of bol(m[2])) {
          if (/[(]/.test(y)) this.isle(y, t, { kaynak: b.kaynak, taban: b.taban + yer, sabit: b.sabit }, true);
          yer += y.length + 1;
        } else if (!m) for (const y of ham.matchAll(/\$\(=/g)) {
          // $(vOlcu_$(=…)): adın içindeki açılım
          const s = y.index! + 3;
          const e = ham.lastIndexOf('))');
          if (e > s) this.isle(ham.slice(s, e), t, { kaynak: ACILIM, taban: b.taban + p.os + s, sabit: b.sabit }, true);
        }
      }
    }
  }

  /** $(=If(…,'Sum(A)','Sum(B)')): sonuç olarak seçilen metinler de ifadedir */
  private metinSonuclari(d: Dugum, a: Acilmis, t: Toplam, b: Baglam) {
    if (d.k === 'fn' && ['if', 'pick', 'alt', 'coalesce'].includes(d.ad)) return d.a.slice(d.ad === 'if' || d.ad === 'pick' ? 1 : 0).forEach((x) => this.metinSonuclari(x, a, t, b));
    if (d.k !== 'metin' && !(d.k === 'iki' && d.op === '&')) return;
    const ham = ozgunYazim(a, d.s, d.e);
    const g = new Gezgin(a, t, b, this);
    if (ham === undefined || g.degiskende(d)) return;
    const [bas, son] = g.yer(d);
    if (d.k === 'metin') {
      const ic = ham.slice(1, -1);
      this.metindeki(ic.replace(/''/g, "'"), t, ic.includes("''") || b.sabit ? { kaynak: METINDE, taban: 0, sabit: [bas, son] } : { kaynak: METINDE, taban: bas + 1 });
      return;
    }
    const l = new Acilimlar([{ tur: 'ifade', ifade: ham, ham }], this.tanimlar, (x) => this.modelde.has(x), (x) => this.sayisal.get(x) === false).bul(0);
    if (l.tur === 'secen') for (const x of l.l!) if (!x.includes('\uE000')) this.metindeki(x, t, { kaynak: METINDE, taban: 0, sabit: [bas, son] });
  }
  /** Her metin ifade değildir: bilinen bir fonksiyon ya da set içermeli */
  private metindeki(x: string, t: Toplam, b: Baglam) {
    for (const [on, son] of [['', ''], ...SARMALAR]) {
      if (on && !/[<{]/.test(x)) return;
      try {
        const k = ayristir(ac(on + x + son, this.tanimlar).metin);
        if (!on && !icerir(k, (y) => y.k === 'kumeli' || (y.k === 'fn' && fnBilinir(y.ad)))) return;
      } catch {
        continue;
      }
      this.isle(on + x + son, t, { ...b, taban: b.taban - on.length, sarma: on ? true : undefined }, true);
      return;
    }
  }

  setArama(x: string, t: Toplam, b: Baglam) {
    this.isle(x, t, b, true);
  }
  aciktaMi = (v: string) => this.acikta.has(v);
  degiskenAdi(d: Dugum): string | undefined {
    if (d.k !== 'alan') return undefined;
    if (/^\$[1-9]$/.test(d.ad)) return d.ad;
    return d.q === 'ad' && !this.modelde.has(d.ad) ? this.adlar.get(d.ad.toLowerCase()) : undefined;
  }
}

/** Ayrıştırılmış tek metnin ağacını gezer */
export class Gezgin {
  constructor(
    private readonly a: Acilmis,
    private readonly t: Toplam,
    private readonly b: Baglam,
    private readonly c: Cikarici,
  ) {}

  private parca(i: number): Parca | undefined {
    return this.a.parcalar.find((p) => p.s <= i && i < p.e);
  }
  /** Düğüm bütünüyle bu değişkenin tanımından geliyor */
  degiskende(d: { s: number; e: number }): string | undefined {
    const p = this.a.parcalar.find((p) => p.degisken !== undefined && p.e > p.s && p.s <= d.s && p.e >= d.e);
    return p?.degisken;
  }
  /** İfade metnindeki yeri */
  yer(d: { s: number; e: number }): [number, number] {
    if (this.b.sabit) return this.b.sabit;
    const s = this.parca(d.s);
    const e = this.parca(Math.max(d.s, d.e - 1));
    const duz = (p: Parca) => p.degisken === undefined && p.oe - p.os === p.e - p.s;
    return [this.b.taban + (!s ? 0 : duz(s) ? s.os + d.s - s.s : s.os), this.b.taban + (!e ? this.a.ozgun.length : duz(e) ? e.os + d.e - e.s : e.oe)];
  }
  private yazi(d: { s: number; e: number }): string {
    return sade(ozgunYazim(this.a, d.s, d.e) ?? goster(this.a.metin.slice(d.s, d.e), this.a.yt));
  }
  /** Düğümün içinde geçen değişkenler ve $(=…) açılımları */
  private acilan(d: { s: number; e: number }): { degisken: string[]; acilim: boolean } {
    const l = this.a.parcalar.filter((p) => p.s < d.e && p.e > d.s && p.e > p.s);
    return { degisken: l.flatMap((p) => p.degisken ?? []), acilim: l.some((p) => p.degisken === undefined && this.a.metin[p.s] === '\uE000') };
  }

  gez(d: Dugum, ust: string[], sarma = false, saran?: FnSatiri) {
    const { gozcu } = this.c;
    if (!gozcu || sarma) return this.gezic(d, ust, sarma, saran);
    const n = this.t.f.length;
    const kendi = this.gezic(d, ust, sarma, saran);
    gozcu(d, this.a, this, kendi ?? (d.k === 'fn' ? saran : this.t.f[n] ?? saran));
  }
  private gezic(d: Dugum, ust: string[], sarma: boolean, saran?: FnSatiri): FnSatiri | undefined {
    if (d.k === 'alan') {
      const v = this.c.degiskenAdi(d);
      if (v === undefined) this.t.alan.add(d.ad);
      else if (v[0] !== '$') this.t.degisken.add(v);
    }
    let kendi: FnSatiri | undefined;
    if (d.k === 'kumeli') kendi = this.kumeli(d.kume, d, ust);
    if (d.k === 'fn') {
      if (sarma) {
        if (d.kume) {
          const k = { k: 'kumeli' as const, kume: d.kume, s: d.kume.s, e: d.kume.e, x: { k: 'bos' as const, s: d.kume.e, e: d.kume.e } };
          kendi = this.kumeli(d.kume, k, ust);
          this.c.gozcu?.(k, this.a, this, kendi);
        }
        d.a.slice(0, -1).forEach((x) => this.gez(x, ust));
        return undefined;
      }
      this.t.fnler.add(ad(d));
      const v = this.degiskende(d);
      if (v === undefined || this.c.aciktaMi(v)) {
        // set içindeki aramanın fonksiyonları kendisinden sonra gelsin
        const n = this.t.f.length;
        this.t.f.splice(n, 0, (kendi = this.satir(d, ust)));
      }
      else this.kumeGez(d.kume);
      d.a.forEach((x) => this.gez(x, [...ust, ad(d)], false, kendi ?? saran));
      return kendi;
    }
    cocuklar(d).forEach((x) => this.gez(x, ust, false, saran));
    return kendi;
  }

  private kumeli(k: Kume, d: { s: number; e: number }, ust: string[]): FnSatiri | undefined {
    const v = this.degiskende(k);
    if (v !== undefined && !this.c.aciktaMi(v)) return void this.kumeGez(k);
    const [bas, son] = this.yer({ s: Math.max(d.s, 0), e: d.e });
    const x: FnSatiri = { fn: DIS_SET, tur: DIS_SET, kaynak: this.b.kaynak, derin: ust.length + 1, dis: dolu(tekil(ust)), ...this.set(k), bas: Math.max(0, bas), son, yazim: ozetle(this.yazi(k)) };
    this.t.f.push(x);
    return x;
  }

  private satir(d: Fn, ust: string[]): FnSatiri {
    // yapı sorgusunda satırın kendisi değil sırası gerekir; set içindeki aramalar yine gezilir
    if (this.c.gozcu) {
      this.kumeGez(d.kume);
      return { fn: '', tur: '', kaynak: '', derin: 0, bas: 0, son: 0, yazim: 0 };
    }
    const ic = new Set<string>();
    const alan = new Set<string>();
    const degisken = new Set<string>();
    const gez = (x: Dugum) => {
      if (x.k === 'fn') ic.add(ad(x));
      if (x.k === 'alan') {
        const v = this.c.degiskenAdi(x);
        if (v === undefined) alan.add(x.ad);
        else degisken.add(v);
      }
      cocuklar(x).forEach(gez);
    };
    d.a.forEach(gez);
    d.a.forEach((x) => this.acilan(x).degisken.forEach((v) => degisken.add(v)));
    const nit = [d.distinct && 'distinct', d.nodistinct && 'nodistinct', d.all && 'all', d.total && (d.total === true ? 'total' : 'total <alan>')].filter((x): x is string => !!x);
    if (Array.isArray(d.total)) d.total.forEach((x) => !x.includes('\uE000') && this.t.alan.add(x));
    const [bas, son] = this.yer(d);
    return {
      fn: ad(d), tur: fnTuru(d.ad), kaynak: this.b.kaynak, derin: ust.length + 1, bas, son, yazim: ozetle(yaz(d, { yt: this.a.yt, bicim: 'norm' })),
      p: dolu(d.a.map((x): [string, string] => [this.yazi(x) || '(boş)', this.parametreTuru(x)])), nit: dolu(nit),
      dis: dolu(tekil(ust)), ic: dolu([...ic]), alan: dolu([...alan]), degisken: dolu([...degisken]), ...(d.kume && this.set(d.kume)),
    };
  }

  private parametreTuru(x: Dugum): string {
    if (x.k === 'bos') return 'boş';
    if (this.c.degiskenAdi(x) !== undefined) return 'değişken';
    const v = this.a.parcalar.find((p) => p.degisken !== undefined && p.s <= x.s && p.e >= x.e);
    if (v && !(x.s > v.s || x.e < v.e)) return 'değişken';
    switch (x.k) {
      case 'yt': return this.a.yt[x.i]?.tur === 'ifade' ? '$(=…) açılımı' : 'değişken';
      case 'sayi': return 'sayı';
      case 'metin': return this.acilan(x).degisken.length || this.acilan(x).acilim ? 'metin ($ açılımlı)' : 'metin';
      case 'alan': return 'alan';
      case 'fn': case 'kumeli': return 'fonksiyon';
      case 'tek': return x.op === 'not' ? 'koşul' : x.x.k === 'sayi' ? 'sayı' : 'işlem';
      case 'iki': return KARSILASTIRMA.has(x.op) ? 'koşul' : x.op === '&' ? 'metin birleştirme' : 'işlem';
      default: return 'liste';
    }
  }

  // ---------- set analysis ----------
  private set(k: Kume): Pick<FnSatiri, 'set' | 'k'> {
    const d = k.terimler.flatMap((t) => t.d);
    return {
      set: {
        kume: k.terimler.length, op: dolu(tekil(k.terimler.slice(1).map((t) => KUME_OP[t.op ?? '+']))), kosul: d.length, kaldir: d.filter(kaldirir).length,
        kimlik: tekil(k.terimler.map((t) => (t.kimlik === undefined ? 'yazılmamış ($ sayılır)' : t.kimlik === '$' ? '$ geçerli seçim' : t.kimlik === '1' ? '1 bütün veri' : goster(t.kimlik, this.a.yt)))),
      },
      k: dolu(this.kosullar(k)),
    };
  }
  /** Satırı başka yerde sayılan set'in alanları ve içindeki aramalar yine gezilir */
  private kumeGez(k?: Kume) {
    if (k) this.kosullar(k);
  }
  private kosullar(k: Kume, ic?: true): KosulSatiri[] {
    return k.terimler.flatMap((t) => t.d.flatMap((d) => {
      const v = this.degiskende(d);
      const [bas, son] = this.yer(d);
      const alan = d.alanYt !== undefined ? goster(`\uE000${d.alanYt}\uE001`, this.a.yt) : d.alan;
      if (d.alanYt === undefined) this.t.alan.add(d.alan);
      const o = d.ogeler.map((x) => this.oge(x, v));
      const kalan = kaldirir(d);
      return [
        {
          alan, op: tersiMi(d) ? '= -{…} bunların dışındakiler' : OP_AD[d.op] ?? d.op, bas, son, ic, degisken: v !== undefined && this.c.aciktaMi(v) ? undefined : v,
          tur: kalan ? 'Seçim kaldırma' : d.alanYt !== undefined || o.some((x) => x.dinamik) ? 'Dinamik' : 'Statik',
          dtur: tekil(o.flatMap((x) => x.tur)), yazim: tekil(o.map((x) => x.yazim)), deger: o.map((x) => x.deger),
        },
        ...d.ogeler.flatMap((x) => (x.t === 'pe' && x.kume ? this.kosullar(x.kume, true) : [])),
      ];
    }));
  }
  private oge(x: KumeOge, kosulDegiskeni?: string): { tur: string[]; yazim: string; deger: string; dinamik: boolean } {
    const deger = this.c.gozcu ? '' : this.yazi(x);
    if (x.t === 'pe') {
      if (x.alan) this.t.alan.add(x.alan);
      return { tur: [x.fn === 'p' ? 'P() olası değerler' : 'E() dışlananlar'], yazim: 'süslü parantezsiz', deger, dinamik: true };
    }
    if (x.t === 'alan') {
      this.t.alan.add(x.ad);
      return { tur: [x.durum ? 'başka durumdaki seçim' : 'başka alanın seçimi'], yazim: 'süslü parantezsiz', deger, dinamik: true };
    }
    const { degisken, acilim } = this.acilan(x);
    // koşulun tamamı değişkendense değerin türü tanımdaki yazımına göredir
    const dv = (kosulDegiskeni === undefined && degisken.length > 0) || (x.t === 'yt' && this.a.yt[x.i]?.tur !== 'ifade');
    const da = acilim || (x.t === 'yt' && this.a.yt[x.i]?.tur === 'ifade') || (x.t === 'deger' && kosulDegiskeni !== undefined && x.v.includes('\uE000'));
    // tanımdaki $1, değişken çağrılınca dolar
    const parametre = x.t === 'deger' && /\$[1-9]/.test(x.v);
    const ek = [...(parametre ? ['değişken parametresi ($1)'] : []), ...(da ? ['$(=…) açılımı'] : []), ...(dv ? ['değişken'] : [])];
    if (x.t === 'yt') return { tur: ek, yazim: x.liste ? 'tırnaksız' : 'süslü parantezsiz', deger, dinamik: true };
    const yazim = { metin: "'tek tırnak'", cift: '"çift tırnak"', koseli: '[köşeli]', ciplak: 'tırnaksız' }[x.q];
    const arama = x.q !== 'metin';
    const tur: string[] = [];
    if (arama && /^\s*=/.test(x.v)) {
      tur.push('hesaplamalı arama');
      // değişkenden gelen arama, değişkenin tanımında sayılır
      const dt = this.degiskende(x);
      if (dt === undefined || this.c.aciktaMi(dt)) {
        const ham = ozgunYazim(this.a, x.s, x.e);
        const es = ham?.indexOf('=') ?? -1;
        if (ham && es >= 0) this.c.setArama(ham.slice(es + 1, x.q === 'ciplak' ? undefined : -1), this.t, { kaynak: SETTE, taban: this.yer(x)[0] + es + 1, sabit: this.b.sabit });
      }
    } else if (arama && /^\s*[<>]/.test(x.v)) tur.push('aralık araması');
    else if (arama && /[*?]/.test(x.v)) tur.push('joker arama');
    else if (!ek.length || x.v.replace(/\uE000\d+\uE001|\$[1-9]/g, '').trim()) {
      if (!ek.length || !dv) tur.push(SAYI.test(x.v) ? 'sayı' : 'metin');
    }
    return { tur: [...tur, ...ek], yazim, deger, dinamik: !!ek.length || tur[0] === 'hesaplamalı arama' };
  }
}
const kaldirir = (d: { op: string; ogeler: KumeOge[] }) => d.op === '=' && !d.ogeler.length;
const ad = (d: Fn) => fnYazimi(d.ad) ?? d.ozgunAd;

/** App'in bütün ifadelerindeki fonksiyon kullanımları ve set koşulları. Değişken ve ana öğe, tanımında bir kez sayılır */
export function kullanimCikar(ic: AppIcerik, c: { ifadeler: IfadeOzet[]; nesneler: Pick<NesneOzet, 'id' | 'baslik'>[]; bulgular: Bulgu[] }): AppKullanimi {
  const baglam: KullanimBaglami = { degiskenler: ic.degiskenler.map((d) => [d.ad, d.tanim]), alanlar: ic.model?.alanlar.map((a) => (a.sayisal === undefined ? [a.ad] : [a.ad, a.sayisal])) ?? [], acikta: [] };
  const cik = new Cikarici(baglam);
  const basliklar = new Map(c.nesneler.map((n) => [n.id, n.baslik]));
  const nesneler: AppKullanimi['nesneler'] = [];
  const nesneNo = new Map<string, number>();
  const nesne = (id: string, tip: string, baslik: string, sayfa?: string, grup?: true) => {
    let no = nesneNo.get(id);
    if (no === undefined) nesneNo.set(id, (no = nesneler.push({ id, tip, baslik: basliklar.get(id) ?? baslik, sayfa, grup }) - 1));
    return no;
  };
  const kuralBul = (m: Map<unknown, Set<string>>, k: unknown, kural: string) => m.set(k, (m.get(k) ?? new Set()).add(kural));
  /** ifade sırası, "k:ana öğe adı" ya da "v:değişken" → bulunan kurallar */
  const kurallar = new Map<unknown, Set<string>>();
  for (const b of c.bulgular) {
    if (b.ifade === undefined) continue;
    kuralBul(kurallar, b.ifade, b.kural);
    const i = c.ifadeler[b.ifade];
    if (i.kutuphane) kuralBul(kurallar, `${i.yer === 'Boyut' ? 'b' : 'o'}:${i.kutuphane}`, b.kural);
    if (b.degisken) kuralBul(kurallar, `v:${b.degisken}`, b.kural);
    if (i.nesneId.startsWith('degisken:')) kuralBul(kurallar, `v:${i.etiket}`, b.kural);
    if (/^(olcu|boyut):/.test(i.nesneId)) kuralBul(kurallar, `${i.nesneId.startsWith('olcu') ? 'o' : 'b'}:${i.etiket}`, b.kural);
  }

  /** değişken → tanımında geçen değişkenler, hepsi */
  const giren = new Map<string, string[]>();
  const kapanis = (l: Iterable<string>): string[] => {
    const out = new Set<string>();
    const ekle = (v: string) => {
      if (out.has(v)) return;
      out.add(v);
      (giren.get(v) ?? []).forEach(ekle);
    };
    for (const v of l) ekle(v);
    return [...out];
  };
  const kullanilan = new Set(c.ifadeler.filter((i) => !i.nesneId.startsWith('degisken:')).flatMap((i) => i.dayandigi ?? []));
  const tanimlar = ic.degiskenler.filter((d) => !d.sistem && d.tanim.trim()).map((d) => ({ d, t: cik.tanim(d) }));
  for (const { d, t } of tanimlar) giren.set(d.ad, t ? [...t.degisken] : ac(d.tanim, new Map(ic.degiskenler.map((x) => [x.ad, x.tanim]))).degiskenler);
  const fnleri = new Map(tanimlar.map(({ d, t }) => [d.ad, t?.fnler]));

  const ifadeler: (IfadeKullanimi & { /** kendisi bir tanımsa anahtarı */ oge?: string })[] = [];
  const ekle = (x: Pick<IfadeKullanimi, 'nesne' | 'yer' | 'konum' | 'metin' | 'duz'> & { durum?: string; kural?: Set<string>; oge?: string }, t: Toplam) => {
    const degisken = kapanis(t.degisken);
    degisken.forEach((v) => fnleri.get(v)?.forEach((y) => t.fnler.add(y)));
    if (!t.f.length) t.f.push({ fn: FN_YOK, tur: FN_YOK, kaynak: DUZ, derin: 0, alan: dolu([...t.alan]), degisken: dolu([...t.degisken]), bas: 0, son: x.metin.length, yazim: ozetle(x.metin.replace(/\s+/g, '')) });
    ifadeler.push({ ...x, durum: x.durum ?? (t.kismi && !(x.yer === 'Boyut' && !x.metin.trimStart().startsWith('=')) ? KISMI : TAM), kural: x.kural && [...x.kural], alan: dolu([...t.alan]), degisken: dolu(degisken), fnler: dolu([...t.fnler]), f: t.f });
  };

  const ham = new Map(ic.nesneler.map((n) => [n.id, n]));
  const anaOlcu = new Map(ic.anaOlculer.map((o) => [o.ad, o]));
  const anaBoyut = new Map(ic.anaBoyutlar.map((b) => [b.ad, b]));
  const tanimdan = (i: { yer: Yer; kutuphane?: string }) => i.kutuphane !== undefined && ((i.yer === 'Ölçü' && anaOlcu.has(i.kutuphane)) || (i.yer === 'Boyut' && anaBoyut.has(i.kutuphane)));
  const durumlar = new Map<string, string>();
  const durum = (i: IfadeOzet) => (i.cozulemedi ? OKUNAMADI : i.dinamik ? DINAMIK : undefined);
  /** tanım → kullanan ifade sayısı ve nesneler */
  const cagiran = new Map<string, { n: number; nesneler: Set<number> }>();
  const cagir = (k: string, no?: number, n = 1) => {
    const x = cagiran.get(k) ?? { n: 0, nesneler: new Set<number>() };
    x.n += n;
    if (no !== undefined) x.nesneler.add(no);
    cagiran.set(k, x);
  };
  const ogeAnahtari = (i: { yer: Yer; kutuphane?: string }) => `${i.yer === 'Boyut' ? 'b' : 'o'}:${i.kutuphane}`;
  c.ifadeler.forEach((i, n) => {
    const h = ham.get(i.nesneId);
    if (i.nesneId.startsWith('degisken:')) return durum(i) && durumlar.set(`v:${i.etiket}`, durum(i)!);
    if (/^(olcu|boyut):/.test(i.nesneId)) return durum(i) && durumlar.set(`${i.nesneId.startsWith('olcu') ? 'o' : 'b'}:${i.etiket}`, durum(i)!);
    const no = nesne(i.nesneId, h?.tip ?? (i.nesneId.startsWith('yerimi:') ? 'yer imi' : 'nesne'), h?.baslik ?? i.nesneId, h?.sayfa ?? (i.nesneId.startsWith('yerimi:') ? 'Yer imleri' : undefined), h && !h.grup ? undefined : true);
    for (const v of kapanis(i.dayandigi ?? [])) cagir(`v:${v}`, no);
    if (tanimdan(i)) {
      if (durum(i)) durumlar.set(ogeAnahtari(i), durum(i)!);
      return cagir(ogeAnahtari(i), no);
    }
    const metin = yorumsuz(i.metin);
    const t = cik.ifade(metin);
    i.dayandigi?.forEach((v) => t.degisken.add(v));
    ekle({ nesne: no, yer: i.yer, konum: i.konum ?? i.etiket, metin, durum: durum(i), kural: kurallar.get(n) }, t);
  });
  // ifade olmayan boyutlar: düz alan adları
  const duzAlan = (a: string) => a.trim() && !a.trimStart().startsWith('=') && !a.includes('$(');
  const alanSatiri = (a: string): Toplam => ({ f: [], fnler: new Set(), alan: new Set([a.trim().replace(/^\[(.*)\]$/, '$1')]), degisken: new Set() });
  for (const n of ic.nesneler) n.boyutlar.forEach((b, x) => {
    const no = nesne(n.id, n.tip, n.baslik, n.sayfa, n.grup && true);
    if (b.kutuphane !== undefined && anaBoyut.has(b.kutuphane)) return b.alanlar.every(duzAlan) ? cagir(`b:${b.kutuphane}`, no) : undefined;
    for (const a of b.alanlar) if (duzAlan(a)) ekle({ nesne: no, yer: 'Boyut', konum: `Boyut ${x + 1}: ${b.etiket ?? a}`, metin: a, duz: true }, alanSatiri(a));
  });
  for (const o of ic.anaOlculer) {
    const metin = yorumsuz(o.ifade);
    if (metin.trim()) ekle({ nesne: nesne(`olcu:${o.id}`, 'ana ölçü', o.ad, 'Ana ölçüler', true), yer: 'Ana ölçü tanımı', konum: o.ad, metin, durum: durumlar.get(`o:${o.ad}`), kural: kurallar.get(`o:${o.ad}`), oge: `o:${o.ad}` }, cik.ifade(metin));
  }
  for (const b of ic.anaBoyutlar) for (const a of b.alanlar) {
    const metin = yorumsuz(a);
    if (metin.trim()) ekle({ nesne: nesne(`boyut:${b.id}`, 'ana boyut', b.ad, 'Ana boyutlar', true), yer: 'Ana boyut tanımı', konum: b.ad, metin, durum: durumlar.get(`b:${b.ad}`), kural: kurallar.get(`b:${b.ad}`), oge: `b:${b.ad}`, ...(duzAlan(a) && { duz: true }) }, duzAlan(a) ? alanSatiri(a) : cik.ifade(metin));
  }
  for (const { d, t } of tanimlar) {
    // düz metin ya da sayı tutan değişkende aranacak ifade yoktur
    const metin = yorumsuz(d.tanim);
    const fnVar = [...metin.matchAll(/([\p{L}_][\p{L}\p{N}_#]*)\s*\(/gu)].some((m) => fnBilinir(m[1].toLowerCase()));
    if (!t && (!fnVar || kullanilan.has(d.ad))) continue;
    if (t && !t.f.length && !t.alan.size && !t.degisken.size) continue;
    ekle({ nesne: nesne(`degisken:${d.ad}`, 'değişken', d.ad, 'Değişkenler', true), yer: 'Değişken tanımı', konum: d.ad, metin, durum: durumlar.get(`v:${d.ad}`) ?? (t ? undefined : OKUNAMADI), kural: kurallar.get(`v:${d.ad}`), oge: `v:${d.ad}` }, t ?? { f: [], fnler: new Set(), alan: new Set(), degisken: new Set() });
  }
  return {
    baglam: { ...baglam, acikta: [...cik.acikta] },
    nesneler,
    ifadeler: ifadeler.sort((a, b) => a.nesne - b.nesne).map(({ oge, ...x }) => {
      if (oge === undefined) return x;
      const y = cagiran.get(oge);
      return { ...x, cagiran: y?.n ?? 0, nesneler: y?.nesneler.size ? [...y.nesneler] : undefined };
    }),
  };
}
