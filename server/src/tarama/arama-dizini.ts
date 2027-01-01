import * as fs from 'fs';
import { ARAMA_ALANI, ARAMA_ALANLARI, type AramaSeviyesi } from '../ifade/arama-alanlari';
import { YapiSorgusu, yerUyar } from '../ifade/yapi';
import { EKSIK_DURUMLAR, type AppKullanimi, type FnSatiri, type IfadeKullanimi, type KosulSatiri } from '../ifade/kullanim';
import { KURAL } from '../kural/katalog';
import type { AramaDegeri, AramaSatiri, AramaSayilari, DenetimAyari, IfadeAramaIstegi, IfadeAramaSonucu } from '../tipler';
import { sadeAd } from '../ifade/kalip';
import { sonucAnahtari } from './denetim-isi';
import { kullanimYolu } from './depo';

/** Kullanıcının gördüğü app; dizin yalnız bunlara bakar */
export interface AramaAppi {
  id: string;
  ad: string;
  stream?: string;
  sahip?: string;
  degistiren?: string;
  okundu?: string;
}
export interface AramaIsi {
  dir: string;
  ayar: DenetimAyari;
  appler: AramaAppi[];
  istek: IfadeAramaIstegi;
}

/** Değer listesinde en çok bu kadar değer gönderilir, gerisi aranarak bulunur */
const LISTE = 200;
const SATIR = 100;
const DELIK = 1000;
/** Bir istekte yapı sorgusuna ayrılan süre ve saklanan sorgu sayısı */
const SURE_MS = 1500;
const SORGU = 8;
const YOK = '(yok)';
const SIRA = new Intl.Collator('tr', { numeric: true });
type Deger = string | number | (string | number)[] | undefined;
const say = (n?: number) => n ?? 0;
/** ifade, fonksiyon ve koşul alanlarının değeri; aynı sütunu kullananlar (birlikte, haric) tek kez saklanır */
const SUTUN: Record<string, string> = { haric: 'birlikte' };
const sutunu = (id: string) => SUTUN[id] ?? id;
const IFADE: Record<string, (i: IfadeKullanimi, k: AppKullanimi) => Deger> = {
  birlikte: (i) => i.fnler,
  ealan: (i) => i.alan,
  edegisken: (i) => i.degisken,
  yer: (i) => i.yer,
  tip: (i, k) => k.nesneler[i.nesne].tip || YOK,
  sayfa: (i, k) => k.nesneler[i.nesne].sayfa ?? '(sayfada değil)',
  durum: (i) => i.durum,
  bulgu: (i) => (i.kural ? 'Bulgusu var' : 'Bulgusu yok'),
  kural: (i) => i.kural,
};
const par = (n: number, t: 0 | 1) => (f: FnSatiri) => f.p?.[n]?.[t];
const sonrakiler = (t: 0 | 1) => (f: FnSatiri) => f.p && f.p.length > 3 ? [...new Set(f.p.slice(3).map((x) => x[t]))] : undefined;
const gercek = (f: FnSatiri) => f.derin > 0 && f.fn[0] !== '(';
const FN: Record<string, (f: FnSatiri) => Deger> = {
  fn: (f) => f.fn,
  tur: (f) => f.tur,
  nit: (f) => f.nit ?? (gercek(f) ? YOK : undefined),
  derin: (f) => f.derin || undefined,
  dis: (f) => f.dis,
  ic: (f) => f.ic,
  kaynak: (f) => f.kaynak,
  psay: (f) => (gercek(f) ? say(f.p?.length) : undefined),
  p1: par(0, 0), p1t: par(0, 1), p2: par(1, 0), p2t: par(1, 1), p3: par(2, 0), p3t: par(2, 1), p4: sonrakiler(0), p4t: sonrakiler(1),
  alan: (f) => f.alan,
  degisken: (f) => f.degisken,
  set: (f) => (f.set ? 'var' : gercek(f) ? 'yok' : undefined),
  kume: (f) => f.set?.kume,
  kumeop: (f) => f.set?.op,
  kimlik: (f) => f.set?.kimlik,
  kosulsay: (f) => f.set?.kosul,
  kaldirsay: (f) => f.set?.kaldir,
};
const KOSUL: Record<string, (k: KosulSatiri) => Deger> = {
  kalan: (k) => k.alan,
  kop: (k) => k.op,
  ktur: (k) => k.tur,
  kdtur: (k) => k.dtur,
  kyazim: (k) => k.yazim,
  kdsay: (k) => k.deger.length,
  kdeger: (k) => k.deger,
  kic: (k) => (k.ic ? 'P() ya da E() içinde' : 'Fonksiyonun set ifadesinde'),
};
const APP: Record<string, (a: AramaAppi) => string> = { stream: (a) => a.stream ?? '(yayımlanmamış)', app: (a) => a.id, sahip: (a) => a.sahip ?? YOK, degistiren: (a) => a.degistiren ?? YOK };

