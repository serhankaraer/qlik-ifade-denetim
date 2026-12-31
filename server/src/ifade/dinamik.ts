import { ac, type Acilmis, type DegiskenTanimlari, type YerTutucu } from './ac';
import { ayristir, type Dugum, type Kume } from './ayristir';
import { YT_BAS, YT_DESEN, YT_SON } from './sozcuk';

/** Metin seçen açılımlarda en çok kaç olası ifade denetlenir */
export const EN_COK_METIN = 20;

/** deger: tek bir değer hesaplar · secen: olası metinleri belli · ureten: metni birleştirerek ya da alandan üretir */
export type AcilimTuru = 'deger' | 'secen' | 'ureten';
interface Metinler {
  l: string[];
  /** toplam sayı; l en çok EN_COK_METIN + 1 tanedir */
  n: number;
}
export interface Acilim extends Partial<Metinler> {
  tur: AcilimTuru;
}

const birlestir = (x: (Metinler | undefined)[]): Metinler | undefined => {
  if (!x.every((y): y is Metinler => !!y)) return undefined;
  const hepsi = x.flatMap((y) => y.l);
  const l = [...new Set(hepsi)];
  return { l: l.slice(0, EN_COK_METIN + 1), n: x.reduce((t, y) => t + y.n, 0) - (hepsi.length - l.length) };
};
const carp = (a: Metinler, b: Metinler): Metinler => ({ l: a.l.flatMap((x) => b.l.map((y) => x + y)).slice(0, EN_COK_METIN + 1), n: a.n * b.n });

/** Yer tutucuların türünü ve olası metinlerini bulur; içteki yer tutucular ifadenin listesine eklenir */
export class Acilimlar {
  private readonly bilinen = new Map<number, Acilim>();
  constructor(
    private readonly yt: YerTutucu[],
    private readonly tanimlar: DegiskenTanimlari,
    /** çıplak yazılan ad bir model alanı mı */
    private readonly alanMi: (ad: string) => boolean,
    /** değerleri metin olan alan */
    private readonly metinAlani: (ad: string) => boolean,
  ) {}
  /** açılımların içinde kullanılan değişkenler */
  readonly degiskenler = new Set<string>();
  /** $(vOlcu_$(vSecim)) yazımının ürettiği ama tanımı olmayan adlar */
  readonly eksik = new Set<string>();

  bul(no: number, derin = 0): Acilim {
    const b = this.bilinen.get(no);
    if (b) return b;
    // kendini çağıran tanımda sonsuza girmez
    this.bilinen.set(no, { tur: 'ureten' });
    const r = derin > 12 ? { tur: 'ureten' as const } : this.hesapla(this.yt[no], derin);
    this.bilinen.set(no, r);
    return r;
  }

  private hesapla(y: YerTutucu | undefined, derin: number): Acilim {
    if (!y || y.tur === 'bilinmeyen') return { tur: 'deger' };
    if (y.tur === 'bos') return { tur: 'secen', l: [''], n: 1 };
    if (y.tur === 'adli') {
      const adlar = this.metindeki(y.ad!, derin);
      if (!adlar || adlar.l.some((ad) => ad.includes(YT_BAS))) return { tur: 'ureten' };
      const var_ = adlar.l.filter((ad) => this.tanim(ad) !== undefined);
      if (var_.length) adlar.l.filter((ad) => !var_.includes(ad)).forEach((ad) => this.eksik.add(ad));
      const m = var_.length ? birlestir(var_.map((ad) => this.metindeki(this.ekle(`$(${ad}${y.arg === undefined ? '' : `(${y.arg})`})`), derin))) : undefined;
      return m ? { tur: 'secen', l: m.l, n: m.n * Math.max(1, adlar.n / adlar.l.length) } : { tur: 'ureten' };
    }
    let k: Dugum;
    try {
      k = ayristir(this.ekle(y.ifade ?? ''));
    } catch {
      return { tur: 'ureten' };
    }
    const m = this.metinler(k, derin);
    if (m) return { tur: 'secen', ...m };
    return { tur: this.uretir(k) ? 'ureten' : 'deger' };
  }

