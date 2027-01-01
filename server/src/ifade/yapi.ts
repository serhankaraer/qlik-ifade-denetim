import { globUyar, Eslestirici, gerekenFonksiyonlar, type Metin } from './kalip-esle';
import { sadeAd, sorguOku, YER_ALANLARI, type Kalip, type Sorgu } from './kalip';
import { Cikarici, type FnSatiri, type IfadeKullanimi, type KullanimBaglami } from './kullanim';

/** Sorgunun bir ifadede bulduğu: fonksiyon satırı → ifadedeki yeri ve boşluğa (??) gelen değerler */
export interface Bulunan {
  bas: number;
  son: number;
  delik?: string[];
}
/** hepsi: sorguda aranan kalıp yok (yalnız app:, yer: ya da DEĞİL), ifadenin bütün satırları uyar */
export type IfadeSonucu = Map<number, Bulunan> | 'hepsi' | undefined;

const yerler = (s: Sorgu, d = true): { x: Kalip; olumlu: boolean }[] => (s.k === 'kalip' ? [{ x: s.x, olumlu: d }] : s.k === 'yer' ? [] : s.k === 'degil' ? yerler(s.x, !d) : s.l.flatMap((x) => yerler(x, d)));
const delikli = (x: unknown): boolean => !!x && typeof x === 'object' && ((x as { k?: string }).k === 'delik' || (x as { t?: string }).t === 'delik' || (x as { alan?: string }).alan === '??' || Object.values(x).some(delikli));

/** Kalıbın ifadede bulunduğu yerler. Bütünüyle bir değişkenden gelen parça değişkenin tanımında sayılır, burada yalnız varlığı bilinir */
interface Bulgu {
  satir: Map<FnSatiri | undefined, Bulunan>;
  /** değişken → ifadede yazıldığı yer */
  degisken: Map<string, { satir?: FnSatiri; b: Bulunan }>;
}
interface Sonuc {
  var: boolean;
  satir?: Bulgu['satir'];
  degisken?: Bulgu['degisken'];
}

export class YapiSorgusu {
  readonly sorgu: Sorgu;
  readonly delikVar: boolean;
  private readonly kaliplar: { x: Kalip; gereken: string[][] }[];
  private readonly no = new Map<Kalip, number>();

  constructor(metin: string) {
    this.sorgu = sorguOku(metin);
    this.kaliplar = yerler(this.sorgu).map(({ x }, i) => (this.no.set(x, i), { x, gereken: gerekenFonksiyonlar({ k: 'kalip', x }) }));
    this.delikVar = delikli(this.sorgu);
  }

  /** İfadeler ayrıştırılmadan elenir. fnVar: gruptaki fonksiyonlardan biri ifadede var mı */
  olabilir(yer: (alan: string, v: string) => boolean, fnVar: (l: string[]) => boolean): boolean {
    const f = (s: Sorgu): boolean | undefined => {
      if (s.k === 'yer') return yer(YER_ALANLARI[s.alan], s.v);
      if (s.k === 'kalip') return this.kaliplar[this.no.get(s.x)!].gereken.every(fnVar) ? undefined : false;
      if (s.k === 'degil') {
        const x = f(s.x);
        return x === undefined ? undefined : !x;
      }
      const l = s.l.map(f);
      const son = s.k === 'veya';
      return l.includes(son) ? son : l.includes(undefined) ? undefined : !son;
    };
    return f(this.sorgu) !== false;
  }