/** Satırların değerleri: satır i'nin değerleri v[o[i]..o[i+1]]; o yoksa her satırda tek değer, -1 değersiz */
interface Sutun {
  o?: Int32Array;
  v: Int32Array;
  /** sütunda geçen değerler */
  hepsi: Int32Array;
}
interface Parca {
  anahtar: string;
  k: Pick<AppKullanimi, 'nesneler' | 'baglam'>;
  ifadeler: Omit<IfadeKullanimi, 'f'>[];
  kucukMetin?: string[];
  /** ifade → ilk fonksiyon satırı, fonksiyon → ilk koşul; son eleman toplam */
  fnBas: Int32Array;
  kBas: Int32Array;
  yazim: Int32Array;
  kyazim: Int32Array;
  /** koşul değişkenden geliyorsa 1: koşul görünümünde tanımında sayılır */
  kDegisken: Uint8Array;
  yerler: Int32Array;
  kyerler: Int32Array;
  s: Record<string, Sutun>;
  /** yapı sorgusu → uyan satırlar; son sorgular */
  yapi: Map<string, Yapi>;
}
/** uyan: fonksiyon satırı başına 1/0 */
interface Yapi {
  uyan: Uint8Array;
  /** kalıbın ifadedeki yeri, satır başına baş ve son; sonu 0 olan satırda fonksiyonun kendi yeri geçerli */
  yer: Int32Array;
  delik: Map<number, string[]>;
}
/** Metin → küçük sayı */
class Sozluk {
  readonly no = new Map<string, number>();
  readonly ad: string[] = [];
  al(x: string): number {
    let n = this.no.get(x);
    if (n === undefined) this.no.set(x, (n = this.ad.push(x) - 1));
    return n;
  }
}
/** Her sütunun kendi sözlüğü: sayaçlar yalnız o sütunun değerleri kadar yer tutar */
class Sozlukler {
  private readonly m = new Map<string, Sozluk>();
  al(id: string): Sozluk {
    const ad = sutunu(id);
    let x = this.m.get(ad);
    if (!x) this.m.set(ad, (x = new Sozluk()));
    return x;
  }
}
/** İstenen satırlar her seferinde sözlükten geri kurulur: fonksiyon ve koşullar bellekte nesne olarak durmaz */
export class AramaDizini {
  private readonly sozluk = new Sozlukler();
  private readonly yazimlar = new Map<number | string, number>();
  private readonly parcalar = new Map<string, Parca>();
  private readonly sorgular = new Map<string, YapiSorgusu>();

  sorgula(is: AramaIsi): IfadeAramaSonucu {
    const gorunen: { a: AramaAppi; p: Parca }[] = [];
    let hazirlanan = 0;
    for (const a of is.appler) {
      const p = this.parca(is.dir, a, is.ayar);
      if (p) gorunen.push({ a, p });
      else if (a.okundu) hazirlanan++;
    }
    const q = is.istek.yapi?.trim();
    if (!q) return { ...new Sorgu(gorunen, this.sozluk, is.istek).sonuc(), hazirlanan };
    const y = this.yapilar(gorunen, q);
    return { ...new Sorgu(gorunen, this.sozluk, is.istek, y.l).sonuc(), hazirlanan, kalan: y.kalan };
  }