  tanim(ad: string): string | undefined {
    if (this.tanimlar.has(ad)) return ad;
    return [...this.tanimlar.keys()].find((k) => k.toLowerCase() === ad.toLowerCase());
  }

  /** Metni açar, içindeki yer tutucuları ortak listeye taşır */
  private ekle(x: string): string {
    const a: Acilmis = ac(x, this.tanimlar);
    a.degiskenler.forEach((v) => this.degiskenler.add(v));
    const taban = this.yt.length;
    const kaydir = (m: string) => m.replace(YT_DESEN, (_, n) => `${YT_BAS}${Number(n) + taban}${YT_SON}`);
    this.yt.push(...a.yt.map((y) => (y.tur === 'adli' ? { ...y, ad: kaydir(y.ad!) } : y)));
    return kaydir(a.metin);
  }

  /** Metindeki yer tutucular için olası bütün yazımlar; biri değer hesaplıyorsa yer tutucu olarak kalır */
  private metindeki(x: string, derin: number): Metinler | undefined {
    let r: Metinler = { l: [''], n: 1 };
    let i = 0;
    for (const m of x.matchAll(YT_DESEN)) {
      const a = this.bul(Number(m[1]), derin + 1);
      if (a.tur === 'ureten') return undefined;
      r = carp(carp(r, { l: [x.slice(i, m.index)], n: 1 }), a.tur === 'secen' ? { l: a.l!, n: a.n! } : { l: [m[0]], n: 1 });
      i = m.index! + m[0].length;
    }
    return carp(r, { l: [x.slice(i)], n: 1 });
  }

  /** Sonucu yalnız yazılı metinlerden gelen ifadenin olası sonuçları */
  private metinler(d: Dugum, derin: number): Metinler | undefined {
    const bos: Metinler = { l: [''], n: 1 };
    switch (d.k) {
      case 'metin':
        return this.metindeki(d.v, derin);
      case 'sayi':
        return { l: [d.ham], n: 1 };
      case 'bos':
        return bos;
      case 'yt': {
        const a = this.bul(d.i, derin + 1);
        return a.tur === 'secen' ? { l: a.l!, n: a.n! } : undefined;
      }
      case 'alan': {
        // $(=vFormul), $(vFormul) ile aynıdır
        const v = d.q === 'ad' && !this.alanMi(d.ad) ? this.tanim(d.ad) : undefined;
        return v !== undefined && this.tanimlar.get(v)!.trim() && derin < 12 ? this.metindeki(this.ekle(`$(${v})`), derin + 1) : undefined;
      }
      case 'iki': {
        if (d.op !== '&') return undefined;
        // değişkenle birleştirilen metin: değişkenin değeri kullanımda değişebilir
        if (d.l.k === 'alan' || d.r.k === 'alan') return undefined;
        const [a, b] = [this.metinler(d.l, derin), this.metinler(d.r, derin)];
        return a && b && carp(a, b);
      }
      case 'fn': {
        if (d.kume) return undefined;
        if (d.ad === 'if') return birlestir([d.a[1], d.a[2]].map((x) => (x ? this.metinler(x, derin) : bos)));
        if (d.ad === 'pick') return birlestir(d.a.slice(1).map((x) => this.metinler(x, derin)));
        if (d.ad === 'alt' || d.ad === 'coalesce') return birlestir(d.a.map((x) => this.metinler(x, derin)));
        if (d.ad === 'null') return bos;
        if (d.ad === 'chr' && d.a[0]?.k === 'sayi') return { l: [String.fromCharCode(d.a[0].v)], n: 1 };
        return undefined;
      }
      default:
        return undefined;
    }
  }