  /** App'in ifadelerinde arar */
  app(b: KullanimBaglami): { bul: (i: Omit<IfadeKullanimi, 'f'>, yer: (alan: string, v: string) => boolean) => IfadeSonucu } {
    const e = new Eslestirici();
    let bulgu: Bulgu[] = [];
    const metinler = new WeakMap<object, Metin>();
    const c: Cikarici = new Cikarici(b, (d, a, g, satir) => {
      if (d.k === 'bos') return;
      let m = metinler.get(a);
      if (!m) metinler.set(a, (m = { a, tanimlar: c.tanimlar, degiskenMi: (ad) => c.degiskenAdi({ k: 'alan', ad, q: 'ad', s: 0, e: 0 }) !== undefined }));
      // tanımı = ile başlayan değişkenin içi kendi satırında sayılır
      const ic = d.k === 'yt' && a.yt[d.i]?.tur === 'degisken';
      this.kaliplar.forEach(({ x }, n) => {
        const ara: Kalip = ic && x.k !== 'derin' ? { k: 'derin', x } : x;
        let delik: string[] | undefined;
        if (this.delikVar && delikli(x)) {
          delik = [...e.delik(ara, d, m!)];
          if (!delik.length) return;
        } else if (!e.uyar(ara, d, m!)) return;
        const v = ic && !e.uyar(x, d, m!) ? a.yt[(d as { i: number }).i].ad : g.degiskende(d);
        const [bas, son] = g.yer(d);
        const y: Bulunan = { bas: Math.max(0, bas), son, delik };
        if (v !== undefined && !c.aciktaMi(v) && !(d.k === 'yt' && !ic)) {
          if (!bulgu[n].degisken.has(v)) bulgu[n].degisken.set(v, { satir, b: y });
          return;
        }
        const eski = bulgu[n].satir.get(satir);
        // aynı satırda ilk yazılan yer işaretlenir
        if (!eski) bulgu[n].satir.set(satir, y);
        else {
          if (delik) eski.delik = [...new Set([...eski.delik!, ...delik])];
          if (y.bas < eski.bas) [eski.bas, eski.son] = [y.bas, y.son];
        }
      });
    });
    return {
      bul: (i, yer) => {
        bulgu = this.kaliplar.map(() => ({ satir: new Map(), degisken: new Map() }));
        let f: FnSatiri[] = [];
        if (this.kaliplar.length) {
          if (i.duz) {
            const ad = i.metin.trim().replace(/^\[(.*)\]$/, '$1');
            const m: Metin = { a: { ozgun: i.metin, metin: i.metin, yt: [], parcalar: [], degiskenler: [], tanimsiz: [], fazla: [], eksik: [] }, tanimlar: c.tanimlar, degiskenMi: () => false };
            this.kaliplar.forEach(({ x }, n) => {
              const d = { k: 'alan' as const, ad, q: 'koseli' as const, s: 0, e: i.metin.length };
              const delik = this.delikVar && delikli(x) ? [...e.delik(x, d, m)] : undefined;
              if (delik ? delik.length : e.uyar(x, d, m)) bulgu[n].satir.set(undefined, { bas: 0, son: i.metin.length, delik });
            });
          } else f = (i.yer === 'Değişken tanımı' ? c.tanim({ ad: i.konum!, tanim: i.metin }) : c.ifade(i.metin))?.f ?? [];
        }
        const s = this.degerle(this.sorgu, bulgu, yer);
        if (!s.var) return undefined;
        if (!s.satir) return 'hepsi';
        const sira = new Map(f.map((x, n) => [x, n]));
        const out = new Map<number, Bulunan>();
        for (const [x, y] of s.satir) {
          const n = (x && sira.get(x)) ?? 0;
          if (!out.has(n)) out.set(n, { ...y, son: Math.min(y.son, i.metin.length) });
        }
        return out.size ? out : undefined;
      },
    };
  }

  private degerle(s: Sorgu, l: Bulgu[], yer: (alan: string, v: string) => boolean): Sonuc {
    if (s.k === 'yer') return { var: yer(YER_ALANLARI[s.alan], s.v) };
    if (s.k === 'kalip') {
      const b = l[this.no.get(s.x)!];
      return { var: b.satir.size + b.degisken.size > 0, ...b };
    }
    if (s.k === 'degil') return { var: !this.degerle(s.x, l, yer).var };
    const ic = s.l.map((x) => this.degerle(x, l, yer));
    if (s.k === 've' ? ic.some((x) => !x.var) : !ic.some((x) => x.var)) return { var: false };
    const uyan = ic.filter((x) => x.var);
    const sayilan = uyan.filter((x) => x.satir);
    if (!sayilan.length || (s.k === 'veya' && sayilan.length < uyan.length)) return { var: true };
    const satir: Bulgu['satir'] = new Map();
    for (const x of sayilan) for (const [f, b] of x.satir!) {
      const y = satir.get(f);
      if (!y) satir.set(f, b);
      else if (b.delik && !y.delik) satir.set(f, { ...y, delik: b.delik });
    }
    if (s.k === 'veya') return { var: true, satir, degisken: new Map(sayilan.flatMap((x) => [...x.degisken!])) };
    const ortak = new Map([...sayilan[0].degisken!].filter(([v]) => sayilan.every((x) => x.degisken!.has(v))));
    // parçalar ayrı ayrı değişkenlerde: hiçbir tanımda birlikte görünmezler, çağrıldıkları ifade gösterilir
    if (!satir.size && !ortak.size) for (const x of sayilan) for (const { satir: f, b } of x.degisken!.values()) if (!satir.has(f)) satir.set(f, b);
    return { var: true, satir, degisken: ortak };
  }
}

/** app:Satış*, kural:B3 */
export const yerUyar = (v: string, degerler: string[]) => {
  const d = sadeAd(v);
  return degerler.some((x) => globUyar(d, sadeAd(x)));
};