  /** Yapı sorgusu app app yürür, sonucu saklanır. Süre dolarsa kalan app'ler sonraki istekte tamamlanır */
  private yapilar(l: { a: AramaAppi; p: Parca }[], q: string): { l: (Yapi | undefined)[]; kalan: number } {
    const s = sakla(this.sorgular, q, SORGU, () => new YapiSorgusu(q));
    // gruptaki fonksiyonların sözlükteki sıraları
    const gruplar = new Map<string[], Set<number>>();
    const { ad } = this.sozluk.al('birlikte');
    const sadeler: string[] = [];
    const grup = (g: string[]) => {
      let x = gruplar.get(g);
      if (!x) gruplar.set(g, (x = new Set(ad.flatMap((y, i) => (g.includes((sadeler[i] ??= sadeAd(y))) ? [i] : [])))));
      return x;
    };
    const bitis = Date.now() + SURE_MS;
    let kalan = 0;
    const sonuc = l.map(({ a, p }) => {
      const k = JSON.stringify([q, a.ad, a.stream, a.sahip, a.degistiren]);
      if (!p.yapi.has(k) && Date.now() > bitis) return kalan++, undefined;
      return sakla(p.yapi, k, SORGU, () => this.yapiBul(s, a, p, grup));
    });
    return { l: sonuc, kalan };
  }
  private yapiBul(s: YapiSorgusu, a: AramaAppi, p: Parca, grup: (g: string[]) => Set<number>): Yapi {
    const delik: Yapi['delik'] = new Map();
    const boy = p.fnBas[p.ifadeler.length];
    let [uyan, yerler] = [BOS, BOS_YER];
    const fn = p.s.birlikte;
    let app: ReturnType<YapiSorgusu['app']> | undefined;
    p.ifadeler.forEach((o, i) => {
      const yer = (alan: string, v: string) => yerUyar(v, alan === 'app' ? [a.ad, a.id] : degerListesi(alan === 'stream' || alan === 'sahip' || alan === 'degistiren' ? APP[alan](a) : IFADE[alan](o as IfadeKullanimi, p.k as AppKullanimi)));
      const [bas, son] = fn.o ? [fn.o[i], fn.o[i + 1]] : [i, i + 1];
      const fnVar = (g: string[]) => {
        const x = grup(g);
        for (let n = bas; n < son; n++) if (x.has(fn.v[n])) return true;
        return false;
      };
      if (!s.olabilir(yer, fnVar)) return;
      app ??= s.app(p.k.baglam);
      const r = app.bul(o, yer);
      if (!r) return;
      if (!uyan.length) [uyan, yerler] = [new Uint8Array(boy), new Int32Array(2 * boy)];
      if (r === 'hepsi') uyan.fill(1, p.fnBas[i], p.fnBas[i + 1]);
      else for (const [n, y] of r) {
        const f = p.fnBas[i] + n;
        uyan[f] = 1;
        yerler.set([y.bas, y.son], 2 * f);
        if (y.delik) delik.set(f, y.delik);
      }
    });
    return { uyan, yer: yerler, delik };
  }

  /** App yeniden okunana kadar eski hali kullanılır */
  private parca(dir: string, a: AramaAppi, ayar: DenetimAyari): Parca | undefined {
    const ad = `${dir}|${a.id}`;
    const eski = this.parcalar.get(ad);
    if (!a.okundu) return undefined;
    const anahtar = sonucAnahtari(a.okundu, ayar);
    if (eski?.anahtar === anahtar) return eski;
    const x = oku(kullanimYolu(dir, a.id), anahtar);
    if (!x) return eski;
    const y = this.kur(x, anahtar);
    this.parcalar.set(ad, y);
    return y;
  }