  /** Sonuç, metin parçaları birleştirilerek kuruluyor; tırnak içinde tek değer ('$(=…)' gibi) sayılmaz */
  private uretir(d: Dugum): boolean {
    if (d.k === 'fn' && ['if', 'alt', 'coalesce', 'pick'].includes(d.ad)) return d.a.slice(d.ad === 'if' || d.ad === 'pick' ? 1 : 0).some((x) => x.k === 'metin' ? /[\p{L}(<{[]/u.test(x.v) : this.uretir(x));
    if (d.k === 'yt') return this.bul(d.i).tur === 'ureten';
    // formülün kendisi bir alanda duruyor: $(=Only(KpiFormul))
    if (d.k === 'fn' && ['only', 'minstring', 'maxstring', 'firstsortedvalue', 'concat'].includes(d.ad) && d.a[0]?.k === 'alan' && this.metinAlani(d.a[0].ad) && (d.ad !== 'concat' || (d.a[1]?.k === 'metin' && /[-+*/]/.test(d.a[1].v)))) return true;
    if (d.k === 'fn' && d.ad === 'concat') return !!d.a[0] && this.uretir(d.a[0]);
    if (d.k !== 'iki' || d.op !== '&') return false;
    const parca = (x: Dugum): Dugum[] => (x.k === 'iki' && x.op === '&' ? [...parca(x.l), ...parca(x.r)] : [x]);
    const p = parca(d);
    const tirnak = p.some((x) => (x.k === 'metin' && x.v.includes("'")) || (x.k === 'fn' && x.ad === 'chr' && x.a[0]?.k === 'sayi' && x.a[0].v === 39));
    return p.some((x) => (x.k === 'metin' ? /[\p{L}(<{[]/u.test(x.v) : x.k === 'alan' && !tirnak) || (x.k === 'yt' && this.bul(x.i).tur === 'ureten'));
  }
}

/** Sonucu değer listesine değil ifadenin kendisine giren yer tutucular: ölçünün yerinde, set'in ya da set içindeki filtrenin yerinde */
export function ifadeYerindekiler(kok: Dugum): Map<number, 'ifade' | 'filtre'> {
  const out = new Map<number, 'ifade' | 'filtre'>();
  const metin = (x?: string) => {
    for (const m of (x ?? '').matchAll(YT_DESEN)) out.set(Number(m[1]), 'ifade');
  };
  const kume = (k?: Kume) => {
    for (const t of k?.terimler ?? []) {
      metin(t.kimlik);
      for (const d of t.d) {
        if (d.alanYt !== undefined && !d.op) out.set(d.alanYt, 'filtre');
        for (const o of d.ogeler) {
          if (o.t === 'pe') kume(o.kume);
          // Yil=$(vYillar): süslü parantez de açılımdan gelir
          if (o.t === 'yt' && !o.liste) out.set(o.i, 'filtre');
        }
      }
    }
  };
  const gez = (x: Dugum): void => {
    if (x.k === 'yt') out.set(x.i, 'ifade');
    if (x.k === 'kumeli' || x.k === 'fn') kume(x.kume);
    if (x.k === 'fn' || x.k === 'liste') x.a.forEach(gez);
    if (x.k === 'iki') [x.l, x.r].forEach(gez);
    if (x.k === 'tek' || x.k === 'kumeli') gez(x.x);
  };
  gez(kok);
  return out;
}

export interface OlasiMetinler {
  /** açılmış metnin olası yazımları, en çok EN_COK_METIN */
  l: string[];
  n: number;
}
/** Seçilen yer tutucuların yerine olası metinleri koyar; aynı yer tutucu iki kez geçmez */
export function yerineKoy(x: string, a: Map<number, Acilim>): OlasiMetinler {
  let r: Metinler = { l: [''], n: 1 };
  let i = 0;
  for (const m of x.matchAll(YT_DESEN)) {
    const s = a.get(Number(m[1]));
    if (!s?.l) continue;
    r = carp(carp(r, { l: [x.slice(i, m.index)], n: 1 }), { l: s.l, n: s.n! });
    i = m.index! + m[0].length;
  }
  r = carp(r, { l: [x.slice(i)], n: 1 });
  return { l: [...new Set(r.l)].slice(0, EN_COK_METIN), n: Math.round(r.n) };
}