  private kur(k: AppKullanimi, anahtar: string): Parca {
    const f = k.ifadeler.flatMap((i) => i.f);
    const kosul = f.flatMap((x) => x.k ?? []);
    const bas = <T>(l: T[], n: (x: T) => number) => {
      const o = new Int32Array(l.length + 1);
      l.forEach((x, i) => (o[i + 1] = o[i] + n(x)));
      return o;
    };
    const s: Parca['s'] = {};
    for (const [id, al] of Object.entries(IFADE)) s[id] = sutun(k.ifadeler, (i) => al(i, k), this.sozluk.al(id));
    for (const [id, al] of Object.entries(FN)) s[id] = sutun(f, al, this.sozluk.al(id));
    for (const [id, al] of Object.entries(KOSUL)) s[id] = sutun(kosul, al, this.sozluk.al(id));
    const yazim = (x: number | string) => {
      let n = this.yazimlar.get(x);
      if (n === undefined) this.yazimlar.set(x, (n = this.yazimlar.size));
      return n;
    };
    return {
      anahtar, yapi: new Map(), k: { nesneler: k.nesneler, baglam: k.baglam }, ifadeler: k.ifadeler.map(({ f: _, ...i }) => i), s, fnBas: bas(k.ifadeler, (i) => i.f.length), kBas: bas(f, (x) => say(x.k?.length)),
      yazim: Int32Array.from(f, (x) => yazim(x.yazim)), kyazim: Int32Array.from(kosul, (x) => yazim(`${x.alan}|${x.op}|${x.deger.join('|')}`)), kDegisken: Uint8Array.from(kosul, (x) => (x.degisken === undefined ? 0 : 1)),
      yerler: Int32Array.from(f.flatMap((x) => [x.bas, x.son])), kyerler: Int32Array.from(kosul.flatMap((x) => [x.bas, x.son])),
    };
  }
}
const BOS = new Uint8Array(0);
const BOS_YER = new Int32Array(0);
const degerListesi = (d: Deger): string[] => (d === undefined ? [] : (Array.isArray(d) ? d : [d]).map(String));
/** En çok n sonuç saklanır, en eski kullanılan atılır */
function sakla<T>(m: Map<string, T>, k: string, n: number, yap: () => T): T {
  const x = m.get(k) ?? yap();
  m.delete(k);
  m.set(k, x);
  if (m.size > n) m.delete(m.keys().next().value!);
  return x;
}
function sutun<T>(l: T[], al: (x: T) => Deger, soz: Sozluk): Sutun {
  const v: number[] = [];
  const o = new Int32Array(l.length + 1);
  let coklu = false;
  for (let i = 0; i < l.length; i++) {
    const d = al(l[i]);
    if (Array.isArray(d)) {
      coklu = true;
      for (const y of d.length > 1 ? new Set(d) : d) v.push(soz.al(String(y)));
    } else if (d !== undefined) v.push(soz.al(String(d)));
    o[i + 1] = v.length;
  }
  const hepsi = Int32Array.from(new Set(v));
  if (coklu) return { o, v: Int32Array.from(v), hepsi };
  return { v: Int32Array.from(l, (_, i) => (o[i + 1] > o[i] ? v[o[i]] : -1)), hepsi };
}

/** Dosya başka okumaya ya da ayara aitse okunmaz; yeni denetim bitince yazılır */
function oku(dosya: string, anahtar: string): AppKullanimi | undefined {
  let h: number | undefined;
  try {
    h = fs.openSync(dosya, 'r');
    const bas = Buffer.from(`${anahtar}\n`);
    const b = Buffer.alloc(bas.length);
    if (fs.readSync(h, b, 0, b.length, 0) !== b.length || !b.equals(bas)) return undefined;
    return JSON.parse(fs.readFileSync(dosya, 'utf8').slice(anahtar.length + 1)) as AppKullanimi;
  } catch {
    return undefined;
  } finally {
    if (h !== undefined) fs.closeSync(h);
  }
}

/** Satır, kaç alanın seçimine uymuyor: 0 hepsine uyar, 1 yalnız `kim` alanına uymaz, 2 sayılmaz */
interface Alan {
  id: string;
  no: number;
  seviye: AramaSeviyesi;
  kip?: 'hepsi' | 'hic';
  secili?: Int32Array;
}
type Say = { sayi: Int32Array; damga?: Int32Array };
interface Gorev {
  /** sayılacak alanlar, seviyeye göre */
  say?: Map<number, Say>;
  ozet?: Ozet;
  /** her uyan satır; true dönerse durulur */
  satir?: (p: number, i: number, f: number, k: number) => boolean;
}
/** Uyan satırların toplamları */
class Ozet {
  readonly n: AramaSayilari = { kullanim: 0, ifade: 0, nesne: 0, app: 0, yazim: 0 };
  private readonly yazim = new Set<number>();
  private nesne = new Set<number>();
  private ifade = -1;
  yeniApp() {
    this.n.nesne += this.nesne.size;
    if (this.ifade >= 0) this.n.app++;
    this.nesne = new Set();
    this.ifade = -1;
  }
  /** nesneler: tanımsa kullanıldığı nesneler */
  ekle(ifade: number, yazim: number, nesne: number, nesneler?: number[]) {
    this.n.kullanim++;
    this.yazim.add(yazim);
    if (this.ifade === ifade) return;
    this.ifade = ifade;
    this.n.ifade++;
    for (const x of nesneler ?? [nesne]) this.nesne.add(x);
  }
  sonuc(): AramaSayilari {
    this.yeniApp();
    this.n.yazim = this.yazim.size;
    return this.n;
  }
}

class Sorgu {
  private readonly alanlar: Alan[];
  private readonly appDeger: Int32Array[];
  private readonly q: string;
  private secim: Record<string, string[]>;

  constructor(private readonly l: { a: AramaAppi; p: Parca }[], private readonly soz: Sozlukler, private readonly x: IfadeAramaIstegi, private readonly yapi?: (Yapi | undefined)[]) {
    this.alanlar = ARAMA_ALANLARI.map((a, no) => ({ id: a.id, no, seviye: a.seviye, kip: a.kip }));
    this.appDeger = l.map(({ a }) => Int32Array.from(this.alanlar, (y) => (y.seviye === 'app' ? soz.al(y.id).al(APP[y.id](a)) : -1)));
    this.q = (x.q ?? '').trim().toLocaleLowerCase('tr');
    this.secim = {};
    for (const [id, v] of Object.entries(x.secim ?? {})) if (ARAMA_ALANI.has(id) && Array.isArray(v) && v.length) this.secim[id] = v.map(String);
  }

  sonuc(): Omit<IfadeAramaSonucu, 'hazirlanan' | 'kalan'> {
    this.celiskiyiGider();
    const boy = (id: string) => this.soz.al(id).ad.length;
    const { gorunum } = this.x;
    this.uygula(this.secim);
    const say = new Map<number, Say>();
    for (const id of this.x.alanlar ?? []) {
      const a = this.alanlar.find((y) => y.id === id);
      if (a) say.set(a.no, { sayi: new Int32Array(boy(id)), damga: a.seviye === 'kosul' && gorunum === 'fn' ? new Int32Array(boy(id)) : undefined });
    }
    const ozet = new Ozet();
    const satirlar: AramaSatiri[] = [];
    const bas = Math.max(0, Math.floor(Number(this.x.bas) || 0));
    const son = bas + Math.min(1000, Math.max(0, Math.floor(Number(this.x.enCok ?? SATIR) || 0)));
    let n = 0;
    const delik = new Map<string, number>();
    this.gez({
      say, ozet, satir: (p, i, f, k) => {
        if (n >= bas && n < son) satirlar.push(this.satir(p, i, f, k));
        n++;
        for (const x of this.yapi?.[p]?.delik.get(f) ?? []) delik.set(x, (delik.get(x) ?? 0) + 1);
        return false;
      },
    });
    const alanlar: IfadeAramaSonucu['alanlar'] = {};
    for (const [no, s] of say) alanlar[this.alanlar[no].id] = this.liste(this.alanlar[no], s.sayi);
    return { secim: this.secim, sayilar: ozet.sonuc(), alanlar, satirlar, eksik: this.eksik(), delik: delik.size ? [...delik].map(([deger, sayi]) => ({ deger, sayi })).sort((a, b) => b.sayi - a.sayi || SIRA.compare(a.deger, b.deger)).slice(0, DELIK) : undefined };
  }

  private uygula(secim: Record<string, string[]>) {
    // sözlükte olmayan değer hiçbir satırda yok
    for (const a of this.alanlar) a.secili = secim[a.id] && Int32Array.from(secim[a.id], (v) => this.soz.al(a.id).no.get(v) ?? -2);
  }
  private varMi(secim: Record<string, string[]>): boolean {
    this.uygula(secim);
    let var_ = false;
    this.gez({ satir: () => (var_ = true) });
    return var_;
  }
  /** Dışlanmış değer seçilince onunla çelişen seçimler kalkar: öbürleri sırayla geri konur, sonucu boşaltan konmaz */
  private celiskiyiGider() {
    const s = this.x.son;
    if (!s || !this.secim[s.alan]?.includes(s.deger)) return;
    const tek = { ...this.secim, [s.alan]: ARAMA_ALANI.get(s.alan)!.kip ? this.secim[s.alan] : [s.deger] };
    if (this.varMi(tek)) return;
    let t: Record<string, string[]> = { [s.alan]: [s.deger] };
    if (!this.varMi(t)) return;
    for (const [id, v] of Object.entries(tek)) {
      if (id === s.alan) continue;
      const dene = { ...t, [id]: v };
      if (this.varMi(dene)) t = dene;
    }
    const hepsi = { ...t, [s.alan]: this.secim[s.alan] };
    this.secim = this.varMi(hepsi) ? hepsi : t;
  }

  private liste(a: Alan, sayi: Int32Array): { l: AramaDegeri[]; toplam: number } {
    const { no, ad } = this.soz.al(a.id);
    const evren = new Uint8Array(ad.length);
    if (a.seviye === 'app') this.appDeger.forEach((d) => (evren[d[a.no]] = 1));
    else for (const { p } of this.l) for (const v of p.s[sutunu(a.id)].hepsi) evren[v] = 1;
    const appAd = a.id === 'app' ? new Map(this.l.map(({ a: y }) => [y.id, y.ad])) : undefined;
    const goster = (deger: string) => (appAd ? appAd.get(deger) : a.id === 'kural' && KURAL.has(deger) ? `${deger} ${KURAL.get(deger)!.ad}` : undefined);
    const q = (this.x.ara?.[a.id] ?? '').trim().toLocaleLowerCase('tr');
    const secili = new Set(this.secim[a.id]);
    const sirali = ARAMA_ALANI.get(a.id)!.sayi;
    const l: (AramaDegeri & { g: number })[] = [];
    evren.forEach((var_, v) => {
      if (!var_) return;
      const deger = ad[v];
      const g = secili.has(deger) ? 0 : sayi[v] ? 1 : 2;
      if (q && g && !(goster(deger) ?? deger).toLocaleLowerCase('tr').includes(q)) return;
      l.push({ deger, sayi: sayi[v], g });
    });
    for (const v of secili) if (!evren[no.get(v) ?? -1]) l.push({ deger: v, sayi: 0, g: 0 });
    const toplam = l.length;
    const enCok = Math.max(LISTE, secili.size);
    const once = (x: (typeof l)[number], y: (typeof l)[number]) => x.g - y.g || (sirali ? Number(x.deger) - Number(y.deger) : y.sayi - x.sayi);
    // yüz binlerce değeri dil kuralıyla sıralamak saniyeler sürer: önce sayıya göre kırpılır, ada göre yalnız kalanlar sıralanır
    if (toplam > enCok) l.sort((x, y) => once(x, y) || (x.deger < y.deger ? -1 : 1)).splice(enCok);
    return { toplam, l: l.map(({ g, ...x }) => ({ ...x, g, ad: goster(x.deger) })).sort((x, y) => once(x, y) || SIRA.compare(x.ad ?? x.deger, y.ad ?? y.deger)).map(({ g: _, ...x }) => x) };
  }

  /** Okunamayan kısım görünür olsun: yalnız app seçimlerine bakılır */
  private eksik(): IfadeAramaSonucu['eksik'] {
    const secili = this.alanlar.filter((a) => a.seviye === 'app' && a.secili);
    const n = new Map<string, number>();
    this.l.forEach(({ p }, i) => {
      if (secili.every((a) => a.secili!.includes(this.appDeger[i][a.no]))) for (const x of p.ifadeler) if (EKSIK_DURUMLAR.includes(x.durum)) n.set(x.durum, say(n.get(x.durum)) + 1);
    });
    return EKSIK_DURUMLAR.filter((d) => n.has(d)).map((deger) => ({ deger, sayi: n.get(deger)! }));
  }

  private gez(g: Gorev) {
    const kosulda = this.x.gorunum === 'kosul';
    const secili = (s: AramaSeviyesi) => this.alanlar.filter((a) => a.seviye === s && a.secili);
    const [sApp, sIfade, sFn, sKosul] = [secili('app'), secili('ifade'), secili('fn'), secili('kosul')];
    const sayilan = (s: AramaSeviyesi) => [...(g.say ?? [])].filter(([no]) => this.alanlar[no].seviye === s).map(([no, x]) => ({ a: this.alanlar[no], ...x }));
    const [cApp, cIfade, cFn, cKosul] = [sayilan('app'), sayilan('ifade'), sayilan('fn'), sayilan('kosul')];
    let damga = 0;
    // uymayan alan sayısı ve sonuncusu; iki olunca satır bırakılır
    let hata = 0;
    let kim = -1;
    const uyar = (a: Alan, s: Sutun, i: number): boolean => {
      const sec = a.secili!;
      if (!s.o) {
        const var_ = sec.includes(s.v[i]);
        return a.kip === 'hic' ? !var_ : a.kip === 'hepsi' ? var_ && sec.length === 1 : var_;
      }
      const [b, e] = [s.o[i], s.o[i + 1]];
      if (a.kip === 'hepsi') return sec.every((v) => gecer(s.v, b, e, v));
      const var_ = sec.some((v) => gecer(s.v, b, e, v));
      return a.kip === 'hic' ? !var_ : var_;
    };
    const ekle = (c: { a: Alan; sayi: Int32Array }[], p: Parca, i: number, h: number, k: number) => {
      for (const { a, sayi } of c) {
        if (h && (k !== a.no || a.kip)) continue;
        const s = p.s[sutunu(a.id)];
        if (!s.o) {
          if (s.v[i] >= 0) sayi[s.v[i]]++;
        } else for (let y = s.o[i]; y < s.o[i + 1]; y++) sayi[s.v[y]]++;
      }
    };
    for (let n = 0; n < this.l.length; n++) {
      const { p } = this.l[n];
      const ad = this.appDeger[n];
      let hApp = 0;
      let kApp = -1;
      for (const a of sApp) if (!a.secili!.includes(ad[a.no])) {
        hApp++;
        kApp = a.no;
      }
      if (hApp > 1) continue;
      const yapi = this.yapi && (this.yapi[n]?.uyan ?? BOS);
      if (yapi && !yapi.length) continue;
      g.ozet?.yeniApp();
      if (this.q) p.kucukMetin ??= p.ifadeler.map((i) => i.metin.toLocaleLowerCase('tr'));
      const uydu = (i: number, f: number, k: number): boolean => {
        const o = p.ifadeler[i];
        g.ozet?.ekle(i, kosulda ? p.kyazim[k] : p.yazim[f], o.nesne, o.nesneler);
        return g.satir?.(n, i, f, k) ?? false;
      };
      const isle = (i: number, f: number, k: number, h: number, kimi: number): boolean => {
        for (const { a, sayi } of cApp) if (!h || kimi === a.no) sayi[ad[a.no]]++;
        ekle(cIfade, p, i, h, kimi);
        ekle(cFn, p, f, h, kimi);
        return !h && uydu(i, f, k);
      };
      for (let i = 0; i < p.ifadeler.length; i++) {
        if (this.q && !p.kucukMetin![i].includes(this.q)) continue;
        hata = hApp;
        kim = kApp;
        for (const a of sIfade) if (!uyar(a, p.s[sutunu(a.id)], i)) {
          kim = a.no;
          if (++hata > 1) break;
        }
        if (hata > 1) continue;
        const [hI, kI] = [hata, kim];
        for (let f = p.fnBas[i]; f < p.fnBas[i + 1]; f++) {
          if (yapi && !yapi[f]) continue;
          let hF = hI;
          let kF = kI;
          for (const a of sFn) if (!uyar(a, p.s[a.id], f)) {
            kF = a.no;
            if (++hF > 1) break;
          }
          if (hF > 1) continue;
          const [kb, ke] = [p.kBas[f], p.kBas[f + 1]];
          if (kosulda) {
            for (let k = kb; k < ke; k++) {
              if (p.kDegisken[k]) continue;
              let h = hF;
              let kk = kF;
              for (const a of sKosul) if (!uyar(a, p.s[a.id], k)) {
                kk = a.no;
                if (++h > 1) break;
              }
              if (h > 1) continue;
              ekle(cKosul, p, k, h, kk);
              if (isle(i, f, k, h, kk)) return;
            }
            continue;
          }
          // fonksiyon görünümü: bütün koşul seçimlerine aynı koşul uymalı
          let uyan = !sKosul.length;
          damga++;
          if (sKosul.length || cKosul.length) for (let k = kb; k < ke; k++) {
            let h = hF;
            let kk = kF;
            for (const a of sKosul) if (!uyar(a, p.s[a.id], k)) {
              kk = a.no;
              if (++h > 1) break;
            }
            if (h === hF) uyan = true;
            if (h > 1) continue;
            for (const { a, sayi, damga: d } of cKosul) {
              if (h && kk !== a.no) continue;
              const s = p.s[a.id];
              const [b, e] = s.o ? [s.o[k], s.o[k + 1]] : [k, k + 1];
              for (let y = b; y < e; y++) {
                const v = s.v[y];
                if (v < 0 || d![v] === damga) continue;
                d![v] = damga;
                sayi[v]++;
              }
            }
          }
          if (uyan && isle(i, f, -1, hF, kF)) return;
        }
      }
    }
  }

  private satir(n: number, i: number, f: number, k: number): AramaSatiri {
    const { a, p } = this.l[n];
    const o = p.ifadeler[i];
    const ns = p.k.nesneler[o.nesne];
    const tek = (id: string, r: number) => this.soz.al(id).ad[p.s[id].v[r]];
    const cok = (id: string, r: number) => {
      const s = p.s[id];
      return s.o ? [...s.v.subarray(s.o[r], s.o[r + 1])].map((v) => this.soz.al(id).ad[v]) : s.v[r] >= 0 ? [tek(id, r)] : [];
    };
    const [y, r] = k >= 0 ? [p.kyerler, k] : [p.yerler, f];
    const [bas, son] = [y[2 * r], y[2 * r + 1]];
    const es = k < 0 ? this.yapi?.[n]?.yer : undefined;
    const kalip = !!es?.[2 * f + 1];
    return {
      app: { id: a.id, ad: a.ad }, nesne: ns, yer: o.yer, konum: o.konum, metin: o.metin, bas: kalip ? es![2 * f] : bas, son: kalip ? es![2 * f + 1] : son, durum: o.durum, kural: o.kural, kaynak: tek('kaynak', f), cagiran: o.cagiran, cagiranNesne: o.nesneler?.length, fn: tek('fn', f),
      nit: cok('nit', f).filter((x) => x !== YOK),
      kosul: k < 0 ? undefined : { alan: tek('kalan', k), op: tek('kop', k), tur: tek('ktur', k), dtur: cok('kdtur', k), deger: cok('kdeger', k) },
    };
  }
}
function gecer(v: Int32Array, b: number, e: number, x: number): boolean {
  for (let i = b; i < e; i++) if (v[i] === x) return true;
  return false;
}

