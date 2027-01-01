import { createHash } from 'crypto';
import { cocuklar, fnMi, icerir, kes, sabitMi, toplamMi } from '../ifade/agac';
import { ac, bol, goster, katmanlar, ozgunYazim, yorumsuz, type Acilmis, type DegiskenTanimlari, type YerTutucu } from '../ifade/ac';
import { ayristir, tersiMi, type Alan, type Degistirici, type Dugum, type Fn, type Kume, type KumeOge, type KumeTerim } from '../ifade/ayristir';
import { Acilimlar, EN_COK_METIN, ifadeYerindekiler, yerineKoy, type Acilim } from '../ifade/dinamik';
import * as F from '../ifade/fonksiyonlar';
import { AyristirmaHatasi, sozcukler } from '../ifade/sozcuk';
import { alanYaz, kumeYaz, metinYaz, yaz } from '../ifade/yaz';
import type { AppIcerik, Bulgu, DenetimAyari, HamIfade, HamNesne, IfadeOzet, Limitler, ModelAlani, ModelIsi, NesneOzet, Onem, Oneri, Yer } from '../tipler';
import { bulguFaydasi, bulguKolayligi, oncelikBul } from './oncelik';
import { ayAdi, bayrakAdi, isaretAdi, kodAdi, oranAdi, saatAdi, takvimAdi, sozler, tarihAdi, yalinDonem, yilAdi, yilliAd, zamanAdi } from './alan-adi';
import { adlar, AlanKullanimi } from './alanlar';
import { baglam, disIslecler, ondalikVirgul, yuzdeBicimi } from './gizli';
import { COZULEMEDI, DINAMIK, KURAL } from './katalog';
import { ModelGrafi } from './model';
import { ayGeri, DOGRU_EKSI, parametreKurallari, sabitDegerler, stokMu, yildizli } from './parametre';

export const VARSAYILAN_LIMIT: Limitler = { ifKademe: 2, derinIf: 3, rangeHesap: 3, aggrNesne: 3, buyukTablo: 100_000, metinSatir: 1_000_000, sabitAlan: 3, aramaDeger: 10_000, ayniNesne: 3, tabloKolon: 10, tabloDeger: 100_000, kayitBoyut: 5, seyrekSatir: 1_000_000, seyrekYuzde: 5, ayrintiDeger: 1000, anahtarDeger: 10_000 };
export const VARSAYILAN_AYAR: DenetimAyari = { kapali: ['D11'], onem: {}, fayda: {}, kolaylik: {}, limit: VARSAYILAN_LIMIT };

/** Her satır için ayrı hesaplanan yerler (başlık ve koşullar bir kez hesaplanır) */
const SATIRLI = new Set<Yer>(['Ölçü', 'Boyut', 'Sıralama', 'Renk/öznitelik', 'Sınırlama']);
const DUZ_TABLO = /^(sn-)?table$/;
const PIVOT = /pivot/;
const METIN_NESNESI = /^(text-image|sn-text|text)$/;

export interface DenetimCiktisi {
  nesneler: NesneOzet[];
  ifadeler: IfadeOzet[];
  bulgular: Bulgu[];
  modelIsleri: ModelIsi[];
  cozulemeyen: number;
  degiskenTanimlari: Record<string, string>;
}

type IsTanimi = Pick<ModelIsi, 'tur' | 'script' | 'not'> & {
  alanlar?: string[];
  anahtar?: string;
  /** script'e taşınacak parça; bulgunun parçasından farklıysa. null: taslak yalnız sabitlerden kuruldu */
  kaynak?: { s: number; e: number } | null;
  /** toplam taşınıyor: ancak {1<sabit>} ile yazılmışsa ve section access yoksa taşınabilir */
  toplam?: Dugum;
};
interface Ek {
  boyut?: string;
  onem?: Onem;
  oneri?: string;
  oneriler?: Oneri[];
  oneriYok?: string;
  is?: IsTanimi;
  ilgili?: string[];
  tasinmaz?: Bulgu['tasinmaz'];
  /** anahtar için parça yerine kullanılacak metin */
  kimlik?: string;
}

/** Çözülmüş ifade ve bağlamı */
interface Ifade {
  no: number;
  ham: HamIfade;
  nesne: HamNesne;
  yer: Yer;
  acik: Acilmis;
  kok: Dugum;
  norm: string;
  /** norm + set içindeki sıra, tırnak ve $ farkı giderilmiş: aynı hesap mı sorusu buna bakar */
  anlam: string;
  /** önbellek karşılaştırması için birebir metin (baştaki = hariç) */
  birebir: string;
  etiket?: string;
}
/** Bulguya eklenecek öneri ya da neden yazılamadığı */
type OneriEki = Pick<Ek, 'oneriler' | 'oneriYok'>;
/** Kayıt sayısıyla ağırlaşan Aggr ve metin işleme bulguları: set seçimi kaldırıyorsa Kritik */
const AGIR = new Set(['B2', 'B3', 'B4', 'C1', 'C4', 'C5', 'D11']);
const tekOneri = (metin: string, uyari?: string, ad?: string, duz?: boolean): OneriEki => ({ oneriler: [{ parcalar: [{ ad, metin, duz }], uyari }] });
type KosulTuru = 'secim' | 'satir' | 'esik' | 'belirsiz';
const KOSUL_AD: Record<KosulTuru, string> = { secim: 'seçime ya da değişkene bakıyor', satir: 'satırdaki değere bakıyor', esik: 'bir hesaplamanın sonucuna bakıyor', belirsiz: 'için kaynak belirsiz' };
const KOSUL_KISA: Record<KosulTuru, string> = { secim: 'seçime bakanlar', satir: 'satıra bakanlar', esik: 'eşikler', belirsiz: '' };
const COZUM = {
  secim: 'If’i yalnız kısa bir kod döndüren tek değişkene taşı, her hesaplamayı ayrı değişkene yaz; grafikte yalnız seçilen hesaplama çalışır.',
  satir: 'KPI değerlerini script’te KPI adı ve değer kolonlu tabloda hazırla.',
  kod: 'Script’te hazır kolon üret.',
  esik: 'If kalabilir; eşikleri değişkene al.',
};
interface Ctx {
  agg?: Fn;
  aggr?: Fn;
  /** kapsayan If/Pick bu toplam için raporlandı */
  ifRapor?: boolean;
  /** satır düzeyinde değil: $(=...) ya da hesaplı arama */
  tekSefer?: boolean;
  /** kapsayan Range fonksiyonu içindeki hesaplarla raporlandı */
  rangeRapor?: boolean;
  /** and/or zinciri bakıldı */
  kisaDevre?: boolean;
  /** Dimensionality() ile ayrılan toplam satırı A15 olarak raporlandı: aynı If için A7 yazılmaz */
  pivot?: Fn;
  /** sonucun işareti dışarıda çevriliyor: -Sum(…), Sum(…)*-1, fabs(…) */
  eksi?: boolean;
}
const KARSILASTIRMA = new Set(['=', '<>', '<', '>', '<=', '>=', 'like', 'and', 'or', 'xor']);
const eksiBir = (d: Dugum) => d.k === 'tek' && d.op === '-' && d.x.k === 'sayi' && d.x.v === 1;
/** Hesaplanan toplamların dışında kalan düğümler */
const ustte = (d: Dugum, f: (x: Dugum) => boolean): boolean => f(d) || (!(d.k === 'fn' && (F.TOPLAM.has(d.ad) || d.ad === 'aggr')) && cocuklar(d).some((c) => ustte(c, f)));

const ustteHesap = (d: Dugum) => ustte(d, (x) => toplamMi(x) || fnMi(x, 'aggr'));
/** Range fonksiyonunun değerleri tek hesapta birleşince kullanılacak toplam */
const IC_TOPLAM: Record<string, string> = { rangesum: 'sum', rangemax: 'max', rangemin: 'min' };
type PivotDallari = { x: Dugum; duzey: Set<string> }[] & { derin?: string; ikinci?: boolean };
const dimVar = (x: Dugum) => icerir(x, (y) => fnMi(y, 'dimensionality') || fnMi(y, 'secondarydimensionality'));
const KIRILIM_TOPLAMI: Record<string, string> = { rangesum: 'Sum', rangemax: 'Max', rangemin: 'Min', rangeavg: 'Avg' };
/** A15: tek hesapta birleşen değerler; alan yoksa henüz birleşen yok */
interface RangeGrubu {
  x: Dugum;
  alan?: string;
  /** ilk hesaptaki, değeri değişecek filtre */
  d?: Degistirici;
  degerler?: string[];
  gorulen?: Set<string>;
}

const ozet = (x: string) => createHash('sha1').update(x).digest('base64url').slice(0, 16);
export const anahtarYap = (kural: string, parca: string) => ozet(`${kural}|${parca}`);
export const karariAnahtari = (nesneId: string | null, b: { kural: string; anahtar: string }) => `${nesneId ?? '*'}|${b.kural}|${b.anahtar}`;
const kucult = (x: string) => x.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
const say = (n: number) => n.toLocaleString('tr-TR');


/** Satır ve farklı değer sayısı girmez: veri arttıkça işaret düşmesin */
const alanOzelligi = (f: ModelAlani): Record<string, string> => ({
  Tablolar: [...f.tablolar].sort().join(', '),
  ...(f.sayisal === undefined ? {} : { Tür: f.sayisal ? 'sayısal' : 'metin' }),
  ...(f.tarih === undefined ? {} : { 'Tarih etiketi': f.tarih === 'tarih' ? 'gün' : f.tarih === 'zaman' ? 'gün ve saat' : 'yok' }),
});

export function denetle(icerik: AppIcerik, ayar: DenetimAyari = VARSAYILAN_AYAR): DenetimCiktisi {
  return new Denetim(icerik, ayar).calistir();
}

class Denetim {
  private readonly tanimlar: DegiskenTanimlari;
  private readonly sistemDegisken: Set<string>;
  private readonly degiskenAdlari: Map<string, string>;
  private readonly model?: ModelGrafi;
  private readonly lim: Limitler;
  private readonly kapali: Set<string>;
  private readonly bulgular = new Map<string, Bulgu>();
  private readonly isler = new Map<string, ModelIsi>();
  private readonly ifadeOzet: IfadeOzet[] = [];
  private readonly ifadeler: Ifade[] = [];
  private readonly kutuphaneAdlari: Set<string>;
  private readonly kullanilanDegisken = new Set<string>();
  private readonly kullanim: AlanKullanimi;
  private cozulemeyen = 0;
  private readonly degiskenTanimlari: Record<string, string> = {};

  constructor(
    private readonly ic: AppIcerik,
    private readonly ayar: DenetimAyari,
  ) {
    this.tanimlar = new Map(ic.degiskenler.map((d) => [d.ad, d.tanim]));
    this.degiskenAdlari = new Map(ic.degiskenler.map((d) => [d.ad.toLowerCase(), d.ad]));
    this.sistemDegisken = new Set(ic.degiskenler.filter((d) => d.sistem).map((d) => d.ad));
    if (ic.model?.alanlar.length) this.model = new ModelGrafi(ic.model);
    this.kullanim = new AlanKullanimi((ad) => !!this.model?.tablolar(ad).length);
    this.lim = { ...VARSAYILAN_LIMIT, ...ayar.limit };
    this.kapali = new Set(ayar.kapali);
    this.kutuphaneAdlari = new Set([...ic.anaOlculer, ...ic.anaBoyutlar].map((x) => x.ad));
  }

  calistir(): DenetimCiktisi {
    const nesneler = this.ic.nesneler.map((n) => this.degiskenliBoyutlar(n));
    for (const n of nesneler) this.nesne(n);
    const ek = [...this.kullanilmayanAnaOgeler(nesneler).map((n) => this.degiskenliBoyutlar(n)), ...this.degiskenNesneleri(), ...this.yerImiNesneleri()];
    for (const n of ek) this.nesne(n);
    nesneler.push(...ek);
    this.nesnelerArasi();
    for (const n of nesneler) this.nesneAyarlari(n);
    for (const n of nesneler) this.gizlenenBos(n);
    const ifSay = new Map<string, number>();
    for (const i of this.ifadeOzet) ifSay.set(i.nesneId, (ifSay.get(i.nesneId) ?? 0) + 1);
    const ozetle = (n: HamNesne): NesneOzet => ({
      id: n.id, tip: n.tip, baslik: this.duzBaslik(n.baslik), sayfaId: n.sayfaId, sayfa: n.sayfa, anaNesne: n.anaNesne, grup: n.grup,
      boyutlar: n.boyutlar.map((b) => b.etiket || b.alanlar.join(' / ')),
      boyutTanim: this.boyutTanimlari(n),
      ifadeSayisi: ifSay.get(n.id) ?? 0,
      ozellik: n.boyutlar.length || n.hiperkup ? { Boyutlar: n.boyutlar.flatMap((b) => b.alanlar).join(', '), 'Ölçü sayısı': String(n.ifadeler.filter((i) => i.yer === 'Ölçü').length) } : undefined,
    });
    const alanlar = this.alanKurallari(nesneler);
    this.duzeltmeler();
    return {
      nesneler: [...this.ogeler(nesneler, nesneler.map(ozetle)), ...alanlar],
      ifadeler: this.ifadeOzet,
      bulgular: [...this.bulgular.values()],
      modelIsleri: [...this.isler.values()].sort((a, b) => b.nesneler.length - a.nesneler.length || a.parca.localeCompare(b.parca, 'tr')),
      cozulemeyen: this.cozulemeyen,
      degiskenTanimlari: this.degiskenTanimlari,
    };
  }

  /** = ile başlamayan ama değişken içeren boyut ($(vBoyut), [$(vAlan)]) da ifade olarak okunur; değişken açılınca alan adı ya da hesap çıkar */
  private degiskenliBoyutlar(n: HamNesne): HamNesne {
    const l = n.boyutlar.flatMap((b, x) => b.alanlar.filter((a) => a.includes('$(') && !a.trimStart().startsWith('=')).map((a) => ({ yer: 'Boyut' as const, metin: a, konum: n.grup ? undefined : `Boyut ${x + 1}: ${b.etiket ?? a}`, etiket: b.etiket, kutuphane: b.kutuphane })));
    return l.length ? { ...n, ifadeler: [...n.ifadeler, ...l] } : n;
  }
  /** Değişken içeren boyutların yazımı; ekranda katman katman açılır */
  private boyutTanimlari(n: HamNesne): NesneOzet['boyutTanim'] {
    const l = n.boyutlar.flatMap((b) => b.alanlar.filter((a) => a.includes('$(')).map((a) => ({ ad: b.etiket || a, tanim: a })));
    l.forEach((x) => this.tanimTopla(x.tanim));
    return l.length ? l : undefined;
  }
  /** Ekranın metni açabilmesi için kullandığı değişkenlerin tanımları */
  private tanimTopla(metin: string): string[][] {
    const ad = metin.includes('$(') ? katmanlar(metin, this.tanimlar).ad : [];
    for (const v of ad.flat()) this.degiskenTanimlari[v] = this.tanimlar.get(v)!;
    return ad;
  }

  /**
   * Sayfada durmayan öğeler (ana öğe, değişken, yer imi), bulgusu olmasa da listelenir. Nesnelerde kullanılanların
   * bulguları kullanıldıkları nesnede yazılıdır; burada tanımları ve kullanıldıkları yerler vardır.
   */
  private ogeler(ham: HamNesne[], ozetler: NesneOzet[]): NesneOzet[] {
    const olcu = new Map<string, Set<string>>();
    const boyut = new Map<string, Set<string>>();
    const degisken = new Map<string, Set<string>>();
    const gorsel = new Map<string, Set<string>>();
    const ekle = (m: Map<string, Set<string>>, ad: string | undefined, id: string) => ad !== undefined && m.set(ad, (m.get(ad) ?? new Set()).add(id));
    for (const n of ham) {
      for (const i of n.ifadeler) if (i.yer !== 'Boyut') ekle(olcu, i.kutuphane, n.id);
      for (const b of n.boyutlar) ekle(boyut, b.kutuphane, n.id);
      ekle(gorsel, n.anaNesne, n.id);
    }
    for (const i of this.ifadeOzet) for (const v of i.degiskenler ?? []) ekle(degisken, v, i.nesneId);
    // $() olmadan adıyla yazılan değişkenler
    for (const i of this.ifadeler) icerir(i.kok, (x) => (x.k === 'alan' && this.degiskenAdi(x) && ekle(degisken, x.ad, i.nesne.id), false));
    // kendisi denetlenmeyen değişken ya da ana ölçünün içinde geçenler
    const tanimda = (id: string, metin: string) => {
      for (const v of ac(metin, this.tanimlar).degiskenler) ekle(degisken, v, id);
    };
    for (const d of this.ic.degiskenler) if (!d.sistem) tanimda(`degisken:${d.ad}`, d.tanim);
    for (const o of this.ic.anaOlculer) tanimda(`olcu:${o.id}`, o.ifade);
    for (const b of this.ic.anaBoyutlar) b.alanlar.forEach((a) => tanimda(`boyut:${b.id}`, a));

    const m = new Map(ozetler.map((n) => [n.id, n]));
    const oge = (id: string, o: Pick<NesneOzet, 'tip' | 'baslik' | 'sayfa' | 'grup'>, ek: Partial<NesneOzet>, kul?: Set<string>) => {
      this.tanimTopla(ek.tanim ?? '');
      m.set(id, { boyutlar: [], ifadeSayisi: 0, ...m.get(id), id, ...o, ...ek, kullanan: [...(kul ?? [])].filter((x) => x !== id) });
    };
    for (const o of this.ic.anaOlculer) oge(`olcu:${o.id}`, { tip: 'ana ölçü', baslik: o.ad, sayfa: 'Ana ölçüler', grup: 'anaOlcu' }, { tanim: o.ifade }, olcu.get(o.ad));
    for (const b of this.ic.anaBoyutlar) oge(`boyut:${b.id}`, { tip: 'ana boyut', baslik: b.ad, sayfa: 'Ana boyutlar', grup: 'anaBoyut' }, { tanim: b.alanlar.join('\n') }, boyut.get(b.ad));
    for (const n of ozetler) if (n.grup === 'anaNesne') m.set(n.id, { ...n, kullanan: [...(gorsel.get(n.id) ?? [])] });
    for (const d of this.ic.degiskenler) if (!d.sistem) oge(`degisken:${d.ad}`, { tip: 'değişken', baslik: d.ad, sayfa: 'Değişkenler', grup: 'degisken' }, { tanim: d.tanim }, degisken.get(d.ad));
    for (const y of this.ic.yerImleri) oge(`yerimi:${y.id}`, { tip: 'yer imi', baslik: y.ad, sayfa: 'Yer imleri', grup: 'yerImi' }, { secimler: y.secimler, aciklama: y.aciklama });
    return [...m.values()];
  }

  private duzBaslik(x: string) {
    return x.startsWith('=') ? kes(x, 80) : x;
  }

  /** Hiçbir nesnede kullanılmayan ana ölçü ve boyutlar (kullanılanlar nesnenin içinde denetlenir) */
  private kullanilmayanAnaOgeler(nesneler: HamNesne[]): HamNesne[] {
    const k = new Set<string>();
    for (const n of nesneler) {
      for (const i of n.ifadeler) if (i.kutuphane) k.add(i.kutuphane);
      for (const b of n.boyutlar) if (b.kutuphane) k.add(b.kutuphane);
    }
    const bos = { hiperkup: false, hesaplamaKosulu: false, kolon: 0 };
    return [
      ...this.ic.anaOlculer.filter((o) => !k.has(o.ad)).map((o): HamNesne => ({ ...bos, id: `olcu:${o.id}`, grup: 'anaOlcu', sayfa: 'Ana ölçüler', tip: 'ana ölçü', baslik: o.ad, boyutlar: [], ifadeler: [{ yer: 'Ölçü', etiket: o.ad, metin: o.ifade }] })),
      ...this.ic.anaBoyutlar.filter((b) => !k.has(b.ad)).map((b): HamNesne => ({ ...bos, id: `boyut:${b.id}`, grup: 'anaBoyut', sayfa: 'Ana boyutlar', tip: 'ana boyut', baslik: b.ad, boyutlar: [{ etiket: b.ad, alanlar: b.alanlar }], ifadeler: b.alanlar.filter((a) => a.startsWith('=')).map((a) => ({ yer: 'Boyut' as const, etiket: b.ad, metin: a })) })),
    ];
  }

  /** Yer iminde hesaplanan alan ya da = ile başlayan arama varsa ifade olarak denetlenir; düz alanların modelde olup olmadığına bakılır */
  private yerImiNesneleri(): HamNesne[] {
    return this.ic.yerImleri.map((y) => ({
      id: `yerimi:${y.id}`, grup: 'yerImi' as const, tip: 'yer imi', baslik: y.ad, sayfa: 'Yer imleri', hiperkup: false, hesaplamaKosulu: false, kolon: 0,
      boyutlar: y.secimler.map((x) => ({ alanlar: [x.alan] })),
      ifadeler: y.secimler.flatMap((x) => [
        ...(x.alan.trimStart().startsWith('=') ? [{ yer: 'Boyut' as const, metin: x.alan }] : []),
        ...(x.arama?.trimStart().startsWith('=') ? [{ yer: 'Arama' as const, etiket: x.alan, metin: x.arama }] : []),
      ]),
    }));
  }

  /** = ile başlayan değişkenler ve hiçbir ifadede açılmayanlardan hesap içerenler kendi başına denetlenir */
  private degiskenNesneleri(): HamNesne[] {
    return this.ic.degiskenler
      .filter((d) => {
        if (d.sistem || !d.tanim.trim()) return false;
        if (d.tanim.trimStart().startsWith('=')) return true;
        if (this.kullanilanDegisken.has(d.ad) || /\$[1-9]/.test(d.tanim)) return false;
        try {
          return icerir(ayristir(ac(d.tanim, this.tanimlar).metin), (x) => toplamMi(x) || fnMi(x, 'aggr'));
        } catch {
          return false;
        }
      })
      .map((d) => ({
        id: `degisken:${d.ad}`, grup: 'degisken' as const, tip: 'değişken', baslik: d.ad, sayfa: 'Değişkenler', hiperkup: false, hesaplamaKosulu: false, kolon: 0, boyutlar: [],
        ifadeler: [{ yer: 'Değişken' as const, etiket: d.ad, metin: d.tanim }],
      }));
  }

  // ---------- kayıt ----------
  private bulgu(kural: string, i: Ifade, d: { s: number; e: number }, aciklama: string, ek: Ek = {}) {
    if (this.kapali.has(kural)) return;
    const metin = i.acik.metin.slice(d.s, d.e);
    const parca = goster(metin, i.acik.yt);
    const kapsayan = i.acik.parcalar.find((p) => p.degisken && p.s <= d.s && p.e >= d.e && p.e > p.s);
    // goster() yer tutucuları uzattığı için ekrandaki konum yeniden hesaplanır
    const bas = goster(i.acik.metin.slice(0, d.s), i.acik.yt).length;
    const tasinmaz = ek.is && this.tasinmaz(ek.is, d, i);
    if (AGIR.has(kural) || (kural === 'E9' && /\baggr\s*\(/i.test(metin))) {
      const kalkan = this.kaldirilanSecim(d, i);
      if (kalkan) {
        ek = { ...ek, onem: 'kritik' };
        aciklama += ` Set ${kalkan}; kullanıcının bu seçimi hesaplamayı hızlandırmaz.`;
      }
    }
    this.ekle(kural, i.nesne.id, i.no, parca, aciklama, { ...ek, is: tasinmaz ? undefined : ek.is, tasinmaz, kimlik: ek.kimlik ?? this.normMetin(metin, i) }, { bas, son: bas + parca.length, degisken: kapsayan?.degisken });
  }

  /** Seçime bağlı hesap modele taşınamaz: seçim fonksiyonu, $(=…), = ile başlayan değişken ya da seçimle değişen toplam */
  private tasinmaz(t: IsTanimi, d: { s: number; e: number }, i: Ifade): Bulgu['tasinmaz'] {
    if (t.toplam) return !this.secimsizToplam(t.toplam) ? 'secim' : this.model?.yetkisiz ? undefined : 'yetki';
    if (t.kaynak === null || t.tur === 'Alan taşıma' || t.tur === 'İlişki' || t.tur === 'Özet tablo') return undefined;
    const { s, e } = t.kaynak ?? d;
    const x = i.acik.metin.slice(s, e);
    if (x.includes('\uE000')) return 'secim';
    for (const m of x.matchAll(/[\p{L}_][\p{L}\p{N}_.]*/gu)) {
      if (F.SECIM.has(m[0].toLowerCase()) && /^\s*\(/.test(x.slice(m.index! + m[0].length))) return 'secim';
      if (this.tanimlar.get(m[0])?.trimStart().startsWith('=') && !this.model?.var(m[0])) return 'secim';
    }
    return undefined;
  }
  /**
   * Ağır hesabın seti seçimi kaldırıyor mu: {1…} ya da <Alan=>. Dar seçimde 9 ms süren Aggr, seçim kaldırılınca 5,5 sn sürdü (P46).
   * Yalnız dönem alanı boşaltılmışsa (<Ay=>) sayılmaz: önceki dönem hesabında olağandır, öteki seçimler kayıtları yine daraltır
   */
  private kaldirilanSecim(d: { s: number; e: number }, i: Ifade): string | undefined {
    const neden = (k?: Kume): string | undefined => {
      if (k?.terimler.some((t) => t.kimlik === '1')) return '{1} ile bütün seçimleri yok sayıyor';
      const alanlar = [...new Set((k?.terimler ?? []).flatMap((t) => t.d).filter((x) => !x.ogeler.length && x.alanYt === undefined && !zamanAdi(x.alan) && ['degil', undefined].includes(this.model?.tarihTuru(x.alan))).map((x) => x.alan))];
      return alanlar.length ? `${alanlar.join(', ')} seçimini kaldırıyor` : undefined;
    };
    let out: string | undefined;
    const gez = (x: Dugum, ust?: string): void => {
      if (out || x.e < d.s || x.s > d.e) return;
      const kendi = x.k === 'kumeli' || toplamMi(x) ? neden(x.kume) : undefined;
      // Aggr'ın dışındaki set içteki toplama geçmez; kayıtları okuyan içteki toplamdır
      const gecerli = x.k === 'kumeli' ? (kendi ?? ust) : toplamMi(x) ? (kendi ?? (x.kume ? undefined : ust)) : ust;
      if (toplamMi(x) && gecerli && !x.a.some((y) => icerir(y, (z) => fnMi(z, 'aggr')))) out = gecerli;
      else cocuklar(x).forEach((y) => gez(y, fnMi(x, 'aggr') ? undefined : gecerli));
    };
    gez(i.kok);
    return out;
  }
  /** {1} ya da yalnız sabit değerli {1<…>} */
  private secimsizKume(k?: Kume): boolean {
    return !!k?.terimler.length && k.terimler.every((t) => t.kimlik === '1' && t.d.every((d) => d.alanYt === undefined && d.op !== '' && d.ogeler.every((o) => o.t === 'deger' && !o.v.includes('\uE000') && !(o.q === 'cift' && o.v.trimStart().startsWith('=')))));
  }
  /** Bütün toplamları seçimden bağımsız */
  private secimsizToplam(d: Dugum): boolean {
    let var_ = false;
    const gez = (x: Dugum): boolean => {
      if (x.k === 'yt' || (x.k === 'fn' && F.SECIM.has(x.ad))) return false;
      if (x.k === 'alan' && this.degiskenAdi(x) && this.tanimlar.get(x.ad)!.trimStart().startsWith('=')) return false;
      if (toplamMi(x)) {
        var_ = true;
        // Sum(Aggr(…)): içteki toplam da bağımsız olmalı
        return this.secimsizKume(x.kume) && x.a.every(gez);
      }
      return cocuklar(x).every(gez);
    };
    return gez(d) && var_;
  }

  private normMetin(x: string, i: Ifade): string {
    try {
      return yaz(ayristir(x), { yt: i.acik.yt, bicim: 'norm' });
    } catch {
      return goster(x, i.acik.yt).replace(/\s+/g, ' ').trim();
    }
  }

  private ekle(kural: string, nesneId: string, ifade: number | undefined, parca: string, aciklama: string, ek: Ek, yer: Pick<Bulgu, 'bas' | 'son' | 'degisken'> = {}) {
    if (this.kapali.has(kural)) return;
    const onem = this.ayar.onem[kural] ?? ek.onem ?? KURAL.get(kural)!.onem;
    const anahtar = anahtarYap(kural, ek.kimlik ?? parca);
    const id = ozet(`${nesneId}|${ifade ?? ''}|${kural}|${anahtar}`);
    if (!this.bulgular.has(id)) this.bulgular.set(id, { id, kural, onem, nesneId, ifade, parca, aciklama, oneri: ek.oneri, oneriler: ek.oneriler, oneriYok: ek.oneriYok, anahtar, boyut: ek.boyut, ilgili: ek.ilgili, tasinmaz: ek.tasinmaz, ...yer, ...this.oncelik(kural, ek) });
    if (ek.is) this.isEkle(ek.is, kural, onem, nesneId, id, parca, ek.kimlik ?? parca);
  }

  private oncelik(id: string, ek: Ek): Pick<Bulgu, 'fayda' | 'kolaylik' | 'oncelik'> {
    const k = KURAL.get(id)!;
    if (!k.fayda || !k.kolaylik) return {};
    const hazir = !!ek.oneri || !!ek.oneriler?.some((o) => o.parcalar.length && o.parcalar.every((p) => !p.duz));
    const fayda = this.ayar.fayda[id] ?? bulguFaydasi(k.fayda, k.onem, ek.onem ?? k.onem);
    const kolaylik = this.ayar.kolaylik[id] ?? bulguKolayligi(k.kolaylik, hazir, !!ek.oneriYok);
    return { fayda, kolaylik, oncelik: oncelikBul(fayda, kolaylik) };
  }
  /** Tek yerden birlikte düzelen bulgular: aynı değişkenin ya da ana öğenin içinde, ya da aynı model işi */
  private duzeltmeler() {
    const is = new Map([...this.isler.values()].flatMap((x) => x.bulgular.map((b) => [b, x.anahtar] as const)));
    for (const b of this.bulgular.values()) {
      const i = b.ifade === undefined ? undefined : this.ifadeOzet[b.ifade];
      const yer = b.degisken ? `d|${b.degisken}` : i?.kutuphane ? `k|${i.yer === 'Boyut'}|${i.kutuphane}` : undefined;
      if (yer) b.duzeltme = `${yer}|${b.kural}|${b.anahtar}`;
      else if (b.kolaylik === 'zor' && is.has(b.id)) b.duzeltme = `is|${is.get(b.id)}|${b.kural}`;
    }
  }

  private isEkle(t: IsTanimi, kural: string, onem: Onem, nesneId: string, bulguId: string, parca: string, kimlik: string) {
    const anahtar = ozet(`is|${t.anahtar ?? kimlik}`);
    const x = this.isler.get(anahtar) ?? { anahtar, kural: [], onem, tur: t.tur, parca, script: t.script, not: t.not, alanlar: t.alanlar ?? [], nesneler: [], bulgular: [] };
    if (!x.kural.includes(kural)) x.kural.push(kural);
    if (!x.nesneler.includes(nesneId)) x.nesneler.push(nesneId);
    if (!x.bulgular.includes(bulguId)) x.bulgular.push(bulguId);
    const sira: Onem[] = ['kritik', 'uyari', 'bilgi'];
    if (sira.indexOf(onem) < sira.indexOf(x.onem)) x.onem = onem;
    this.isler.set(anahtar, x);
  }

  /** $(v) ile açılan, adıyla yazılan ve bunların tanımlarında geçen değişkenler */
  private girenDegiskenler(metin: string, acilan: string[]): string[] {
    const out = new Set<string>();
    const gez = (x: string) => {
      for (const m of x.matchAll(/[\p{L}_][\p{L}\p{M}\p{N}_.]*/gu)) {
        const v = this.degiskenAdlari.get(m[0].toLowerCase());
        // alanla aynı adı taşıyan değişken yalnız $(…) içinde değişkendir
        if (v === undefined || out.has(v) || (this.model?.var(m[0]) && x.slice(m.index! - 2, m.index!) !== '$(')) continue;
        out.add(v);
        gez(this.tanimlar.get(v)!);
      }
    };
    if (this.tanimlar.size) gez(metin);
    for (const v of acilan)
      if (!out.has(v)) {
        out.add(v);
        gez(this.tanimlar.get(v) ?? '');
      }
    return [...out].sort();
  }

  private kaynak(d: Dugum, i: Ifade): string {
    return goster(i.acik.metin.slice(d.s, d.e), i.acik.yt);
  }
  private duz(d: Dugum, i: Ifade): string {
    return yaz(d, { yt: i.acik.yt });
  }
  /** d'nin yazımı, içindeki aralıklar değiştirilmiş olarak */
  private degistir(d: { s: number; e: number }, i: Ifade, l: { s: number; e: number; yeni: string }[]): string {
    let x = i.acik.metin.slice(d.s, d.e);
    for (const y of [...l].sort((a, b) => b.s - a.s)) x = x.slice(0, y.s - d.s) + y.yeni + x.slice(y.e - d.s);
    return goster(x, i.acik.yt).trim();
  }
  private parantezSonrasi(d: Fn, i: Ifade): number {
    return i.acik.metin.indexOf('(', d.s) + 1;
  }
  private n(d: Dugum, i: Ifade): string {
    return yaz(d, { yt: i.acik.yt, bicim: 'norm' });
  }
  /** Aynı hesabı arayan bütün kurallar bununla karşılaştırır */
  private anlam(d: Dugum, i: Ifade): string {
    return yaz(d, { yt: i.acik.yt, bicim: 'anlam' });
  }
  /** aralık bir değişkenin açılımından mı geliyor */
  private degiskenden(i: Ifade, d: { s: number; e: number }): boolean {
    return i.acik.parcalar.some((p) => p.degisken && p.s <= d.s && p.e >= d.e && p.e > p.s);
  }

  // ---------- alanlar ----------
  /** x bir alan değil de değişken adı mı */
  private degiskenAdi(x: Alan): boolean {
    // $2: çağrıda verilmeyen parametre (K16), alan değil
    return x.q === 'ad' && (/^\$[1-9]$/.test(x.ad) || (!this.model?.var(x.ad) && this.tanimlar.has(x.ad)));
  }
  /** Set analysis dışındaki alanlar. toplamDisi: iç toplamların ve Aggr'ın içine girmez. */
  private alanlar(d: Dugum, toplamDisi = false): Alan[] {
    const out: Alan[] = [];
    const gez = (x: Dugum): void => {
      if (x.k === 'alan') {
        if (!this.degiskenAdi(x)) out.push(x);
        return;
      }
      if (x.k === 'fn') {
        if (F.ALAN_BILGI.has(x.ad)) return;
        if (toplamDisi && (F.TOPLAM.has(x.ad) || x.ad === 'aggr')) return;
        if (x.ad === 'aggr') return void (x.a[0] && gez(x.a[0]));
      }
      cocuklar(x).forEach(gez);
    };
    gez(d);
    return out;
  }
  private satirAlani(d: Dugum): boolean {
    return this.alanlar(d, true).length > 0;
  }

  // ---------- nesne ----------
  private nesne(n: HamNesne) {
    const goruldu = new Set<string>();
    if (this.model)
      for (const a of new Set(n.boyutlar.flatMap((b) => b.alanlar.map((x) => x.trim().replace(/^\[(.*)\]$/, '$1')))))
        if (a && !/^[=$]|\$\(/.test(a) && !this.model.var(a)) this.ekle('H1', n.id, undefined, a, `"${a}" alanı modelde yok${n.grup === 'yerImi' ? '; yer iminin bu seçimi uygulanmaz' : ''}.`, { kimlik: `alan|${a}` });
    for (const h of n.ifadeler) {
      if (!h.metin?.trim()) continue;
      const k = `${h.yer}|${h.etiket ?? ''}|${h.metin}`;
      if (goruldu.has(k)) continue;
      goruldu.add(k);
      const acik = ac(h.metin, this.tanimlar);
      acik.degiskenler.forEach((v) => this.kullanilanDegisken.add(v));
      const no = this.ifadeOzet.length;
      const gosterim = goster(acik.metin, acik.yt);
      const oz: IfadeOzet = { nesneId: n.id, yer: h.yer, etiket: h.etiket, konum: h.konum, metin: h.metin, kutuphane: h.kutuphane, acik: gosterim !== h.metin ? gosterim : undefined, degiskenler: acik.degiskenler.length ? acik.degiskenler : undefined };
      const kat = this.tanimTopla(h.metin);
      if (kat.length) oz.katman = kat.length;
      const dayandigi = this.girenDegiskenler(h.metin, acik.degiskenler);
      if (dayandigi.length) {
        oz.dayandigi = dayandigi;
        for (const v of dayandigi) this.degiskenTanimlari[v] = this.tanimlar.get(v)!;
      }
      this.ifadeOzet.push(oz);
      const i: Ifade = { no, ham: h, nesne: n, yer: h.yer, acik, kok: { k: 'bos', s: 0, e: 0 }, norm: '', anlam: '', birebir: gosterim.trim().replace(/^=\s*/, ''), etiket: h.etiket };
      for (const v of acik.tanimsiz) {
        const y = acik.yt.findIndex((t) => t.tur === 'bilinmeyen' && t.ad === v);
        const s = acik.metin.indexOf(`\uE000${y}\uE001`);
        this.bulgu('H1', i, { s, e: s + String(y).length + 2 }, `"${v}" adında bir değişken yok.`, { oneri: 'Değişken adını düzelt ya da değişkeni tanımla.' });
      }
      if (h.yer === 'Boyut' && this.alanAdiBoyut(i)) continue;
      // ondalık virgül noktaya çevrilir ki ifade ayrıştırılıp öbür kurallardan da geçebilsin
      const virgullu = this.ondalikDegisken(i);
      this.parantezsizDegisken(i);
      this.fazlaParametre(i);
      this.eksikParametre(i);
      const engine = virgullu ? undefined : this.ic.sozdizimi?.[h.metin];
      let hata: AyristirmaHatasi | undefined;
      try {
        i.kok = ayristir(acik.metin);
        i.norm = this.n(i.kok, i);
        i.anlam = this.anlam(i.kok, i);
      } catch (e) {
        if (!(e instanceof AyristirmaHatasi)) throw e;
        hata = e;
      }
      if (engine) this.bulgu('H1', i, { s: 0, e: acik.metin.length }, `Qlik ifadeyi kabul etmiyor: ${engine}`, { kimlik: `sozdizimi|${engine}` });
      if (hata) {
        if (!engine && !this.acilimlar(i, oz, hata)) {
          this.cozulemeyen++;
          oz.cozulemedi = hata.message;
          const m = acik.metin;
          this.bulgu(COZULEMEDI, i, { s: m.slice(hata.konum).trim() ? hata.konum : 0, e: m.length }, `${hata.message}. Bu ifade kuralların hiçbirinden geçmedi.`, { kimlik: gosterim.replace(/\s+/g, ' ').trim() });
        }
        continue;
      }
      if (i.kok.k === 'bos') continue;
      this.ifadeler.push(i);
      this.ifadeKurallari(i);
      if (!engine && acik.yt.length) this.acilimlar(i, oz);
    }
    this.renkTekrari(n);
  }

  /** = ile başlamayan boyut alan adıdır ("Müşteri Adı" gibi boşluklu da olabilir), kurallardan geçecek bir hesap yoktur. Açılmışı hesap gibi duruyorsa ifade sayılır */
  private alanAdiBoyut(i: Ifade): boolean {
    const x = i.acik.metin.trim();
    if (!x || x.startsWith('=') || x.includes('\uE000')) return false;
    const ad = x.replace(/^\[(.*)\]$/, '$1');
    const var_ = !!this.model?.var(ad);
    if (!var_ && ad === x && /[()+*&'"]/.test(x)) return false;
    if (this.model && !var_) this.bulgu('H1', i, { s: 0, e: i.acik.metin.length }, `"${ad}" alanı modelde yok${i.nesne.grup === 'yerImi' ? '; yer iminin bu seçimi uygulanmaz' : ''}.`, { kimlik: `alan|${ad}` });
    this.kullanim.ham(ad, i.nesne.id);
    return true;
  }

  /**
   * Sonucu ifadenin kendisine giren $(…) açılımları. Metin seçenin her olası metni ayrı ifade gibi denetlenir, metni üreten "dinamik ifade" olur.
   * Değer hesaplayan için yapılacak bir şey yok: dış ifade yer tutucuyla, içteki hesap altIfadeler'de denetlenir.
   * hata verildiyse ifade yer tutucuyla ayrıştırılamadı; true: nedeni açılım, ayrıştırılamayan sayılmaz.
   */
  private acilimlar(i: Ifade, oz: IfadeOzet, hata?: AyristirmaHatasi): boolean {
    const yt = [...i.acik.yt];
    const a = new Acilimlar(yt, this.tanimlar, (ad) => !!this.model?.tablolar(ad).length, (ad) => this.model?.sayisal(ad) === false);
    const yerler = hata ? this.sozcukYerindekiler(i.acik.metin, hata.konum) : ifadeYerindekiler(i.kok);
    const secilen = new Map<number, Acilim>();
    const ureten: number[] = [];
    for (const [no, yer] of yerler) {
      if (yt[no]?.tur === 'bilinmeyen') continue;
      const x = a.bul(no);
      if (x.tur === 'secen') {
        // sayı, tırnaklı değer ya da boş: yer tutucu yeterli
        if (hata || x.l!.some((m) => m.trim() && !/^\s*(-?[\d.]+|'[^']*')\s*$/.test(m))) secilen.set(no, x);
      } else if (x.tur === 'ureten' || yer === 'filtre') ureten.push(no);
    }
    a.degiskenler.forEach((v) => this.kullanilanDegisken.add(v));
    for (const v of a.eksik) this.bulgu('H1', i, { s: 0, e: i.acik.metin.length }, `Değişken adı çalışma anında kuruluyor; olası adlardan "${v}" tanımlı değil.`, { kimlik: `adli|${v}`, oneri: `${v} değişkenini tanımla.` });

    let gecen = 0;
    let bozuk: { metin: string; hata: string } | undefined;
    if (secilen.size) {
      const o = yerineKoy(i.acik.metin, secilen);
      const metinler = o.l.filter((x) => x.trim());
      const cok = o.n > EN_COK_METIN;
      if (o.n > 1) oz.olasi = { l: metinler.map((x) => goster(x, yt)), n: o.n };
      for (const m of metinler) {
        try {
          this.olasiIfade(i, m, yt, ayristir(m), [...secilen.keys()]);
          gecen++;
        } catch (e) {
          if (!(e instanceof AyristirmaHatasi)) throw e;
          bozuk ??= { metin: goster(m, yt), hata: e.message };
        }
      }
      if (cok) this.dinamikBulgu(i, [...secilen.keys()][0], `Açılımlar ${say(o.n)} ayrı ifade üretebiliyor; yalnız ilk ${EN_COK_METIN} tanesi denetlendi, kalanına elle bakılmalı.`, 'cok');
    }
    if (ureten.length) {
      const l = [...new Set(ureten.map((n) => kes(yt[n].ham, 60)))].join(', ');
      oz.dinamik = `${l} çalışma anında ifade metni üretiyor`;
      this.dinamikBulgu(i, ureten[0], `${l} ifadenin metnini çalışma anında üretiyor; ortaya ne çıkacağı önceden bilinemez. ${hata && !gecen ? 'Bu yüzden ifadenin kalanı da kurallardan geçirilemedi' : 'İfadenin kalanı denetlendi, bu parça denetlenmedi'}; elle bakılmalı.`, 'ureten');
      // dışı ayrıştırılamasa da $(=…) içindeki hesaplara bakılır
      if (hata && !gecen) this.altIfadeler(i);
      return true;
    }
    // öteki yazımlar geçti: bozuk olan yalnız o seçimde hata verir. Boş seçenek (If'in yazılmayan dalı) sayılmaz
    if (bozuk && gecen) {
      this.cozulemeyen++;
      this.bulgu(COZULEMEDI, i, { s: 0, e: i.acik.metin.length }, `$(…) açılımının olası metinlerinden biri ayrıştırılamadı: ${kes(bozuk.metin, 120)} (${bozuk.hata}).`, { kimlik: `olasi|${bozuk.metin}` });
    }
    return gecen > 0;
  }

  /** Ayrıştırılamayan metinde tek başına duran yer tutucular. Hatanın olduğu yerdeki, değer hesaplıyor görünse de metin üretiyordur */
  private sozcukYerindekiler(metin: string, konum: number): Map<number, 'ifade' | 'filtre'> {
    const out = new Map<number, 'ifade' | 'filtre'>();
    try {
      const l = sozcukler(metin);
      l.forEach((x, n) => x.t === 'yt' && out.set(Number(x.v), x.s === konum || l[n + 1]?.s === konum ? 'filtre' : 'ifade'));
    } catch {
      for (const m of metin.matchAll(/\uE000(\d+)\uE001/g)) out.set(Number(m[1]), 'ifade');
    }
    return out;
  }

  private dinamikBulgu(i: Ifade, no: number, aciklama: string, kimlik: string) {
    const s = Math.max(0, i.acik.metin.indexOf(`\uE000${no}\uE001`));
    this.bulgu(DINAMIK, i, { s, e: s + String(no).length + 2 }, aciklama, { kimlik: `${kimlik}|${i.acik.yt[no]?.ham ?? ''}` });
  }

  /** Bir olası yazım: kurallardan geçer, bulguları yazıldığı ifadede aranıp işaretlenir */
  private olasiIfade(i: Ifade, metin: string, yt: YerTutucu[], kok: Dugum, secilen: number[]) {
    if (kok.k === 'bos') return;
    const ozgun = goster(metin, yt);
    // değişken '': metnin parçaları özgün yazımla eşleşmez, ozgunYazim bilinmiyor der
    const acik: Acilmis = { ozgun, metin, yt, parcalar: [{ s: 0, e: metin.length, os: 0, oe: ozgun.length, degisken: '' }], degiskenler: i.acik.degiskenler, tanimsiz: [], fazla: [], eksik: [] };
    const alt: Ifade = { ...i, acik, kok, norm: '', anlam: '', birebir: ozgun };
    alt.norm = this.n(kok, alt);
    alt.anlam = this.anlam(kok, alt);
    const once = new Set(this.bulgular.keys());
    this.ifadeKurallari(alt);
    const tumu = goster(i.acik.metin, i.acik.yt);
    const taban = Math.max(0, Math.min(...secilen.map((n) => tumu.indexOf(yt[n].ham))));
    this.yerlestir(once, (p) => (tumu.indexOf(p, taban) >= 0 ? tumu.indexOf(p, taban) : tumu.indexOf(p)));
  }
  /** Başka metinde bulunan yeni bulguların ekrandaki yeri */
  private yerlestir(once: Set<string>, bul: (parca: string) => number) {
    for (const [k, b] of this.bulgular) {
      if (once.has(k)) continue;
      const p = b.parca ? bul(b.parca) : -1;
      b.bas = p >= 0 ? p : undefined;
      b.son = p >= 0 ? p + b.parca.length : undefined;
    }
  }

  /** I3: renk ifadesi nesnenin bir ölçüsünü yeniden hesaplıyor */
  private renkTekrari(n: HamNesne) {
    const l = this.ifadeler.filter((i) => i.nesne === n);
    const olculer = n.ifadeler.filter((x) => x.yer === 'Ölçü');
    const kolon = new Map<string, number>();
    for (const i of l) {
      if (i.yer !== 'Ölçü' || !icerir(i.kok, toplamMi) || kolon.has(i.anlam)) continue;
      const o = this.ifadeOzet[i.no];
      const no = Number(/^Ölçü (\d+)/.exec(o.konum ?? '')?.[1]) || olculer.findIndex((x) => x.metin === o.metin) + 1;
      kolon.set(i.anlam, no);
    }
    if (!kolon.size) return;
    for (const i of l) {
      if (i.yer !== 'Renk/öznitelik') continue;
      const ayni: { d: Dugum; no: number }[] = [];
      const gez = (d: Dugum): void => {
        const no = kolon.get(this.anlam(d, i));
        if (no) ayni.push({ d, no });
        else cocuklar(d).forEach(gez);
      };
      gez(i.kok);
      if (!ayni.length) continue;
      const bas = /^\s*=/.exec(i.acik.metin)?.[0].length ?? 0;
      this.bulgu('I3', i, ayni[0].d, `Renk ifadesi ${[...new Set(ayni.map((x) => x.no))].join(', ')}. ölçüdeki hesaplamayı yeniden yapıyor.`, {
        oneri: this.degistir({ s: bas, e: i.acik.metin.length }, i, ayni.map(({ d, no }) => ({ s: d.s, e: d.e, yeni: `Column(${no})` }))),
      });
    }
  }

  private ifadeKurallari(i: Ifade) {
    const { kok } = i;
    const n = i.nesne;
    this.eksikAlanlar(kok, i);
    this.gez(kok, i, {});
    this.kullanimEkle(kok, i);
    this.degiskenKurallari(i);
    this.altIfadeler(i);
    if (i.yer === 'Boyut') this.boyutKurallari(i);
    if (i.yer === 'Ölçü') {
      this.olcuAyarlari(i);
      if (!METIN_NESNESI.test(n.tip)) this.metneCevrilmis(kok, i);
      if (n.hiperkup) this.toplamasizAlan(i);
      this.tekrarliHesap(i);
      this.ayniKume(i);
    }
    if (['Başlık/metin', 'Gösterme koşulu', 'Hesaplama koşulu'].includes(i.yer) || (i.yer === 'Renk/öznitelik' && n.hiperkup && !this.ifadeOzet[i.no].konum?.startsWith('Liste alanı'))) this.toplamasizAlan(i);
    if (i.yer === 'Hesaplama koşulu' || i.yer === 'Gösterme koşulu') {
      const t = this.ilkToplam(kok);
      if (t) {
        const aggr = icerir(kok, (x) => fnMi(x, 'aggr'));
        const alan = this.alanlar(t)[0]?.ad ?? 'Alan';
        this.bulgu('I2', i, t, `${i.yer} veri üzerinde ${t.ozgunAd} hesaplıyor${aggr ? ' ve Aggr kuruyor' : ''}.`, {
          onem: aggr ? 'kritik' : undefined,
          oneri: t.ad === 'count' ? `GetPossibleCount(${alanYaz(alan)})` : undefined,
        });
      }
    }
  }

  private kullanimEkle(kok: Dugum, i: Ifade) {
    this.kullanim.ifade(kok, i.nesne.id, i.yer === 'Boyut', (x) => this.degiskenAdi(x), (d) => this.n(d, i));
  }

  private ilkToplam(d: Dugum): Fn | undefined {
    if (toplamMi(d) || fnMi(d, 'aggr')) return d;
    for (const c of cocuklar(d)) {
      const r = this.ilkToplam(c);
      if (r) return r;
    }
    return undefined;
  }

  /** $(=...) içindeki ifadeler ve set analysis'teki hesaplı aramalar: kendi başına denetlenir */
  private altIfadeler(i: Ifade) {
    for (const y of i.acik.yt) {
      if (y.tur !== 'ifade' || !y.ifade) continue;
      this.altIfade(y.ifade, i, y.ham);
    }
  }
  private altIfade(metin: string, i: Ifade, ham: string) {
    const acik = ac(metin, this.tanimlar);
    acik.degiskenler.forEach((v) => this.kullanilanDegisken.add(v));
    this.eksikParametre({ ...i, acik });
    let kok: Dugum;
    try {
      kok = ayristir(acik.metin);
    } catch {
      return;
    }
    if (kok.k === 'bos') return;
    // bulgular ana ifadeye yazılır; konum özgün $(=...) yazımı içinde aranır
    const alt: Ifade = { ...i, acik, kok, norm: '', anlam: '' };
    const once = new Set(this.bulgular.keys());
    this.eksikAlanlar(kok, alt);
    this.gez(kok, alt, { tekSefer: true });
    this.kullanimEkle(kok, alt);
    const tumu = goster(i.acik.metin, i.acik.yt);
    const taban = tumu.indexOf(ham);
    this.yerlestir(once, (p) => (taban < 0 ? -1 : tumu.indexOf(p, taban)));
  }

  // ---------- H1 ----------
  private eksikAlanlar(kok: Dugum, i: Ifade) {
    if (!this.model) return;
    const etiketler = new Set([...i.nesne.ifadeler.map((x) => x.etiket), ...i.nesne.boyutlar.map((b) => b.etiket)].filter(Boolean) as string[]);
    const bak = (ad: string, d: { s: number; e: number }, kumede: boolean) => {
      if (!ad || ad.includes('\uE000') || this.model!.var(ad)) return;
      if (!kumede && (this.tanimlar.has(ad) || etiketler.has(ad) || this.kutuphaneAdlari.has(ad))) return;
      if (kumede && this.ic.anaBoyutlar.some((b) => b.ad === ad)) return;
      const b = this.model!.benzer(ad);
      this.bulgu('H1', i, d, `"${ad}" alanı modelde yok${b ? `; modelde "${b}" var (büyük/küçük harf farkı)` : ''}${kumede && this.tanimlar.has(ad) ? '; aynı adda bir değişken var, set analysis içinde $(…) ile yazılmalı' : ''}.${kumede ? ' Qlik bu filtre için hata vermez, filtre uygulanmaz.' : ''}`, {
        kimlik: `alan|${ad}`,
        oneri: b ? alanYaz(b) : undefined,
      });
    };
    const kume = (k?: Kume) => {
      for (const t of k?.terimler ?? [])
        for (const d of t.d) {
          if (d.alanYt === undefined) bak(d.alan, { s: d.s, e: d.e }, true);
          for (const o of d.ogeler) {
            if (o.t === 'alan') bak(o.ad, o, true);
            if (o.t === 'pe') {
              if (o.alan) bak(o.alan, o, true);
              kume(o.kume);
            }
          }
        }
    };
    const gez = (x: Dugum) => {
      if (x.k === 'alan') return bak(x.ad, x, false);
      if (x.k === 'kumeli') kume(x.kume);
      if (x.k === 'fn') {
        kume(x.kume);
        if (Array.isArray(x.total)) for (const t of x.total) bak(t, x, true);
        if (x.ad === 'aggr') {
          if (x.a[0]) gez(x.a[0]);
          x.a.slice(1).forEach((b) => gez(b.k === 'liste' ? b.a[0] : b));
          return;
        }
      }
      cocuklar(x).forEach(gez);
    };
    gez(kok);
  }

  // ---------- ağaç gezisi ----------
  private gez(d: Dugum, i: Ifade, c: Ctx): void {
    if (d.k === 'kumeli') this.kumeKurallari(d.kume, i, c);
    if (d.k === 'iki') this.islecKurallari(d, i);
    if (d.k === 'iki' || d.k === 'fn') this.parametreler(d, i, c);
    if (d.k === 'fn') {
      if (d.kume) this.kumeKurallari(d.kume, i, c, d);
      this.fonksiyonKurallari(d, i, c);
      if (d.ad === 'aggr') {
        this.aggrKurallari(d, i, c);
        if (d.a[0]) this.gez(d.a[0], i, { ...c, agg: undefined, aggr: d, ifRapor: false });
        d.a.slice(1).forEach((b) => b.k !== 'alan' && b.k !== 'liste' && this.gez(b, i, { ...c, agg: undefined, aggr: d }));
        return;
      }
      if (F.TOPLAM.has(d.ad)) {
        if (c.agg && !d.total) this.bulgu('H5', i, c.agg, `${c.agg.ozgunAd}(…) içinde ${d.ozgunAd}(…) var, arada Aggr yok.`, this.icToplamOnerisi(c.agg, d, i));
        this.toplamKurallari(d, i, c);
        d.a.forEach((x) => this.gez(x, i, { ...c, agg: d, ifRapor: false }));
        return;
      }
    }
    if (d.k === 'iki' && d.op === '&') {
      if (c.agg && !this.sadeceBicim(d, c.agg, c)) {
        const alanlar = this.alanlar(d, true).map((a) => a.ad);
        if (alanlar.length) {
          const ayrac = this.birlesim(d).some((x) => x.k === 'metin' && x.v.trim());
          const farkli = [...new Set(alanlar)];
          this.bulgu('B2', i, d, `${c.agg.ozgunAd} içinde ${farkli.join(' ve ')} her kayıtta birleştiriliyor${ayrac || farkli.length < 2 ? '' : '; ayraç yok, farklı kayıtlar aynı görünebilir'}.`, {
            is: { tur: 'Anahtar', script: `AutoNumber(${farkli.map(alanYaz).join(" & '|' & ")}) as [Yeni_Anahtar]`, alanlar: farkli },
          });
        }
        this.birlesim(d).forEach((x) => this.gez(x, i, c));
        return;
      }
    }
    if (d.k === 'iki' && (d.op === '=' || d.op === '<>')) this.ondalikEsitlik(d, i);
    if (d.k === 'fn' && (d.ad === 'if' || d.ad === 'pick') && !c.agg && !c.tekSefer && !c.rangeRapor && this.pivotToplami(d, i)) c = { ...c, rangeRapor: true, pivot: d };
    if (d.k === 'fn' && F.RANGE.has(d.ad) && !c.agg && !c.tekSefer && !c.rangeRapor && this.rangeHesaplari(d, i)) c = { ...c, rangeRapor: true };
    if (!c.agg && !c.tekSefer && !c.rangeRapor && ((d.k === 'fn' && (F.YEDEK.has(d.ad) || F.ESLESTIRME.has(d.ad)) && this.yedekHesaplar(d, i)) || (d.k === 'iki' && (d.op === '+' || d.op === '-') && this.carpimSecme(d, i)))) c = { ...c, rangeRapor: true };
    if (d.k === 'iki' && (d.op === 'and' || d.op === 'or') && !c.agg && !c.tekSefer && !c.kisaDevre) c = { ...c, kisaDevre: this.kisaDevre(d, i) };
    if (this.kosulKurallari(d, i, c)) c = { ...c, ifRapor: true };
    if ((d.k === 'tek' && d.op === '-') || fnMi(d, 'fabs') || (d.k === 'iki' && d.op === '*' && (eksiBir(d.l) || eksiBir(d.r)))) c = { ...c, eksi: true };
    if (d.k === 'iki' && d.op === '-') {
      this.gez(d.l, i, c);
      return this.gez(d.r, i, { ...c, eksi: true });
    }
    cocuklar(d).forEach((x) => this.gez(x, i, c));
  }

  /** H7: Sum(A)=Sum(B) ya da Sum(A)-Sum(B)=0 */
  private ondalikEsitlik(d: Extract<Dugum, { k: 'iki' }>, i: Ifade) {
    const yuvarlak = (x: Dugum) => x.k === 'fn' && ['round', 'floor', 'ceil'].includes(x.ad);
    const tutar = (x: Dugum): boolean => !yuvarlak(x) && (toplamMi(x) ? ['sum', 'avg', 'median', 'stdev'].includes(x.ad) && this.alanlar(x).length > 0 : cocuklar(x).some(tutar));
    const fark = (x: Dugum) => x.k === 'iki' && x.op === '-' && tutar(x.l) && tutar(x.r);
    const sifir = (x: Dugum) => x.k === 'sayi' && x.v === 0;
    let f: string;
    if (tutar(d.l) && tutar(d.r)) f = `${this.duz(d.l, i)}-${d.r.k === 'iki' ? `(${this.duz(d.r, i)})` : this.duz(d.r, i)}`;
    else if (fark(d.l) && sifir(d.r)) f = this.duz(d.l, i);
    else if (fark(d.r) && sifir(d.l)) f = this.duz(d.r, i);
    else return;
    this.bulgu('H7', i, d, 'Ondalıklı iki toplam birebir eşitlikle karşılaştırılıyor.', { oneri: `fabs(${f})${d.op === '=' ? '<' : '>='}0.005` });
  }

  /** Concat(Alan & ', ') ya da $(=Concat(chr(39)&Alan&chr(39))): birleştirme değil, tek alanın biçimi */
  private sadeceBicim(d: Dugum, agg: Fn, c: Ctx): boolean {
    return agg.ad === 'concat' && (c.tekSefer === true || new Set(this.alanlar(d, true).map((a) => a.ad)).size < 2);
  }
  private birlesim(d: Dugum): Dugum[] {
    return d.k === 'iki' && d.op === '&' ? [...this.birlesim(d.l), ...this.birlesim(d.r)] : [d];
  }

  // ---------- A: If, Pick, Match ----------
  /** true: bu düğüm (ve içindeki If'ler) raporlandı */
  private kosulKurallari(d: Dugum, i: Ifade, c: Ctx): boolean {
    if (d.k !== 'fn') return false;
    if (d.ad === 'if') {
      if (c.ifRapor) return false;
      return c.agg ? this.toplamIciIf(d, i, c) : this.disIf(d, i, c);
    }
    if (d.ad === 'pick') {
      this.pickMatch(d, i, c);
      return true;
    }
    if (F.ESLESTIRME.has(d.ad) && c.agg && !c.ifRapor && this.satirAlani(d)) {
      this.eslesmeBulgusu(d, d, i, c.agg);
      return true;
    }
    if (d.k === 'fn' && d.ad === 'class' && i.yer === 'Boyut' && d.a[0]?.k === 'alan' && d.a.slice(1).every((x) => sabitMi(x))) {
      this.bulgu('A4', i, d, `${d.a[0].ad} sabit aralıklarla ekranda gruplanıyor.`, { is: { tur: 'Kolon', script: `${this.duz(d, i)} as [${d.a[0].ad}_Aralik]`, alanlar: [d.a[0].ad] } });
    }
    return false;
  }

  private kosulAtomlari(d: Dugum): Dugum[] {
    if (d.k === 'iki' && (d.op === 'and' || d.op === 'or' || d.op === 'xor')) return [...this.kosulAtomlari(d.l), ...this.kosulAtomlari(d.r)];
    if (d.k === 'tek' && d.op === 'not') return this.kosulAtomlari(d.x);
    return [d];
  }

  private eslesmeBulgusu(m: Dugum, yer: Fn, i: Ifade, agg: Fn) {
    const alanlar = [...new Set(this.alanlar(m, true).map((a) => a.ad))];
    let degerler: Dugum[] = [];
    let oneri: string | undefined;
    if (m.k === 'fn') degerler = m.a.slice(1);
    else if (m.k === 'iki') degerler = [m.r];
    // Match içindeki yıldız da joker niyetiyle yazılmıştır (K4)
    const joker = m.k === 'iki' || (m.k === 'fn' && (m.ad.startsWith('wild') || degerler.some((x) => x.k === 'metin' && yildizli(x.v))));
    if (alanlar.length === 1 && degerler.length && degerler.every((x) => x.k === 'metin' || x.k === 'sayi')) {
      const v = degerler.map((x) => (x.k === 'metin' ? (joker && /[*?]/.test(x.v) ? `"${x.v}"` : metinYaz(x.v)) : this.duz(x, i)));
      oneri = `{<${alanYaz(alanlar[0])}*={${v.join(',')}}>}`;
    }
    this.bulgu('A3', i, yer, `${agg.ozgunAd} içinde ${alanlar.join(', ') || 'alan'} her kayıtta metin olarak karşılaştırılıyor.`, {
      oneri,
      is: degerler.length >= 4 ? { tur: 'Bayrak', script: `If(${this.duz(m, i)}, 1, 0) as [Yeni_Bayrak]`, not: 'Değer listesi uzun; set analysis yerine bayrak daha okunur.', alanlar, anahtar: this.n(m, i), kaynak: m } : undefined,
    });
  }

  private toplamIciIf(d: Fn, i: Ifade, c: Ctx): boolean {
    const [kosul, evet, hayir] = d.a;
    if (!kosul) return false;
    const agg = c.agg!;
    const atomlar = this.kosulAtomlari(kosul);
    const es = atomlar.find((a) => icerir(a, (x) => (x.k === 'fn' && F.ESLESTIRME.has(x.ad)) || (x.k === 'iki' && x.op === 'like')) && this.satirAlani(a));
    if (es) {
      const m = es.k === 'iki' && es.op !== 'like' ? (es.l.k === 'fn' ? es.l : es.r) : es;
      this.eslesmeBulgusu(m, d, i, agg);
      return true;
    }
    const alanlar = [...new Set(this.alanlar(kosul, true).map((a) => a.ad))];
    const iki = atomlar.find((a) => a.k === 'iki' && this.satirAlani(a.l) && this.satirAlani(a.r));
    if (iki) {
      this.bulgu('A2', i, d, `${agg.ozgunAd} içinde ${kes(this.kaynak(iki, i))} her kayıtta hesaplanıyor.`, {
        is: { tur: 'Bayrak', script: `If(${this.duz(kosul, i)}, 1, 0) as [Yeni_Bayrak]`, alanlar, anahtar: this.n(kosul, i), kaynak: kosul },
      });
      return true;
    }
    if (!alanlar.length) return false;
    const elseVar = !!hayir && !(hayir.k === 'sayi' && hayir.v === 0) && !(fnMi(hayir, 'null') || hayir.k === 'bos');
    const oneri = elseVar ? undefined : this.setOnerisi(agg, kosul, evet, i);
    this.bulgu('A1', i, d, `${agg.ozgunAd} içinde ${kes(this.kaynak(kosul, i))} koşulu her kayıtta hesaplanıyor${elseVar ? '; iki dal da değer döndürdüğü için tek set analysis yetmez' : ''}.${this.boslukUyarisi(atomlar)}`, {
      oneri,
      is: oneri ? undefined : { tur: 'Kolon', script: `${this.duz(d, i)} as [Yeni_Kolon]`, not: 'Koşul set analysis ile birebir yazılamıyor; hesaplama script’te kolona dönüşmeli.', alanlar },
    });
    return true;
  }

  /** If(Durum<>'İptal') boş kaydı sayar, {<Durum-={'İptal'}>} saymaz */
  private boslukUyarisi(atomlar: Dugum[]): string {
    const l = atomlar.flatMap((a) => (a.k === 'iki' && a.op === '<>' ? this.alanlar(a, true).map((x) => x.ad) : [])).filter((a) => this.model?.bos(a) !== 0);
    return l.length ? ` Set’e -= ile çevirirsen ${[...new Set(l)].join(', ')} boş olan kayıtlar da atılır, rakam değişebilir.` : '';
  }

  /** Sum(If(A='x' and B=1, T)) → Sum({<A*={'x'}, B*={1}>} T); birebir çevrilemiyorsa undefined */
  private setOnerisi(agg: Fn, kosul: Dugum, evet: Dugum | undefined, i: Ifade): string | undefined {
    if (!evet || agg.kume || agg.a[0]?.k !== 'fn' || agg.a[0].ad !== 'if') return undefined;
    if (icerir(evet, (x) => fnMi(x, 'if') || fnMi(x, 'pick'))) return undefined;
    // sabit sayının toplamı set analysis'te satır sayısını kaybeder: Sum(1) hangi tabloda sayılacağını bilmez
    if (!this.alanlar(evet).length) return undefined;
    const m = new Map<string, string[]>();
    const cevir = (x: Dugum): boolean => {
      if (x.k !== 'iki') return false;
      if (x.op === 'and') return cevir(x.l) && cevir(x.r);
      const [alan, deger, op] = x.l.k === 'alan' && !this.degiskenAdi(x.l) ? [x.l, x.r, x.op] : x.r.k === 'alan' ? [x.r, x.l, ({ '<': '>', '>': '<', '<=': '>=', '>=': '<=' } as Record<string, string>)[x.op] ?? x.op] : [undefined, x.r, x.op];
      if (!alan || m.has(alan.ad)) return false;
      const v = deger.k === 'metin' && !/[\uE000]/.test(deger.v) ? metinYaz(deger.v) : deger.k === 'sayi' ? deger.ham : deger.k === 'tek' && deger.x.k === 'sayi' ? `-${deger.x.ham}` : undefined;
      if (v === undefined) return false;
      if (op === '=') m.set(alan.ad, ['*=', `{${v}}`]);
      else if (/^[<>]=?$/.test(op) && deger.k !== 'metin') m.set(alan.ad, ['*=', `{"${op}${v}"}`]);
      else return false;
      return true;
    };
    if (!cevir(kosul)) return undefined;
    const kume = `{<${[...m].map(([a, [op, v]]) => `${alanYaz(a)}${op}${v}`).join(', ')}>}`;
    const nitel = [agg.distinct && 'distinct', agg.total === true && 'total', Array.isArray(agg.total) && `total <${agg.total.map(alanYaz).join(',')}>`].filter(Boolean).join(' ');
    return `${agg.ozgunAd}(${kume} ${nitel ? `${nitel} ` : ''}${this.duz(evet, i)}${agg.a.slice(1).map((x) => `, ${this.duz(x, i)}`).join('')})`;
  }

  private ifDallari(d: Fn): { kosullar: Dugum[]; sonuclar: Dugum[]; kademe: number } {
    const kosullar: Dugum[] = [];
    const sonuclar: Dugum[] = [];
    let kademe = 0;
    const gez = (x: Dugum | undefined, n: number) => {
      if (!x || x.k === 'bos') return;
      if (fnMi(x, 'if')) {
        kademe = Math.max(kademe, n);
        if (x.a[0]) kosullar.push(x.a[0]);
        gez(x.a[1], n + 1);
        gez(x.a[2], n + 1);
      } else sonuclar.push(x);
    };
    gez(d, 1);
    return { kosullar, sonuclar, kademe };
  }

  private disIf(d: Fn, i: Ifade, c: Ctx): boolean {
    const { kosullar, sonuclar, kademe } = this.ifDallari(d);
    const kosulAlan = [...new Set(kosullar.flatMap((k) => this.alanlar(k, true)).map((a) => a.ad))];
    const kosulToplam = kosullar.some((k) => icerir(k, toplamMi));
    if (kademe >= this.lim.derinIf && !this.kapali.has('A14')) {
      if (!c.tekSefer) this.derinIf(d, i, kosullar, sonuclar, kademe);
      return true;
    }
    // A4: sabit gruplama
    if (SATIRLI.has(i.yer) && kademe >= this.lim.ifKademe && kosulAlan.length && !kosulToplam && sonuclar.every((x) => sabitMi(x))) {
      this.bulgu('A4', i, d, `${kosulAlan.join(', ')} ${kademe} kademe If ile ekranda gruplanıyor.`, { is: { tur: 'Kolon', script: `${this.duz(d, i)} as [${kosulAlan[0]}_Grup]`, alanlar: kosulAlan } });
      return true;
    }
    // A6 / A7: hesap seçme
    const hesap = sonuclar.filter((x) => icerir(x, toplamMi));
    if (hesap.length >= 2 && !kosulToplam) this.hesapSecme(d, kosullar, hesap, i, c);
    return true;
  }

  /**
   * Koşulun neye baktığı. secim: satırdan bağımsız (değişken, seçim fonksiyonu) · satir: nesnenin satırındaki değer ·
   * esik: bir hesabın sonucu · belirsiz: boyutta olmayan alan, değeri seçimden de satırdan da geliyor olabilir
   */
  private kosulTuru(k: Dugum, i: Ifade): KosulTuru {
    const boyut = this.boyutAlanlari(i.nesne);
    const alanTuru = (ad: string): KosulTuru => (i.yer === 'Boyut' || boyut.has(ad) ? 'satir' : i.nesne.hiperkup && !i.nesne.boyutlar.length ? 'secim' : 'belirsiz');
    const l = new Set<KosulTuru>();
    const gez = (x: Dugum): void => {
      if (x.k === 'fn') {
        if (['valuelist', 'valueloop', 'dimensionality', 'secondarydimensionality', 'rowno', 'columnno'].includes(x.ad)) return void l.add('satir');
        if (F.SECIM.has(x.ad)) return void l.add('secim');
        if (x.ad === 'only' && !x.kume && x.a[0]?.k === 'alan') return void l.add(alanTuru(x.a[0].ad));
        if (x.ad === 'aggr' || toplamMi(x)) return void l.add('esik');
      }
      if (x.k === 'alan') return void l.add(this.degiskenAdi(x) ? 'secim' : alanTuru(x.ad));
      if (x.k === 'yt') return void l.add('secim');
      if (x.k === 'metin' && x.v.includes('\uE000')) l.add('secim');
      cocuklar(x).forEach(gez);
    };
    gez(k);
    // değişken yalnız öbür tarafın karşılaştırıldığı değerdir: Alan=vDeger, Sum(X)>vEsik
    if (l.size > 1) l.delete('secim');
    if (l.size > 1) return 'belirsiz';
    // '$(vOlcu)'='Tutar' açılınca iki sabit kalır
    return [...l][0] ?? (i.acik.parcalar.some((p) => p.degisken && p.s < k.e && p.e > k.s) ? 'secim' : 'belirsiz');
  }

  /** A14: derin If, koşullarının türüne göre. Bu If için A4, A6 ve A7 ayrıca yazılmaz */
  private derinIf(d: Fn, i: Ifade, kosullar: Dugum[], sonuclar: Dugum[], kademe: number) {
    const hesap = sonuclar.filter((x) => icerir(x, toplamMi));
    const sabit = sonuclar.every((x) => sabitMi(x));
    const alanlar = [...new Set(kosullar.flatMap((k) => this.alanlar(k)).map((a) => a.ad))];
    const m = new Map<KosulTuru, Dugum[]>();
    for (const k of kosullar.flatMap((x) => this.kosulAtomlari(x))) {
      const t = this.kosulTuru(k, i);
      m.set(t, [...(m.get(t) ?? []), k]);
    }
    const bas = `${kademe} kademe iç içe If`;
    const yaz = (kural: string, ek: Ek = {}) => this.bulgu('A14', i, d, kural, ek);
    if (m.size > 1 || m.has('belirsiz')) {
      const ornek = (t: KosulTuru) => kes(this.kaynak(m.get(t)![0], i), 40);
      const parca = [...m].map(([t, l]) => `${l.length} koşul ${KOSUL_AD[t]} (${ornek(t)})`).join(', ');
      return yaz(
        m.size === 1
          ? `${bas}. Türü ifadeden anlaşılmıyor: ${ornek('belirsiz')} koşulunun değeri kullanıcının seçiminden de satırdan da geliyor olabilir. Seçimden geliyorsa ${COZUM.secim} Satırdan geliyorsa ${sabit ? COZUM.kod : COZUM.satir}`
          : `${bas}, koşulları karışık: ${parca}. Önce türlerine ayır: ${[...m.keys()].filter((t) => t !== 'belirsiz').map((t) => `${KOSUL_KISA[t]} için ${t === 'satir' && sabit ? COZUM.kod : COZUM[t as keyof typeof COZUM]}`).join(' ')}`,
      );
    }
    if (m.has('secim')) {
      if (!hesap.length) return yaz(`${bas}, koşulları satıra göre değişmiyor (kullanıcı seçimi ya da değişken). Dallarında hesaplama yok, yavaşlatmaz; okunması için tek değişkene al.`, { onem: 'bilgi' });
      const aggr = hesap.some((h) => icerir(h, (x) => fnMi(x, 'aggr')));
      return yaz(`${bas}, koşulları satıra göre değişmiyor (kullanıcı seçimi ya da değişken) ama dallardaki ${hesap.length} hesaplamanın hepsi çalışıyor olabilir${aggr ? '; içlerinde Aggr da var' : ''}. Çözüm: ${COZUM.secim}`, { onem: aggr ? 'kritik' : undefined, oneri: this.secimOnerisi(d, i)?.map((x) => `${x.ad}:  ${x.metin}`).join('\n') });
    }
    if (m.has('satir')) {
      if (sabit) return yaz(`${bas}, ${alanlar.join(', ') || 'satırdaki değer'} için kod çeviriyor ya da grupluyor. Çözüm: ${COZUM.kod}`, { is: alanlar.length ? { tur: 'Kolon', script: `${this.duz(d, i)} as [${alanlar[0]}_Grup]`, alanlar } : undefined });
      return yaz(`${bas}, hesaplamayı satırdaki değere göre seçiyor (${kes(this.kaynak(kosullar[0], i), 40)}). Değişken bunu çözmez: değişken bütün satırlar için bir kez hesaplanır. Çözüm: ${COZUM.satir}`, {
        onem: hesap.some((h) => icerir(h, (x) => fnMi(x, 'aggr'))) ? 'kritik' : undefined,
        is: { tur: 'Özet tablo', not: 'KPI adı ve değer kolonlu bir tablo kur; ekranda tek toplam kalsın.', alanlar },
      });
    }
    if (hesap.length) return yaz(`${bas}, bir hesaplamanın sonucuna göre başka hesaplamaya geçiyor. Bu durum için hazır bir çözüm yok: dalların gerçekten farklı hesaplama olması gerekip gerekmediğine bak, gerekiyorsa her hesaplamayı ayrı değişkene al.`);
    return yaz(`${bas}, bir hesaplamanın sonucunu eşiklerle değerlendiriyor (renk, ikon, etiket). ${COZUM.esik}`, { onem: 'bilgi' });
  }

  /**
   * If ya da Pick'in seçim kısmı aynen, dalları dal() ile yazılmış. Yalın Match'te eşleşmeyen değer için boş seçenek eklenir:
   * Pick(0, …) boş döner, $(…) içinde boş metin ifadeyi bozar. Yazımı bilinmeyen parça varsa undefined
   */
  private secimYaz(d: Fn, i: Ifade, dal: (x: Dugum | undefined) => string | undefined): string | undefined {
    let olmaz = false;
    const dene = (m: string | undefined) => {
      if (m === undefined) olmaz = true;
      return m ?? '';
    };
    const al = (x: Dugum) => dene(ozgunYazim(i.acik, x.s, x.e));
    const gez = (x: Dugum | undefined): string => (x && fnMi(x, 'if') ? `If(${al(x.a[0])}, ${gez(x.a[1])}, ${gez(x.a[2])})` : dene(dal(x)));
    const [ilk, ...secenek] = d.a;
    const yalin = d.ad === 'pick' && ilk.k === 'fn' && F.ESLESTIRME.has(ilk.ad);
    const out = d.ad === 'pick' ? `Pick(${[yalin ? `1+${al(ilk)}` : al(ilk), ...(yalin ? [undefined, ...secenek] : secenek).map((x) => dene(dal(x)))].join(', ')})` : gez(d);
    return olmaz ? undefined : out;
  }

  /** vSecim kodu döndürür, her hesap kendi değişkeninde: $(vOlcu_$(vSecim)) */
  private secimOnerisi(d: Fn, i: Ifade): Oneri['parcalar'] | undefined {
    const hesap = new Map<string, { kod: string; metin: string }>();
    const kod = (x: Dugum | undefined): string | undefined => {
      const bos = !x || x.k === 'bos';
      const k = bos ? '' : this.anlam(x, i);
      const y = hesap.get(k) ?? { kod: bos ? 'BOS' : `HESAPLAMA_${hesap.size + 1}`, metin: bos ? 'Null()' : (ozgunYazim(i.acik, x.s, x.e) ?? '') };
      if (!y.metin) return undefined;
      hesap.set(k, y);
      return `'${y.kod}'`;
    };
    const secim = this.secimYaz(d, i, kod);
    if (secim === undefined) return undefined;
    return [{ ad: 'vSecim', metin: `=${secim}` }, ...[...hesap.values()].map((x) => ({ ad: `vOlcu_${x.kod}`, metin: x.metin })), { ad: 'Grafikte', metin: this.yerinde(d, i, '$(vOlcu_$(vSecim))') }];
  }

  /** Metin olarak açılacak parça ifadenin bütünü değilse paranteze alınır */
  private yerinde(d: Dugum, i: Ifade, x: string) {
    return d === i.kok ? x : `(${x})`;
  }

  /** Hesabın $(=…) içinde metin olarak yazımı; tırnaklı metne konamıyorsa undefined */
  private dizge(x: Dugum | undefined, i: Ifade): string | undefined {
    if (!x || x.k === 'bos') return "'Null()'";
    let m = ozgunYazim(i.acik, x.s, x.e);
    if (m?.includes('$(')) {
      // iç açılımın sonucu dıştaki tırnağı bozmamalı
      const ic = i.acik.metin.slice(x.s, x.e);
      const yt = [...ic.matchAll(/\uE000(\d+)\uE001/g)].map((y) => i.acik.yt[Number(y[1])]);
      m = yt.every((y) => y.tur === 'ifade' && !/'|chr\s*\(\s*39/i.test(y.ham)) ? this.kaynak(x, i) : undefined;
    }
    return m && metinYaz(m);
  }

  private kosulluDegerler(l: Dugum[], bos: (x?: Dugum) => boolean): Fn[] {
    return l.filter((x): x is Fn => fnMi(x, 'if') && !!x.a[1] && bos(x.a[2]) && !icerir(x.a[0], (y) => toplamMi(y) || fnMi(y, 'aggr')));
  }
  /** Her hesap kendi koşuluna bağlıysa yalnız seçileni açan yazım */
  private kosulluOneri(d: Dugum, i: Ifade, l: { kosul: Dugum; metin: string | undefined }[], son: string): OneriEki {
    const boyut = this.boyutAlanlari(i.nesne);
    const satirda = l.some((x) => this.alanlar(x.kosul).some((a) => boyut.has(a.ad)) || icerir(x.kosul, (y) => y.k === 'fn' && ['valuelist', 'valueloop', 'dimensionality', 'secondarydimensionality'].includes(y.ad)));
    if (satirda) return { oneriYok: 'Koşul satıra göre değişiyor; $(=…) bütün satırlar için bir kez hesaplandığından kullanılamaz. KPI adı ve değer kolonlu bir tablo kurulursa ekranda tek toplam kalır.' };
    if (!l.every((x) => x.metin)) return { oneriYok: 'Hesaplamaların içinde $(…) ya da tırnak olduğu için $(=If(…)) metni kurulamadı. Her hesaplamayı bir değişkene al, seçilenin adını $(=If(…)) ile üret.' };
    const alanlar = [...new Set(l.flatMap((x) => this.alanlar(x.kosul)).map((a) => a.ad))];
    return tekOneri(this.yerinde(d, i, `$(=${l.reduceRight((y, x) => `If(${this.kaynak(x.kosul, i).replace(/^\(([^()]*)\)$/, '$1')}, ${x.metin}, ${y})`, son)})`), `Varsayım: aynı anda koşullardan yalnız biri doğru${alanlar.length ? ` ve ${alanlar.join(', ')} bütün grafikte tek değer taşıyor` : ''}. Birden çoğu doğru olabiliyorsa kullanma, rakam değişir.`);
  }

  /** A15: Alt, Coalesce ve Match. Yeten ilk değer bulunsa da hepsi çalışıyor (P49) */
  private yedekHesaplar(d: Fn, i: Ifade): boolean {
    const hesap = [...new Map(d.a.filter(ustteHesap).map((x) => [this.anlam(x, i), x])).values()];
    if (hesap.length < 2) return false;
    const aggr = hesap.some((x) => icerir(x, (y) => fnMi(y, 'aggr')));
    const onem: Onem = aggr ? 'kritik' : 'uyari';
    const ek = aggr ? '; içlerinde Aggr da var' : '';
    if (F.YEDEK.has(d.ad)) {
      const sonSabit = sabitMi(d.a.at(-1)!);
      const l = sonSabit ? d.a.slice(0, -1) : d.a;
      const secenek = this.kosulluDegerler(l, (x) => !x || x.k === 'bos' || fnMi(x, 'null'));
      if (secenek.length === l.length) {
        this.bulgu('A15', i, d, `${hesap.length} hesaplamadan koşulu tutan gösteriliyor ama ${d.ozgunAd} hepsini çalıştırır${ek}.`, { onem, ...this.kosulluOneri(d, i, secenek.map((x) => ({ kosul: x.a[0], metin: this.dizge(x.a[1], i) })), sonSabit ? (this.dizge(d.a.at(-1), i) ?? "'Null()'") : "'Null()'") });
        return true;
      }
    }
    if (!aggr && hesap.length < this.lim.rangeHesap) return false;
    this.bulgu('A15', i, d, `${d.ozgunAd} içinde ${hesap.length} ayrı hesaplama var; biri yetse de hepsi çalışır${ek}.`, {
      onem,
      oneriYok: F.YEDEK.has(d.ad) ? 'Yedek hesaplamanın ne zaman gerektiği ifadeden anlaşılmıyor. Boş değer modelden geliyorsa script’te doldurulursa tek hesaplama yeter.' : 'Karşılaştırılan değerler hesaplama olduğu için tek hesaplamaya inen hazır bir yazım yok. Değerler satıra göre değişmiyorsa $(=…) ile bir kez hesaplanabilir.',
    });
    return true;
  }

  /** A15: (vSecim=1)*Sum(A) + (vSecim=2)*Sum(B). Çarpım iki yanını da ister; koşulu tutmayan hesap 0 ile çarpılır ama çalışır */
  private carpimSecme(d: Dugum, i: Ifade): boolean {
    const kosulMu = (x: Dugum): boolean => (x.k === 'iki' ? ['=', '<>', '<', '<=', '>', '>=', 'and', 'or', 'like'].includes(x.op) : x.k === 'tek' && x.op === 'not') && !icerir(x, (y) => toplamMi(y) || fnMi(y, 'aggr'));
    const terimler: { x: Dugum; isaret: number }[] = [];
    const topla = (x: Dugum, isaret: number): void => {
      if (x.k === 'iki' && (x.op === '+' || x.op === '-')) {
        topla(x.l, isaret);
        topla(x.r, x.op === '-' ? -isaret : isaret);
      } else terimler.push({ x, isaret });
    };
    topla(d, 1);
    const l = terimler.map(({ x, isaret }) => {
      let kosul: Dugum | undefined;
      const carpan: Dugum[] = [];
      const ayir = (y: Dugum): boolean => {
        if (y.k === 'iki' && y.op === '*') return ayir(y.l) && ayir(y.r);
        if (y.k === 'tek' && y.op === '-') return (isaret = -isaret), ayir(y.x);
        const mutlak = fnMi(y, 'fabs') && y.a.length === 1 && kosulMu(y.a[0]);
        if (!mutlak && !kosulMu(y)) return carpan.push(y) > 0;
        if (kosul) return false;
        kosul = mutlak ? y.a[0] : y;
        if (!mutlak) isaret = -isaret; // Qlik'te doğru = -1
        return true;
      };
      return ayir(x) && kosul && carpan.some(ustteHesap) ? { kosul: kosul as Dugum, carpan, isaret } : undefined;
    });
    if (l.length < 2 || l.some((x) => !x)) return false;
    const aggr = icerir(d, (x) => fnMi(x, 'aggr'));
    this.bulgu('A15', i, d, `${l.length} hesaplama koşulla çarpılıp toplanmış; koşulu tutmayan hesaplama 0 ile çarpılır ama yine de çalışır${aggr ? '; içlerinde Aggr da var' : ''}.`, {
      onem: aggr ? 'kritik' : 'uyari',
      ...this.kosulluOneri(d, i, l.map((x) => {
        const m = x!.carpan.map((y) => this.dizge(y, i)?.slice(1, -1));
        return { kosul: x!.kosul, metin: m.every(Boolean) ? `'${x!.isaret < 0 ? '-' : ''}${m.join('*')}'` : undefined };
      }), "'0'"),
    });
    return true;
  }

  /** A15: and/or. Seçime bakan ucuz koşul, Aggr'lı koşulu atlatmıyor (P50) */
  private kisaDevre(d: Dugum, i: Ifade): true {
    const atom = this.kosulAtomlari(d);
    const agir = atom.filter((x) => icerir(x, (y) => fnMi(y, 'aggr')));
    const ucuz = atom.find((x) => !icerir(x, (y) => toplamMi(y) || fnMi(y, 'aggr')) && this.kosulTuru(x, i) === 'secim');
    if (agir.length && ucuz)
      this.bulgu('A15', i, d, `${kes(this.kaynak(ucuz, i), 40)} koşulu sonucu belirlese de yanındaki Aggr’lı koşul çalışır; Qlik and ve or’da kalan koşulu atlamaz.`, {
        onem: 'kritik',
        oneriYok: `Seçime bakan koşulu dışarı al: bütün hesaplamayı $(=If(${this.kaynak(ucuz, i)}, '…', '…')) içinde metin olarak yazarsan ağır koşul yalnız gerektiğinde çalışır. İki dalın ne göstereceği ifadenin amacına bağlı.`,
      });
    return true;
  }

  /** A15: RangeSum(Sum(…), Sum(…), …). Range fonksiyonu bütün değerlerini ister, içindeki her hesap ayrı ayrı çalışır */
  private rangeHesaplari(d: Fn, i: Ifade): boolean {
    const { l, hesap } = this.rangeDegerleri(d);
    if (hesap.length < 2) return false;
    const aggr = hesap.some((x) => icerir(x, (y) => fnMi(y, 'aggr')));

    // her değer kendi koşuluna bağlı: tek hesap gösterilir, hepsi çalışır (A6'nın başka yazımı)
    const bos = (x?: Dugum) => !x || x.k === 'bos' || fnMi(x, 'null') || (d.ad === 'rangesum' && x.k === 'sayi' && x.v === 0);
    const secenek = this.kosulluDegerler(l, bos);
    if (secenek.length === l.length) {
      this.bulgu('A15', i, d, `${hesap.length} hesaplamadan koşulu tutan gösteriliyor ama ${d.ozgunAd} hepsini çalıştırır${aggr ? '; içlerinde Aggr da var' : ''}.`, {
        onem: aggr ? 'kritik' : undefined,
        ...this.kosulluOneri(d, i, secenek.map((x) => ({ kosul: x.a[0], metin: this.dizge(x.a[1], i) })), d.ad === 'rangesum' ? "'0'" : "'Null()'"),
      });
      return true;
    }

    // yalnız bir filtrenin değeri farklı olan hesaplar tek hesapta birleşir
    const { gruplar, birlesen, yazi, uzak } = this.rangeGruplari(d, l, i);
    if (birlesen.length) {
      this.bulgu('A15', i, d, `${d.ozgunAd} içindeki ${l.length} değerden ${l.length - gruplar.length + birlesen.length} tanesi aynı hesaplama, yalnız ${[...new Set(birlesen.map((g) => g.alan))].join(', ')} değeri farklı; her biri ayrı ayrı hesaplanıyor.`, tekOneri(
        yazi,
        uzak,
      ));
      return true;
    }

    if (hesap.length < this.lim.rangeHesap) return false;
    // Sum(A), Sum(B), Sum(C) aynı filtreyle ve aynı tablodan: toplam script'te tek kolona iner, seçimler korunur
    const ic = IC_TOPLAM[d.ad];
    const t = l.map((x) => (x.k === 'fn' && x.ad === ic && !x.distinct && x.a.length === 1 && x.a[0].k === 'alan' ? x : undefined));
    const alanlar = t.map((x) => (x?.a[0] as Alan | undefined)?.ad ?? '');
    const kalip = (x: Fn) => `${x.kume ? kumeYaz(x.kume, { yt: i.acik.yt, bicim: 'anlam' }) : ''}|${JSON.stringify(x.total ?? null)}`;
    const kolon = t.every((x) => x && kalip(x) === kalip(t[0]!)) && new Set(alanlar).size === alanlar.length && !!this.ortakTablo(alanlar);
    this.bulgu('A15', i, d, `${d.ozgunAd} içinde ${hesap.length} ayrı hesaplama var; sonucu bulmak için hepsi çalışır${aggr ? ' ve içlerinde Aggr da var' : ''}.`, kolon
      ? { is: { tur: 'Kolon', script: `${d.ozgunAd}(${alanlar.map(alanYaz).join(', ')}) as [Yeni_Kolon]`, not: `Ekranda tek hesaplama kalır: ${this.degistir(t[0]!, i, [{ s: t[0]!.a[0].s, e: t[0]!.a[0].e, yeni: '[Yeni_Kolon]' }])}`, alanlar, kaynak: null } }
      : { oneriYok: 'Hesaplamaların filtreleri ya da alanları birbirinden farklı, tek hesaplamada birleştirilemiyor. Aynı kayıtlara bakıyorlarsa script’te hazır kolon ya da KPI adı ve değer kolonlu tablo kurulursa ekranda tek hesaplama kalır.' });
    return true;
  }

  /** İç içe aynı Range düzleştirilir. Above(…) bir hesabın önceki satırlarıdır, ayrı hesap sayılmaz */
  private rangeDegerleri(d: Fn): { l: Dugum[]; hesap: Dugum[] } {
    const duz = (x: Dugum): Dugum[] => (x.k === 'fn' && x.ad === d.ad && ['rangesum', 'rangemax', 'rangemin'].includes(d.ad) ? x.a.flatMap(duz) : [x]);
    const l = d.a.flatMap(duz);
    return { l, hesap: l.filter((x) => ustteHesap(x) && !icerir(x, (y) => y.k === 'fn' && F.SATIRLAR_ARASI.has(y.ad))) };
  }
  /** yazi: birleşmiş yazım · uzak: rakamın dayandığı varsayım */
  private rangeGruplari(d: Fn, l: Dugum[], i: Ifade) {
    const gruplar: RangeGrubu[] = [];
    for (const x of l) if (!gruplar.some((g) => this.rangeBirlestir(d, g, x, i))) gruplar.push({ x });
    const birlesen = gruplar.filter((g) => g.alan);
    const tek = (g: RangeGrubu) => (g.alan ? this.degistir(g.x, i, [{ s: g.d!.s, e: g.d!.e, yeni: `${alanYaz(g.alan)}${g.d!.op}{${g.degerler!.join(',')}}` }]) : this.kaynak(g.x, i));
    const cok = [...new Set(birlesen.filter((g) => !this.ayniTabloda(g.x as Fn, g.alan!)).map((g) => g.alan!))];
    return {
      gruplar, birlesen,
      yazi: gruplar.length === 1 ? tek(gruplar[0]) : `${d.ozgunAd}(${gruplar.map(tek).join(', ')})`,
      uzak: d.ad === 'rangesum' && cok.length ? `Varsayım: bir kayıt ${cok.join(', ')} alanının birden çok değerine bağlı değil. Bağlıysa bugünkü ifade o kaydı birden çok kez sayıyor ve rakam değişir.` : 'Rakam aynı kalır.',
    };
  }

  /** Detay dalında hangi satırda hangi hesabın gösterildiği. secici yoksa bütün satırlarda aynı hesap var */
  private satirHesaplari(d: Dugum, i: Ifade): { secici?: Dugum; satirlar: { deger?: string; x: Dugum }[] } {
    const bos = (x?: Dugum) => !x || x.k === 'bos' || fnMi(x, 'null') || (x.k === 'sayi' && x.v === 0);
    const sabit = (x: Dugum) => (x.k === 'metin' && !x.v.includes('\uE000') ? x.v : x.k === 'sayi' ? x.ham : undefined);
    if (fnMi(d, 'pick') && d.a.length > 2) {
      const m = d.a[0];
      const x = d.a.slice(1);
      if (m.k !== 'fn' || m.ad !== 'match') return { secici: m, satirlar: x.map((y) => ({ x: y })) };
      return { secici: m.a[0], satirlar: x.map((y, n) => ({ deger: m.a[n + 1] && sabit(m.a[n + 1]), x: y })) };
    }
    if (fnMi(d, 'if') && d.a[0]) {
      const satirlar: { deger?: string; x: Dugum }[] = [];
      let secici: Dugum | undefined;
      let tek = true;
      let y: Dugum | undefined = d;
      for (; y && fnMi(y, 'if'); y = y.a[2]) {
        const k: Dugum = y.a[0];
        const [sol, sag] = k.k === 'iki' && k.op === '=' ? (sabit(k.r) !== undefined ? [k.l, k.r] : [k.r, k.l]) : [k, undefined];
        if (secici && this.anlam(secici, i) !== this.anlam(sol, i)) tek = false;
        secici ??= sol;
        if (y.a[1]) satirlar.push({ deger: sag && sabit(sag), x: y.a[1] });
      }
      if (!bos(y)) satirlar.push({ x: y! });
      return { secici, satirlar: tek ? satirlar : satirlar.map((z) => ({ x: z.x })) };
    }
    return { satirlar: [{ x: d }] };
  }

  /** Aynı hesap, alanın filtresi set'ten çıkarılmış olarak */
  private filtresiz(d: Dugum, alan: string): Dugum {
    const x = structuredClone(d);
    const kume = (k?: Kume) => {
      if (!k) return k;
      for (const t of k.terimler) t.d = t.d.filter((y) => y.alan !== alan);
      return k.terimler.every((t) => !t.d.length && (!t.kimlik || t.kimlik === '$')) ? undefined : k;
    };
    const gez = (y: Dugum): Dugum => {
      if (y.k === 'fn') {
        y.kume = kume(y.kume);
        y.a = y.a.map(gez);
      } else if (y.k === 'iki') [y.l, y.r] = [gez(y.l), gez(y.r)];
      else if (y.k === 'tek') y.x = gez(y.x);
      else if (y.k === 'liste') y.a = y.a.map(gez);
      else if (y.k === 'kumeli') {
        const k = kume(y.kume);
        y.x = gez(y.x);
        return k ? y : y.x;
      }
      return y;
    };
    return gez(x);
  }

  /**
   * Dimensionality() ve SecondaryDimensionality() koşullarının dalları ve her dalın pivotta çalıştığı düzeyler.
   * 0 genel toplam, aradakiler ara toplam, en büyüğü detay satırıdır. Koşulda başka bir şey de varsa düzeyler undefined.
   */
  private pivotDallari(d: Fn, boyutSayisi: number): PivotDallari {
    const dimli = (x: Dugum): x is Fn => (fnMi(x, 'if') || fnMi(x, 'pick')) && !!x.a[0] && dimVar(x.a[0]);
    const yapraklar: Dugum[] = [];
    let enCok = 1;
    let ikinci = false;
    const topla = (x: Dugum): void => {
      if (!dimli(x)) return void yapraklar.push(x);
      if (x.ad === 'pick') enCok = Math.max(enCok, x.a.length - 1);
      icerir(x.a[0], (y) => {
        if (y.k === 'sayi') enCok = Math.max(enCok, y.v + 1);
        if (fnMi(y, 'secondarydimensionality')) ikinci = true;
        return false;
      });
      x.a.slice(1).forEach(topla);
    };
    topla(d);
    const hesapla = (x: Dugum, s: number, k: number): number => {
      if (x.k === 'sayi') return x.v;
      if (x.k === 'fn') return x.ad === 'dimensionality' ? s : x.ad === 'secondarydimensionality' ? k : NaN;
      if (x.k === 'tek') {
        const v = hesapla(x.x, s, k);
        return Number.isNaN(v) ? v : x.op === '-' ? -v : x.op === '+' ? v : x.op.toLowerCase() === 'not' ? Number(!v) : NaN;
      }
      if (x.k !== 'iki') return NaN;
      const [l, r] = [hesapla(x.l, s, k), hesapla(x.r, s, k)];
      if (Number.isNaN(l) || Number.isNaN(r)) return NaN;
      const sonuc: Record<string, number> = { '=': +(l === r), '<>': +(l !== r), '<': +(l < r), '<=': +(l <= r), '>': +(l > r), '>=': +(l >= r), '+': l + r, '-': l - r, and: +(!!l && !!r), or: +(!!l || !!r) };
      return sonuc[x.op.toLowerCase()] ?? NaN;
    };
    const sonuc: PivotDallari = yapraklar.map((x) => ({ x, duzey: new Set<string>() }));
    // en çok boyut sayısı kadar düzey olur; nesnesi bilinmeyen ifadede koşuldaki sayılar yeter
    const son = Math.min(enCok, boyutSayisi || enCok);
    if (son > 12) return sonuc;
    for (let s = 0; s <= son; s++)
      for (let k = 0; k <= (ikinci ? son : 0); k++) {
        let x: Dugum | undefined = d;
        while (x && dimli(x)) {
          const v = hesapla(x.a[0], s, k);
          if (Number.isNaN(v)) return yapraklar.map((y) => ({ x: y, duzey: new Set<string>() }));
          x = x.ad === 'if' ? x.a[v ? 1 : 2] : v >= 1 ? x.a[v] : undefined;
        }
        const y = x && sonuc.find((z) => z.x === x);
        if (!y) continue;
        y.duzey.add(`${s},${k}`);
        sonuc.derin = `${s},${k}`;
      }
    sonuc.ikinci = ikinci;
    return sonuc;
  }

  /**
   * A15: If(Dimensionality()=0, RangeSum(F1, F2, …), detay). Toplam ve ara toplam satırları için detayların formülleri
   * yeniden yazılmış. Öneri, formüllerin birbirinden neyle ayrıldığına göre: aynı hesap, yalnız filtre değeri, bambaşka hesaplar.
   */
  private pivotToplami(d: Fn, i: Ifade): boolean {
    if (!d.a[0] || !dimVar(d.a[0])) return false;
    const range = (x: Dugum): Fn | undefined => {
      if (x.k === 'fn' && F.RANGE.has(x.ad) && this.rangeDegerleri(x).hesap.length > 1) return x;
      if (((fnMi(x, 'if') || fnMi(x, 'pick')) && x.a[0] && dimVar(x.a[0])) || toplamMi(x) || fnMi(x, 'aggr')) return undefined;
      return cocuklar(x).map(range).find(Boolean);
    };
    const hepsi = this.pivotDallari(d, i.nesne.boyutlar.length);
    const cozuldu = hepsi.derin !== undefined;
    const dallar = cozuldu ? hepsi.filter((x) => x.duzey.size) : hepsi;
    // genel toplamda çalışan ya da en alt düzeye hiç inmeyen dal toplam dalıdır
    const toplamlar = dallar.flatMap((x) => {
      const r = !cozuldu || x.duzey.has('0,0') || !x.duzey.has(hepsi.derin!) ? range(x.x) : undefined;
      return r ? [{ ...x, r, ...this.rangeDegerleri(r) }] : [];
    });
    if (!toplamlar.length) return false;
    const r = toplamlar[0].r;
    const hesap = toplamlar.flatMap((x) => x.hesap);
    const kalan = dallar.filter((x) => !toplamlar.some((t) => t.x === x.x) && ustteHesap(x.x));
    const detay = (kalan.length === 1 ? kalan[0] : kalan.find((x) => x.duzey.has(hepsi.derin!)))?.x;
    const sh = detay && this.satirHesaplari(detay, i);
    const satirlar = sh?.satirlar.filter((x) => ustteHesap(x.x)) ?? [];
    const boyut = [...this.boyutAlanlari(i.nesne)];
    const aggr = hesap.some((x) => icerir(x, (y) => fnMi(y, 'aggr')));
    const gruplar = toplamlar.map((t) => ({ t, g: this.rangeGruplari(t.r, t.l, i) }));
    // bütün toplam düzeyleri yalnız Range'den oluşuyor ve geriye tek detay kalıyor
    const tamToplam = cozuldu && dallar.length === toplamlar.length + 1 && toplamlar.every((t) => t.x === t.r && t.r.ad === r.ad);
    const oneriler: Oneri[] = [];
    let is: IsTanimi | undefined;
    let neden: string | undefined;
    const araVar = toplamlar.some((t) => [...t.duzey].some((x) => x !== '0,0'));
    const genelVar = !cozuldu || toplamlar.some((t) => t.duzey.has('0,0'));
    const satir = araVar ? (genelVar ? 'Genel toplam ve ara toplam satırları' : 'Ara toplam satırları') : 'Toplam satırı';
    const konum = `${satir}ndaki`;

    const yalin = (x: Dugum): Dugum => (fnMi(x, 'num') && x.a[0] ? yalin(x.a[0]) : x);
    const toplamda = new Set(hesap.map((x) => this.anlam(yalin(x), i)));
    // her toplam değeri aynı hesap, yalnız pivot boyutunun değeri farklı; detay satırı o hesabı filtresiz gösteriyor
    const kirilim = satirlar.length === 1 && !sh!.secici ? boyut.find((b) => toplamlar.every((t) => t.hesap.length === t.l.length) && hesap.every((x) => this.anlam(this.filtresiz(x, b), i) === this.anlam(satirlar[0].x, i) && this.anlam(x, i) !== this.anlam(satirlar[0].x, i))) : undefined;

    if (kirilim) {
      const f = satirlar[0].x;
      const farkli = this.model?.farkli(kirilim);
      const yazilan = Math.min(...toplamlar.map((t) => new Set(t.hesap.map((x) => this.anlam(yalin(x), i))).size));
      const tumDegerler = farkli === yazilan;
      const sayiYazisi = farkli === undefined ? 'model okunamadığı için alanın kaç değeri olduğu bilinmiyor' : `modelde ${say(farkli)} değer var, ifadede ${say(yazilan)} değer yazılmış`;
      const ek = icerir(hesap[0], (x) => x.k === 'fn' && !!x.kume?.terimler.some((t) => t.d.some((y) => y.alan === kirilim && y.op === '='))) ? ` Bugünkü toplam kullanıcının ${kirilim} seçimini yok sayıyor, bu yazım seçime uyar.` : '';
      const toplanir = r.ad === 'rangesum' && toplamMi(f) && (f.ad === 'sum' || f.ad === 'count') && !f.distinct;
      if (tamToplam && toplanir) {
        oneriler.push({ parcalar: [{ metin: this.kaynak(f, i) }], uyari: `Pivot ${araVar ? 'genel toplamı ve ara toplamları' : 'toplam satırını'} kendisi hesaplar, ayrı formül gerekmez. ${tumDegerler ? 'İfadede alanın bütün değerleri var' : 'Varsayım: toplamda alanın bütün değerleri isteniyor'} (${sayiYazisi}).${ek}` });
      } else if (tamToplam && KIRILIM_TOPLAMI[r.ad] && i.nesne.boyutlar.every((b) => b.alanlar.length === 1 && !b.alanlar[0].startsWith('='))) {
        oneriler.push({
          parcalar: [{ metin: `${KIRILIM_TOPLAMI[r.ad]}(Aggr(${this.kaynak(f, i)}, ${boyut.map(alanYaz).join(', ')}))` }],
          uyari: `Hesaplama satırlar üzerinden toplanamadığı için Aggr gerekir. Aggr da pahalıdır, hız kazancı ölçülmedi; iki yazımı yan yana deneyin. Varsayım: toplamda alanın bütün değerleri isteniyor (${sayiYazisi}).${boyut.length > 1 ? ' Öteki boyutların ara toplamları da satırların toplamına döner.' : ''}${ek}`,
        });
      }
    }
    const birlesen = gruplar.filter((x) => x.g.birlesen.length);
    const uzak = gruplar.map((x) => x.g.uzak).find((x) => x !== 'Rakam aynı kalır.') ?? 'Rakam aynı kalır.';
    const ham = (x: Dugum) => i.acik.metin.slice(yalin(x).s, yalin(x).e).trim();
    const hamlar = new Set(hesap.map(ham));
    // Ölçüldü (P36, P41): aynı ifadede birebir tekrarlanan Aggr yeniden çalışmıyor
    const detayHam = new Set(satirlar.map((x) => ham(x.x)));
    const birebir = [...hamlar].every((x) => detayHam.has(x));
    if (birlesen.length && !(kirilim && oneriler.length)) {
      const sonra = gruplar.reduce((a, x) => a + (x.g.birlesen.length ? x.g.gruplar.length : x.t.l.length), 0);
      oneriler.push({ niyet: 'Model değişmeden', parcalar: [{ metin: this.degistir(d, i, birlesen.map((x) => ({ s: x.t.r.s, e: x.t.r.e, yeni: x.g.yazi }))) }], uyari: `${konum} ${gruplar.reduce((a, x) => a + x.t.l.length, 0)} hesaplama ${sonra} hesaplamaya iner; detay hesaplamaları yine her satırda çalışır.${birebir ? ' Bu hesaplamalar detayda da birebir aynı yazıldığı için kazanç küçük olabilir.' : ''} ${uzak}` });
    }
    // satır adı → filtre değeri eşlemesi modele taşınınca ne Pick ne Dimensionality gerekir; her düzey aynı satırları toplamalı
    const tek = gruplar.every((x) => x.g.gruplar.length === 1) ? gruplar[0].g.gruplar[0] : undefined;
    if (!kirilim && tek?.alan && sh?.secici && tamToplam && r.ad === 'rangesum') {
      const eslemeler = new Set(gruplar.map((x) => (x.g.gruplar[0].alan === tek.alan ? this.satirEsleme(satirlar, sh.secici!, x.g.gruplar[0], i) : undefined)));
      const esleme = eslemeler.size === 1 ? [...eslemeler][0] : undefined;
      const f = this.filtresiz(tek.x, tek.alan);
      if (esleme) {
        oneriler.unshift({
          niyet: 'Model değişebiliyorsa (en az hesaplama)',
          parcalar: [{ ad: 'Script', metin: esleme, duz: true }, { ad: 'Grafikte', metin: this.duz(f, i) }],
          uyari: `Tablo, bugünkü bağımsız satır tablosunun yerine geçer; ${tek.alan} üzerinden modele bağlanır. Her satırda tek hesaplama çalışır, ${araVar ? 'genel toplamı ve ara toplamları' : 'toplamı'} pivot kendisi bulur. Eşlemede olmayan ${tek.alan} değerleri “-” satırına düşer; boyutta boş değerleri gizleyin, toplama da girmezler.${tek.d!.op === '=' ? ` Bugünkü ifade kullanıcının ${tek.alan} seçimini yok sayıyor, yeni yazım seçime uyar.` : ''} ${uzak === 'Rakam aynı kalır.' ? 'Seçim yokken rakam aynı kalır.' : uzak}`,
        });
      }
    }
    if (!oneriler.length || (!kirilim && !tek)) {
      const toplanir = (x: Dugum): boolean => {
        const y = yalin(x);
        return toplamMi(y) && (y.ad === 'sum' || y.ad === 'count') && !y.distinct && !icerir(y.a[0], (z) => fnMi(z, 'aggr'));
      };
      if (toplamlar.every((t) => t.r.ad === 'rangesum') && hesap.every(toplanir))
        is = { tur: 'Özet tablo', not: `Satır adı, ${boyut.filter((b) => !sh?.secici || !this.alanlar(sh.secici).some((a) => a.ad === b)).concat('tarih').join(', ')} ve değer kolonlu özet tablo kur: her formül script’te Group By ile kendi satırını yazar. Ekranda Sum(Deger) kalır, toplamı pivot kendisi bulur. Seçime bağlı filtreler ve kullanıcının seçebildiği alanlar da tabloda kolon olmalı.`, alanlar: [...new Set(hesap.flatMap((x) => this.alanlar(x)).map((a) => a.ad))], anahtar: `pivot|${[...toplamda].sort().join('|')}` };
      else if (!oneriler.length) neden = 'Hesaplamalar birbirinden farklı ve içlerinde oran, tekil sayım ya da Aggr gibi önceden toplanamayanlar var; tek hesaplamaya indiren hazır bir yazım yok. Oranların payını ve paydasını ayrı satırlar olarak tutan bir KPI tablosu hesaplama sayısını azaltır.';
    }

    const eksik =
      sh?.secici && satirlar.length > 1
        ? (toplamlar.map((t) => {
            const var_ = new Set(t.hesap.map((x) => this.anlam(yalin(x), i)));
            return satirlar.filter((x) => !var_.has(this.anlam(yalin(x.x), i)));
          }).find((x) => x.length) ?? [])
        : [];
    // aynı toplam birden çok düzeyde yazılmışsa tek koşul yeter
    const duzeyler = [...new Set(toplamlar.flatMap((t) => [...t.duzey].map((x) => Number(x.split(',')[0]))))].sort((x, y) => x - y);
    const ayniToplam = toplamlar.length > 1 && new Set(toplamlar.map((t) => this.anlam(t.x, i))).size === 1;
    const tekKosul = ayniToplam && !hepsi.ikinci && duzeyler.every((x, n) => x === n) ? ` Aynı toplam ${toplamlar.length} dalda yazılmış; Dimensionality()<${duzeyler.length} koşuluyla tek dal yeter.` : '';
    const farkliYazim = sh?.secici && !eksik.length && satirlar.some((x) => !hamlar.has(ham(x.x)));
    this.bulgu('A15', i, d, [
      `${satir} için ${hesap.length} hesaplama ${r.ozgunAd} içinde yeniden yazılmış.${birebir ? ' Detaydakilerle birebir aynı olduğu için toplamın ek yükü küçüktür; asıl maliyet, satır adına göre seçen Pick ya da If’in her satırda bütün hesaplamaları çalıştırmasıdır.' : ' If ve Pick seçilmeyen hesaplamayı da çalıştırdığı için bunlar detay satırlarında da çalışır.'}`,
      eksik.length && ` Detaydaki ${eksik.length} hesaplama toplamda aynı şekilde yok (${kes(this.kaynak(eksik[0].x, i))}); toplam, satırların toplamını tutmayabilir.`,
      tekKosul,
      farkliYazim && ' Aynı hesaplamalar detayda ve toplamda farklı yazılmış; ikisini de aynı değişkenden alın. Birebir aynı yazılan Aggr aynı ifadede ikinci kez hesaplanmaz.',
    ].filter(Boolean).join(''), { onem: aggr ? 'kritik' : undefined, oneriler: oneriler.length ? oneriler : undefined, oneriYok: neden, is });
    return true;
  }

  /** Satır adını filtre değerine bağlayan script tablosu; eşleme ifadeden kesin okunamıyorsa undefined */
  private satirEsleme(satirlar: { deger?: string; x: Dugum }[], secici: Dugum, g: RangeGrubu, i: Ifade): string | undefined {
    const ad = secici.k === 'alan' ? secici.ad : fnMi(secici, 'valuelist') ? 'Satir' : undefined;
    if (!ad || ad === g.alan) return undefined;
    const govde = this.anlam(this.filtresiz(g.x, g.alan!), i);
    const l: string[] = [];
    const gorulen = new Set<string>();
    const uygun = (x: string) => !!x.trim() && !/[,\]"'\r\n\uE000]/.test(x);
    for (const { deger, x } of satirlar) {
      if (deger === undefined || !uygun(deger) || x.k !== 'fn' || this.anlam(this.filtresiz(x, g.alan!), i) !== govde) return undefined;
      const f = x.kume?.terimler[0]?.d.find((y) => y.alan === g.alan);
      if (!f || f.terim || f.op !== g.d!.op || !f.ogeler.length) return undefined;
      for (const o of f.ogeler) {
        if (o.t !== 'deger' || o.q === 'cift' || !uygun(o.v) || gorulen.has(kucult(o.v))) return undefined;
        gorulen.add(kucult(o.v));
        l.push(`${deger}, ${o.v}`);
      }
    }
    if (gorulen.size !== g.gorulen!.size || [...gorulen].some((x) => !g.gorulen!.has(x))) return undefined;
    return `SatirTanimi:\nLoad * Inline [\n${ad}, ${g.alan}\n${l.join('\n')}\n];`;
  }

  private ortakTablo(alanlar: string[]): boolean {
    const t = alanlar.map((a) => this.model?.tablolar(a) ?? []);
    return !!t[0]?.some((x) => t.every((y) => y.includes(x)));
  }
  private ayniTabloda(x: Fn, alan: string): boolean {
    return this.ortakTablo([alan, ...x.a.flatMap((y) => this.alanlar(y)).map((a) => a.ad)]);
  }
  /** x, gruptaki hesapla yalnız bir filtrenin değerlerinde ayrılıyorsa gruba katılır */
  private rangeBirlestir(d: Fn, g: RangeGrubu, x: Dugum, i: Ifade): boolean {
    const y = g.x;
    if (x.k !== 'fn' || y.k !== 'fn' || x.ad !== y.ad || x.distinct || y.distinct || x.a.length !== 1 || !(x.ad === IC_TOPLAM[d.ad] || (d.ad === 'rangesum' && x.ad === 'count'))) return false;
    const [a, b] = [y.kume?.terimler, x.kume?.terimler];
    if (a?.length !== 1 || b?.length !== 1 || (a[0].kimlik ?? '$') !== (b[0].kimlik ?? '$') || a[0].on || b[0].on) return false;
    if (JSON.stringify(x.total ?? null) !== JSON.stringify(y.total ?? null) || this.anlam(x.a[0], i) !== this.anlam(y.a[0], i)) return false;
    const m = (z: Degistirici) => kumeYaz({ s: 0, e: 0, terimler: [{ s: 0, e: 0, d: [z] }] }, { yt: i.acik.yt, bicim: 'anlam' });
    const [ma, mb] = [a[0].d.map(m), b[0].d.map(m)];
    const [fa, fb] = [a[0].d.filter((z) => !mb.includes(m(z))), b[0].d.filter((z) => !ma.includes(m(z)))];
    if (fa.length !== 1 || fb.length !== 1 || a[0].d.length !== b[0].d.length) return false;
    const [p, q] = [fa[0], fb[0]];
    const sabit = (z: Degistirici) => z.alanYt === undefined && (z.op === '=' || z.op === '*=') && !z.terim && z.ogeler.length > 0 && z.ogeler.every((o) => o.t === 'deger' && o.q !== 'cift' && !/[*?\uE000]/.test(o.v));
    if (p.alan !== q.alan || p.op !== q.op || !sabit(p) || !sabit(q) || (g.alan && g.alan !== p.alan)) return false;
    const yaz_ = (o: KumeOge) => i.acik.metin.slice(o.s, o.e).trim();
    const deger = (o: KumeOge) => (o.t === 'deger' ? kucult(o.v) : '');
    g.gorulen ??= new Set(p.ogeler.map(deger));
    g.degerler ??= p.ogeler.map(yaz_);
    const yeni = q.ogeler.filter((o) => !g.gorulen!.has(deger(o)));
    // aynı değer iki toplamda da varsa bugün iki kez sayılıyor; birleştirmek rakamı değiştirir
    if (d.ad === 'rangesum' && yeni.length < q.ogeler.length) {
      if (!g.alan) g.gorulen = g.degerler = undefined;
      return false;
    }
    yeni.forEach((o) => (g.gorulen!.add(deger(o)), g.degerler!.push(yaz_(o))));
    Object.assign(g, { alan: p.alan, d: g.d ?? p });
    return true;
  }

  /** A6: $(=If(…,'Sum(A)','Sum(B)')); tırnaklı metne konamayan hesap varsa değişkenli yazım */
  private hesapSecmeOnerisi(d: Fn, seciciler: Dugum[], i: Ifade): OneriEki {
    if (seciciler.some((s) => icerir(s, (x) => fnMi(x, 'aggr') || (toplamMi(x) && x.ad !== 'only'))))
      return { oneriYok: 'Seçim bir hesaplamanın sonucuna bakıyor. $(=…) bütün satırlar için bir kez hesaplanır; satır satır yapılan bu seçim onunla yazılamaz.' };
    const alanlar = [...new Set(seciciler.flatMap((s) => this.alanlar(s)).map((a) => a.ad))];
    const uyari = alanlar.length
      ? `Varsayım: ${alanlar.join(', ')} bütün grafikte tek değer taşıyor. Satırdan satıra değişiyorsa kullanma, rakam değişir.`
      : 'Seçim satıra göre değişmediği için rakam aynı kalır, yalnız seçilen hesaplama çalışır.';
    const m = this.secimYaz(d, i, (x) => this.dizge(x, i));
    if (m) return tekOneri(this.yerinde(d, i, `$(=${m})`), uyari);
    const parcalar = this.secimOnerisi(d, i);
    return parcalar ? { oneriler: [{ parcalar, uyari }] } : {};
  }

  private hesapSecme(d: Fn, seciciler: Dugum[], hesaplar: Dugum[], i: Ifade, c: Ctx) {
    if (c.tekSefer) return; // $(=...) içinde: yalnız seçilen metin açılıyor
    const boyut = this.boyutAlanlari(i.nesne);
    const satirda = seciciler.some((s) => icerir(s, (x) => (x.k === 'alan' && boyut.has(x.ad)) || (x.k === 'fn' && ['valuelist', 'valueloop', 'dimensionality', 'secondarydimensionality'].includes(x.ad))));
    const secici = kes(this.kaynak(seciciler[0], i), 50);
    if (satirda) {
      if (c.pivot === d) return;
      const agir = hesaplar.some((h) => icerir(h, (x) => fnMi(x, 'aggr')));
      this.bulgu('A7', i, d, `${hesaplar.length} ayrı hesaplama ${secici} değerine göre satır satır seçiliyor${agir ? '; içlerinde Aggr da var, seçilmeyenler de çalışıyor' : ''}.`, {
        onem: agir ? 'kritik' : undefined,
        is: { tur: 'Özet tablo', not: 'KPI adı ve değer kolonlu bir tablo kur; ekranda tek toplam kalsın.', alanlar: [...new Set(seciciler.flatMap((s) => this.alanlar(s)).map((a) => a.ad))] },
      });
      return;
    }
    if (seciciler.some((s) => this.satirAlani(s))) {
      // seçici alan boyut değil: grafikte tek değer beklenir; yine de tek ifadeye indirgenebilir
      if (i.nesne.id.startsWith('degisken:') || !i.nesne.hiperkup) return;
    }
    const aggr = hesaplar.some((h) => icerir(h, (x) => fnMi(x, 'aggr')));
    this.bulgu('A6', i, d, `${hesaplar.length} hesaplamadan biri gösteriliyor, hepsi çalışıyor olabilir${aggr ? '; içlerinde Aggr da var' : ''}.`, { onem: aggr ? 'kritik' : undefined, ...this.hesapSecmeOnerisi(d, seciciler, i) });
  }

  private pickMatch(d: Fn, i: Ifade, c: Ctx) {
    const ilk = d.a[0];
    const secenek = d.a.slice(1);
    if (!ilk || !secenek.length) return;
    // Match(...), 1+Match(...), Match(...)+1
    let m: Fn | undefined;
    let kayma = 0;
    if (ilk.k === 'fn' && F.ESLESTIRME.has(ilk.ad)) m = ilk;
    else if (ilk.k === 'iki' && ilk.op === '+') {
      const [a, b] = [ilk.l, ilk.r];
      if (a.k === 'sayi' && b.k === 'fn' && F.ESLESTIRME.has(b.ad)) [m, kayma] = [b, a.v];
      else if (b.k === 'sayi' && a.k === 'fn' && F.ESLESTIRME.has(a.ad)) [m, kayma] = [a, b.v];
    }
    const secici = m?.a[0] ?? ilk;
    const hesap = secenek.filter((x) => icerir(x, toplamMi));
    if (!c.agg && hesap.length >= 2) this.hesapSecme(d, [secici], hesap, i, c);
    if (!m) return;
    const degerler = m.a.slice(1);
    const belirsiz = [...degerler, ...secenek].some((x) => x.k === 'yt' && i.acik.yt[x.i]?.tur !== 'degisken');
    const satirli = this.satirAlani(secici) || icerir(secici, (x) => x.k === 'fn' && ['valuelist', 'only'].includes(x.ad));
    const sabit = secenek.every((x) => sabitMi(x));
    if (sabit && satirli && degerler.every((x) => sabitMi(x))) {
      const alanlar = this.alanlar(secici).map((a) => a.ad);
      this.bulgu('A5', i, d, `${kes(this.kaynak(secici, i), 40)} için ${degerler.length} değerlik eşleme ifadenin içinde${c.agg ? ' ve her kayıtta çalışıyor' : ''}.`, {
        onem: c.agg ? 'kritik' : undefined,
        is: { tur: 'Eşleme', script: alanlar[0] ? `ApplyMap('Map_${alanlar[0]}', ${alanYaz(alanlar[0])}, 'Tanımsız') as [${alanlar[0]}_Adi]` : undefined, alanlar },
      });
    }
    if (belirsiz) return;
    const beklenen = degerler.length + kayma;
    if (secenek.length !== beklenen && kayma <= 1) {
      this.bulgu('A9', i, d, `${m.ozgunAd} içinde ${degerler.length} değer, Pick içinde ${secenek.length} sonuç var${kayma ? ' (biri varsayılan)' : ''}.`, { oneriYok: 'Hangi değerin ya da sonucun eksik olduğu ifadeden anlaşılmaz; tahminle yazılan öneri yanlış rakam üretir. Listeyi iş kuralına göre tamamla.' });
    } else if (!kayma && satirli) {
      const vars = hesap.length || sabit ? this.varsayilanEkle(d, m, i) : undefined;
      this.bulgu('A8', i, d, `Listede olmayan ${kes(this.kaynak(secici, i), 40)} değeri boş gelir.`, { oneri: vars });
    }
  }
  private varsayilanEkle(d: Fn, m: Fn, i: Ifade): string | undefined {
    const x = `Pick(1+${this.duz(m, i)}, ${d.a[1]?.k === 'metin' ? "'Diğer'" : '0'}, ${d.a.slice(1).map((a) => this.duz(a, i)).join(', ')})`;
    return x.length > 400 ? undefined : x;
  }

  /** A10: If koşulundaki toplam dalda yineleniyor */
  private tekrarliHesap(i: Ifade) {
    const gez = (d: Dugum) => {
      if (fnMi(d, 'if') && d.a[0]) {
        const kosulda = new Map<string, Fn>();
        const topla = (x: Dugum) => (toplamMi(x) ? void kosulda.set(this.anlam(x, i), x) : cocuklar(x).forEach(topla));
        topla(d.a[0]);
        const { sonuclar } = this.ifDallari(d);
        const ortak = [...kosulda.keys()].filter((k) => sonuclar.some((x) => icerir(x, (y) => toplamMi(y) && this.anlam(y, i) === k)));
        if (ortak.length) {
          this.bulgu('A10', i, d, `${kes(this.kaynak(kosulda.get(ortak[0])!, i))} hem koşulda hem sonuçta yazılmış.`, this.tekrarOnerisi(d, kosulda.get(ortak[0])!, i));
          return;
        }
      }
      cocuklar(d).forEach(gez);
    };
    gez(i.kok);
  }

  // ---------- B, D: fonksiyonlar ----------
  private fonksiyonKurallari(d: Fn, i: Ifade, c: Ctx) {
    const satirli = c.agg !== undefined || (SATIRLI.has(i.yer) && !c.tekSefer);
    const icAlan = d.a.length ? [...new Set(d.a.flatMap((x) => this.alanlar(x, true)).map((a) => a.ad))] : [];
    const kritikse: Onem | undefined = c.agg ? 'kritik' : undefined;
    const kolon = (tur: ModelIsi['tur'] = 'Kolon', ad = 'Yeni_Kolon'): IsTanimi => ({ tur, script: `${this.duz(d, i)} as [${ad}]`, alanlar: icAlan });

    if (F.YALNIZ_SCRIPT.has(d.ad)) this.bulgu('H6', i, d, `${d.ozgunAd} yalnız script’te çalışır; grafikte sonuç vermez.`, { is: { tur: 'Kolon', script: d.ad === 'applymap' ? `${this.duz(d, i)} as [Yeni_Kolon]` : undefined, alanlar: icAlan } });
    else if (F.ESKI[d.ad]) this.bulgu('H6', i, d, `${d.ozgunAd} artık önerilmiyor, yerine ${F.ESKI[d.ad]} var.`, { onem: 'uyari' });
    if (d.all) this.bulgu('H6', i, d, 'ALL niteleyicisi artık önerilmiyor.', { onem: 'uyari', oneri: `${d.ozgunAd}({1} TOTAL ${d.a.map((x) => this.duz(x, i)).join(', ')})` });

    this.hareketliDonem(d, i, c);
    if (d.ad === 'now') this.bulgu('D5', i, d, 'Now() saati de taşır; gün farkına saat bilgisi girer.', { oneri: d.a.length ? undefined : 'Today() ya da ReloadTime()' });
    if (satirli && icAlan.length) {
      if (F.METIN.has(d.ad)) this.bulgu('B3', i, d, `${d.ozgunAd} ${icAlan.join(', ')} üzerinde ${c.agg ? 'her kayıtta' : 'her satırda'} çalışıyor.`, { onem: kritikse ?? (i.yer === 'Boyut' && icAlan.some((a) => this.model?.tablolar(a).some((t) => (this.model!.satirBilinen(t) ?? 0) >= this.lim.metinSatir)) ? 'kritik' : undefined), is: kolon() });
      if (F.DESEN.has(d.ad)) this.bulgu('B4', i, d, `${d.ozgunAd} ${icAlan.join(', ')} üzerinde ${c.agg ? 'her kayıtta' : 'her satırda'} çalışıyor.`, { is: kolon() });
      if (F.TARIH.has(d.ad)) this.bulgu('D2', i, d, `${icAlan.join(', ')} alanından ${d.ozgunAd} ekranda üretiliyor.`, { is: kolon('Takvim', `${icAlan[0]}_${d.ozgunAd}`) });
      if (F.TUR_CEVIRME.has(d.ad)) this.bulgu('D4', i, d, `${icAlan.join(', ')} ekranda ${d.ozgunAd} ile çevriliyor.`, { is: kolon('Kolon', icAlan[0]) });
    }
    if ((d.ad === 'date' || d.ad === 'timestamp') && i.yer === 'Boyut' && !c.agg && d.a[0]?.k === 'alan' && d.a[1]?.k === 'metin') {
      const b = d.a[1].v;
      if (/[MYQ]/i.test(b) && !/[DWHG]/i.test(b)) this.bulgu('D3', i, d, `${d.a[0].ad} yalnız "${b}" biçiminde gösteriliyor, altta gün değerleri duruyor.`, { is: { tur: 'Takvim', script: `${/M/i.test(b) ? 'MonthName' : 'Year'}(${alanYaz(d.a[0].ad)}) as [${d.a[0].ad}_${/M/i.test(b) ? 'Ay' : 'Yil'}]`, alanlar: [d.a[0].ad] } });
    }
    if (F.SATIRLAR_ARASI.has(d.ad) && !c.aggr && i.nesne.hiperkup && i.yer === 'Ölçü') {
      const pivot = PIVOT.test(i.nesne.tip);
      if (['first', 'last', 'before', 'after'].includes(d.ad)) {
        if (!pivot) this.bulgu('F2', i, d, `${d.ozgunAd} pivot tablo dışında (${i.nesne.tip}) kullanılıyor.`, { oneri: d.ad === 'first' ? `Top(${d.a.map((x) => this.duz(x, i)).join(', ')})` : d.ad === 'last' ? `Bottom(${d.a.map((x) => this.duz(x, i)).join(', ')})` : undefined });
      } else if ((DUZ_TABLO.test(i.nesne.tip) || i.nesne.tip === 'barchart') && i.nesne.boyutlar.length) this.bulgu('F1', i, d, `${d.ozgunAd} olduğu için bu ${DUZ_TABLO.test(i.nesne.tip) ? 'tablo' : 'grafik'} ölçüye göre sıralanamaz.`, { kimlik: `f1|${this.n(d, i)}`, ...this.satirOnerisi(i) });
    }
  }

  /** F3: RangeSum(Above(x, 0, 3)); zaman boyutunda eksik dönem satırı kaydırır. RowNo() ile baştan toplama etkilenmez */
  private hareketliDonem(d: Fn, i: Ifade, c: Ctx) {
    if (!d.ad.startsWith('range') || i.yer !== 'Ölçü' || c.tekSefer) return;
    const u = d.a.find((x): x is Fn => x.k === 'fn' && ['above', 'below'].includes(x.ad) && x.a.length >= 3);
    if (!u || icerir(u.a[2], (x) => fnMi(x, 'rowno')) || (u.a[2].k === 'sayi' && u.a[2].v < 2) || icerir(u.a[0], (x) => toplamMi(x) && x.a[0]?.k === 'sayi')) return;
    const zaman = (c.aggr ? this.aggrBoyutlari(c.aggr) : [...this.boyutAlanlari(i.nesne)]).filter(zamanAdi);
    if (!zaman.length) return;
    this.bulgu('F3', i, d, `${u.ozgunAd} satır sayar, dönem saymaz: ${zaman.join(', ')} içinde verisi olmayan dönem varsa pencere kayar.`, {
      oneri: this.degistir(d, i, [{ s: u.a[0].e, e: u.a[0].e, yeni: '+Sum({1} 0)' }]),
    });
  }

  // ---------- gizli hatalar: hata vermeden yanlış rakam ----------
  private readonly gorulen = new Set<Dugum>();
  /** x bir fonksiyonsa, adının ve kapanışının yeri (d.s ve d.e dıştaki parantezi de içerebilir) */
  private adYeri(d: Fn, i: Ifade): number {
    return i.acik.metin.indexOf(d.ozgunAd, d.s);
  }

  /** A12, A13, C13, D13 */
  private islecKurallari(d: Extract<Dugum, { k: 'iki' }>, i: Ifade) {
    if ((d.op === 'or' || d.op === 'and') && !this.gorulen.has(d)) {
      const isaretle = (x: Dugum): void => {
        if (x.k !== 'iki' || (x.op !== 'or' && x.op !== 'and')) return;
        this.gorulen.add(x);
        isaretle(x.l);
        isaretle(x.r);
      };
      isaretle(d);
      const atom = this.kosulAtomlari(d);
      const yalin = atom.filter((x) => x.k === 'metin' && !/[\uE000]/.test(x.v) && x.v.trim() && !Number.isFinite(Number(x.v)) && !this.degiskenden(i, x)) as Extract<Dugum, { k: 'metin' }>[];
      if (yalin.length) {
        const esit = atom.filter((x) => !(yalin as Dugum[]).includes(x));
        const e = esit[0];
        const alan = esit.length === 1 && e.k === 'iki' && e.op === '=' && e.l.k === 'alan' && e.r.k === 'metin' ? e.l : undefined;
        const hepsiVeya = !icerir(d, (x) => x.k === 'iki' && x.op === 'and') && !icerir(d, (x) => x.k === 'tek');
        this.bulgu('A12', i, d, `${yalin.map((x) => metinYaz(x.v)).join(', ')} tek başına bir koşul değil, Qlik onu yok sayıyor; alan adı ve karşılaştırma eksik.`, {
          oneri: alan && hepsiVeya ? `Match(${this.duz(alan, i)}, ${[(e as typeof d).r, ...yalin].map((x) => this.duz(x, i)).join(', ')})` : undefined,
        });
      }
    }
    if (d.op === '=') {
      const [m, n] = d.l.k === 'fn' ? [d.l, d.r] : [d.r, d.l];
      if (m.k === 'fn' && F.ESLESTIRME.has(m.ad) && m.a.length > 2 && n.k === 'sayi' && n.v === 1)
        this.bulgu('A13', i, d, `${m.ozgunAd} kaçıncı değerin eşleştiğini döndürür; =1 yalnız ${kes(this.kaynak(m.a[1], i), 30)} değerini yakalar, öbür ${m.a.length - 2} değer eksik kalır.`, { oneri: `${this.duz(m, i)}>0` });
    }
    if (/^[<>]=?$/.test(d.op)) {
      const kucuk = d.op[0] === '<';
      const [rk, n] = kucuk ? [d.l, d.r] : [d.r, d.l];
      const sirali = (x: Dugum): Fn | undefined => (x.k === 'fn' ? (x.ad === 'rank' ? x : ['num', 'floor', 'ceil', 'round'].includes(x.ad) && x.a[0] ? sirali(x.a[0]) : undefined) : undefined);
      const x = sirali(rk);
      if (x?.a[0] && (!x.a[1] || x.a[1].k === 'bos') && (n.k === 'sayi' || n.k === 'yt' || (n.k === 'alan' && this.degiskenAdi(n))))
        this.bulgu('C13', i, d, 'Eşit değerler sıra numarasını paylaşır (ör. 2,5); sınırda eşitlik olunca liste eksik ya da fazla satır gösterir.', {
          oneri: x.a.length === 1 ? this.degistir(d, i, [{ s: x.a[0].e, e: x.a[0].e, yeni: ', 4' }]) : undefined,
        });
    }
    if ((d.op === '&' || d.op === '+') && !this.gorulen.has(d)) {
      const isaretle = (x: Dugum): void => {
        if (x.k !== 'iki' || x.op !== d.op) return;
        this.gorulen.add(x);
        isaretle(x.l);
        isaretle(x.r);
      };
      isaretle(d);
      const ara = (x: Dugum, ad: string): Fn | undefined => {
        if (toplamMi(x) || fnMi(x, 'aggr') || fnMi(x, 'if')) return undefined;
        if (fnMi(x, ad)) return x;
        for (const y of cocuklar(x)) {
          const b = ara(y, ad);
          if (b) return b;
        }
        return undefined;
      };
      const [yil, hafta] = [ara(d, 'year'), ara(d, 'week')];
      if (yil?.a[0] && hafta?.a[0] && !ara(d, 'weekyear') && this.anlam(yil.a[0], i) === this.anlam(hafta.a[0], i)) {
        const s = this.adYeri(yil, i);
        const oneri = this.degistir(d, i, [{ s, e: s + yil.ozgunAd.length, yeni: 'WeekYear' }]);
        const alanlar = [...new Set(this.alanlar(d, true).map((a) => a.ad))];
        this.bulgu('D13', i, d, 'Yılbaşındaki günler önceki ya da sonraki yılın haftasına düşebilir; Year bunu bilmez, iki ayrı hafta tek satırda toplanır.', { oneri, is: alanlar.length ? { tur: 'Takvim', script: `${oneri} as [YilHafta]`, alanlar } : undefined });
      }
    }
  }

  /** D12, D14, D15, H8 */
  private gizliToplam(d: Fn, arg: Dugum, i: Ifade, c: Ctx) {
    if ((d.ad === 'sum' || d.ad === 'avg') && d.distinct && this.satirAlani(arg))
      this.bulgu('D12', i, d, `${kes(this.kaynak(arg, i))} değeri aynı olan kayıtlardan yalnız biri hesaba katılıyor.`, { oneri: this.duz({ ...d, distinct: undefined }, i) });
    if (d.ad === 'firstsortedvalue' && !d.distinct && d.a[1]) {
      const s = d.a[1].k === 'tek' ? d.a[1].x : d.a[1];
      if (s.k === 'alan' && !this.degiskenAdi(s)) {
        const t = this.model?.tablolar(s.ad) ?? [];
        const n = t.length === 1 ? this.model!.satirBilinen(t[0]) : undefined;
        if (!n || this.model!.farkli(s.ad)! < n) this.bulgu('D14', i, d, `Aynı ${s.ad} değerinde birden çok kayıt varsa sonuç boş gelir${n ? ` (${say(n)} kayıtta ${say(this.model!.farkli(s.ad)!)} farklı değer var)` : ''}.`, this.siraOnerisi(d, s, t, i));
      }
    }
    if (d.ad === 'avg' && arg.k === 'alan' && !this.degiskenAdi(arg)) {
      const bos = this.model?.bos(arg.ad);
      if (bos) this.bulgu('D15', i, d, `${arg.ad} ${say(bos)} kayıtta boş; bu kayıtlar ortalamanın paydasına girmiyor.`, {
        oneriler: [{ niyet: 'Boş, 0 demekse', parcalar: [{ metin: this.duz({ ...d, a: [{ k: 'fn', ad: 'alt', ozgunAd: 'Alt', a: [arg, { k: 'sayi', v: 0, ham: '0', s: 0, e: 0 }], s: 0, e: 0 }] }, i) }], uyari: 'Rakam değişir: boş kayıtlar 0 olarak ortalamaya girer. Boş “bilinmiyor” demekse değiştirme, bugünkü yazım doğrudur.' }],
      });
    }
    if ((d.ad !== 'sum' && d.ad !== 'avg') || c.eksi) return;
    // doğru = -1. İki karşılaştırmanın çarpımı yeniden artı olur
    const bul = (x: Dugum): Dugum[] => {
      if (x.k === 'tek') return x.op === 'not' && this.satirAlani(x) ? [x] : [];
      if (x.k === 'fn') return DOGRU_EKSI.has(x.ad) && this.satirAlani(x) ? [x] : [];
      if (x.k !== 'iki') return [];
      if (KARSILASTIRMA.has(x.op)) return this.satirAlani(x) ? [x] : [];
      if (x.op === '*' && (eksiBir(x.l) || eksiBir(x.r))) return [];
      const [l, r] = [bul(x.l), bul(x.r)];
      if (x.op === '*') return l.length && r.length ? [] : [...l, ...r];
      return x.op === '+' || x.op === '&' ? [...l, ...r] : x.op === '-' || x.op === '/' ? l : [];
    };
    const k = bul(arg)[0];
    if (!k) return;
    if (k.k === 'fn') {
      this.bulgu('K7', i, d, `${k.ozgunAd} doğru olunca 1 değil -1 verir; toplam eksi çıkar.`, { oneri: `-${this.duz(d, i)}` });
      return;
    }
    const kalan = arg.k === 'iki' && arg.op === '*' ? (arg.l === k ? arg.r : arg.r === k ? arg.l : undefined) : undefined;
    const eger: Fn | undefined = kalan && { k: 'fn', ad: 'if', ozgunAd: 'If', a: [k, kalan], s: arg.s, e: arg.e };
    this.bulgu('H8', i, d, `${kes(this.kaynak(k, i))} doğru olunca -1 değerini alır; toplam eksi çıkar.`, {
      oneri: (eger && this.setOnerisi({ ...d, a: [eger, ...d.a.slice(1)] }, k, kalan, i)) ?? `-${this.duz(d, i)}`,
    });
  }

  /** H9: 1000-$(vFark), vFark = Sum(A)-100 */
  private parantezsizDegisken(i: Ifade) {
    const bak = (a: Acilmis): { ad: string; ham: string; tanim: string; isaret: string; s: number; e: number }[] =>
      a.parcalar.flatMap((p) => {
        const x = a.metin.slice(p.s, p.e);
        if (!p.degisken || !x.trim() || /^\s*\uE000\d+\uE001\s*$/.test(x)) return [];
        const b = baglam(a.metin, p.s);
        if (b.tirnak || b.kume) return [];
        const once = a.metin.slice(0, p.s).trimEnd().at(-1) ?? '';
        const sonra = a.metin.slice(p.e).trimStart()[0] ?? '';
        const op = disIslecler(x);
        const isaret = (op.has('+') || op.has('-')) && '-*/'.includes(once || ' ') ? once : (op.has('+') || op.has('-')) && '*/'.includes(sonra || ' ') ? sonra : once === '/' && (op.has('*') || op.has('/')) ? once : '';
        return isaret ? [{ ad: p.degisken, ham: a.ozgun.slice(p.os, p.oe), tanim: goster(x, a.yt), isaret, s: p.s, e: p.e }] : [];
      });
    const yazildi = new Set<string>();
    const yaz_ = (x: ReturnType<typeof bak>[number], yer: { s: number; e: number }, icinde?: string) => {
      const k = `h9|${icinde ?? ''}|${x.ham}|${x.isaret}`;
      if (yazildi.has(k)) return;
      yazildi.add(k);
      this.bulgu('H9', i, yer, `${icinde ? `${icinde} değişkeninin içinde ` : ''}${x.ham} parantezsiz ve yanında ${x.isaret} var. Değişken metin olarak açılır (${kes(x.tanim, 60)}), ${x.isaret} yalnız ucundaki terime uygulanır.`, { kimlik: k, oneri: `(${x.ham})` });
    };
    for (const x of bak(i.acik)) yaz_(x, x);
    for (const v of i.acik.degiskenler) {
      const t = this.tanimlar.get(v) ?? '';
      if (!t.includes('$(') || this.sistemDegisken.has(v)) continue;
      const yer = i.acik.parcalar.find((p) => p.degisken === v) ?? { s: 0, e: i.acik.metin.length };
      for (const x of bak(ac(t, this.tanimlar))) yaz_(x, yer, v);
    }
  }

  /** H10: vOran 0,5 iken RangeSum(10,$(vOran)). true: bulundu, açılmış metinde virgül noktaya çevrildi */
  private ondalikDegisken(i: Ifade): boolean {
    if (this.tanimlar.get('DecimalSep')?.trim() === '.') return false;
    let var_ = false;
    for (const v of i.acik.degiskenler) {
      const deger = (this.tanimlar.get(v) ?? '').trim();
      if (this.sistemDegisken.has(v) || !ondalikVirgul(deger)) continue;
      for (const p of i.acik.parcalar) {
        if (!p.degisken || (p.degisken !== v && !ac(`$(${p.degisken})`, this.tanimlar).degiskenler.includes(v))) continue;
        for (let s = i.acik.metin.indexOf(deger, p.s); s >= 0 && s + deger.length <= p.e; s = i.acik.metin.indexOf(deger, s + deger.length)) {
          const e = s + deger.length;
          if (/[\d.,]/.test(i.acik.metin[s - 1] ?? '') && p.degisken !== v) continue;
          const b = baglam(i.acik.metin, s);
          // Match(X, $(v)) ve {<X={$(v)}>} içinde 1,5 iki değerlik bir liste olabilir
          if (b.tirnak || b.kume || F.ESLESTIRME.has(b.fn ?? '') || b.fn === 'pick') continue;
          this.bulgu('H10', i, { s, e }, `${v} değeri ${deger}; $(${v}) metin olarak açılınca virgül iki ayrı değer ayırır.`, { kimlik: `h10|${v}`, oneri: `$(=Replace(${v},',','.'))` });
          i.acik.metin = i.acik.metin.slice(0, s) + i.acik.metin.slice(s, e).replace(',', '.') + i.acik.metin.slice(e);
          var_ = true;
        }
      }
    }
    return var_;
  }

  /** H11: $(vDurumlu('Açık','Kapalı')), tanımda yalnız $1 var */
  private fazlaParametre(i: Ifade) {
    for (const x of i.acik.fazla) {
      const yer = i.acik.parcalar.find((p) => p.degisken === x.ad && i.acik.ozgun.slice(p.os, p.oe) === x.ham) ?? { s: 0, e: i.acik.metin.length };
      this.bulgu('H11', i, yer, `${kes(x.ham)} ${x.verilen} parametre gönderiyor, ${x.ad} ${x.beklenen ? `yalnız ${x.beklenen} parametre kullanıyor; kalanı` : 'hiç parametre kullanmıyor; hepsi'} sessizce düşüyor.`, { kimlik: `h11|${x.ham}`, ...this.parametreOnerisi(x, i) });
    }
  }

  /** K16: $(vDonem('Açık')), tanımda $2 de var. Açılmayan $2 ifadede yazı olarak kalır */
  private eksikParametre(i: Ifade) {
    for (const x of i.acik.eksik) {
      const yer = i.acik.parcalar.find((p) => p.degisken === x.ad && i.acik.ozgun.slice(p.os, p.oe) === x.ham) ?? { s: 0, e: i.acik.metin.length };
      const l = x.eksik.map((n) => `$${n}`).join(', ');
      this.bulgu('K16', i, yer, `${kes(x.ham)} ${x.verilen ? `${x.verilen} parametre` : 'parametre'} ${x.verilen ? 'gönderiyor' : 'göndermiyor'}, ${x.ad} tanımında ${l} de var. ${l} boş kalmaz, ifadede yazı olarak durur.`, {
        kimlik: `k16|${x.ham}`,
        oneriYok: `${l} yerine hangi değerin geleceği ifadeden anlaşılmıyor. Değeri çağrıya ekle ya da ${l} parçasını ${x.ad} tanımından çıkar.`,
      });
    }
  }

  private readonly listeler = new Map<HamNesne, string[][]>();
  /** Nesnenin boyutlarındaki ValueList değerleri; değeri bilinmeyen liste varsa boş döner */
  private boyutListeleri(n: HamNesne): string[][] {
    const var_ = this.listeler.get(n);
    if (var_) return var_;
    const out: string[][] = [];
    let belirsiz = false;
    const gez = (x: Dugum): void => {
      if (!fnMi(x, 'valuelist')) return cocuklar(x).forEach(gez);
      const l = sabitDegerler(x);
      if (l) out.push(l);
      else belirsiz = true;
    };
    for (const h of n.ifadeler.filter((x) => x.yer === 'Boyut')) {
      try {
        gez(ayristir(ac(h.metin, this.tanimlar).metin));
      } catch {
        belirsiz = true;
      }
    }
    const l = belirsiz ? [] : out;
    this.listeler.set(n, l);
    return l;
  }
  /** K1-K6, K8, K9, K11-K15 */
  private parametreler(d: Fn | Extract<Dugum, { k: 'iki' }>, i: Ifade, c: Ctx) {
    const n = i.nesne;
    parametreKurallari(d, {
      model: this.model,
      boyutta: i.yer === 'Boyut',
      // $(=…) ve Aggr içinde nesnenin satırları ve ölçüleri yoktur
      satirda: n.hiperkup && SATIRLI.has(i.yer) && !c.tekSefer && !c.aggr,
      boyutlar: () => this.boyutAlanlari(n),
      listeler: () => this.boyutListeleri(n),
      olcu: () => Math.max(n.kolon - n.boyutlar.length, n.ifadeler.filter((x) => x.yer === 'Ölçü').length, ...n.ifadeler.map((x) => Number(/^Ölçü (\d+)/.exec(x.konum ?? '')?.[1] ?? 0))),
      stok: () => stokMu([...this.alanlar(i.kok).map((x) => x.ad), i.etiket ?? '', n.baslik]),
      alanlar: (x) => this.alanlar(x, true),
      hepsi: (x) => this.alanlar(x),
      degiskenden: (x) => this.degiskenden(i, x),
      duz: (x) => this.duz(x, i),
      kaynak: (x) => this.kaynak(x, i),
      degistir: (x, l) => this.degistir(x, i, l),
      adi: (x, yeni) => ({ s: this.adYeri(x, i), e: this.adYeri(x, i) + x.ozgunAd.length, yeni }),
      bulgu: (k, x, aciklama, ek) => this.bulgu(k, i, x, aciklama, ek),
    });
  }

  /** I4, I5 */
  private olcuAyarlari(i: Ifade) {
    const { toplamTuru, bicim } = i.ham;
    if (toplamTuru?.toLowerCase() === 'sum' && i.nesne.boyutlar.length) {
      const oran = ustte(i.kok, (x) => x.k === 'iki' && x.op === '/' && icerir(x.l, toplamMi) && icerir(x.r, toplamMi));
      const tekil = ustte(i.kok, (x) => toplamMi(x) && ((x.ad === 'count' && !!x.distinct) || ['avg', 'min', 'max', 'median', 'fractile'].includes(x.ad)));
      if (oran || tekil) this.bulgu('I4', i, i.kok, `Toplam satırı satırların toplamına ayarlı ama ölçü ${oran ? 'bir oran' : 'toplanabilir değil (tekil sayı, ortalama, en az ya da en çok)'}; genel toplam yanlış çıkar.`, tekOneri('Otomatik', 'İfade değişmez; ölçünün toplam türü ayarı değişir. Satırlar aynı kalır, toplam satırının rakamı değişir.', 'Ölçü ayarı › Toplam türü', true));
    }
    const l: { x: Dugum; desen: string; yer: { s: number; e: number } }[] = [];
    const bak = (x: Dugum, desen?: string): void => {
      if (fnMi(x, 'if')) return x.a.slice(1).forEach((y) => bak(y, desen));
      if (fnMi(x, 'num') && x.a[0]) return bak(x.a[0], x.a[1]?.k === 'metin' ? x.a[1].v : desen);
      const yer = desen && yuzdeBicimi(desen) ? this.yuzCarpani(x) : undefined;
      if (yer) l.push({ x, desen: desen!, yer });
    };
    bak(i.kok, bicim);
    for (const { x, desen } of l)
      this.bulgu('I5', i, x, `Sayı biçimi (${desen}) değeri zaten 100 ile çarpıp gösteriyor, ifadede de *100 var; %12 yerine %1.200 görünür.`, tekOneri(this.tumunde(i, l.map((y) => ({ ...y.yer, yeni: '' }))), 'Ekranda görünen yüzde 100’e bölünür: %1.200 yerine %12. Sayı biçimi yüzde olarak kalmalı.'));
  }
  /** x içindeki *100 çarpanının yeri: silinince geriye geçerli ifade kalır */
  private yuzCarpani(x: Dugum): { s: number; e: number } | undefined {
    if (x.k !== 'iki' || (x.op !== '*' && x.op !== '/')) return undefined;
    const yuz = (y: Dugum) => y.k === 'sayi' && y.v === 100;
    if (x.op === '*' && yuz(x.r)) return { s: x.l.e, e: x.r.e };
    if (x.op === '*' && yuz(x.l)) return { s: x.l.s, e: x.r.s };
    return this.yuzCarpani(x.l) ?? (x.op === '*' ? this.yuzCarpani(x.r) : undefined);
  }
  /** İfadenin tamamı (baştaki = hariç), içindeki aralıklar değiştirilmiş */
  private tumunde(i: Ifade, l: { s: number; e: number; yeni: string }[]): string {
    return this.degistir({ s: /^\s*=?/.exec(i.acik.metin)![0].length, e: i.acik.metin.length }, i, l);
  }

  // ---------- toplam ----------
  /** C4 ya da C5'in kaldırdığı Aggr'lar: içi için ayrıca öneri yazılmaz */
  private readonly gereksizAggr = new Set<Dugum>();

  private toplamKurallari(d: Fn, i: Ifade, c: Ctx) {
    const arg = d.a[0];
    if (!arg) return;
    // C4, C5
    if (fnMi(arg, 'aggr') && !arg.nodistinct && arg.a.length > 1) {
      const ic = arg.a[0];
      const sade = toplamMi(ic) && !ic.distinct && !ic.total && ic.a.every((x) => !icerir(x, toplamMi));
      const es = sade && (d.ad === ic.ad ? ['sum', 'min', 'max'].includes(d.ad) : d.ad === 'sum' && ic.ad === 'count');
      if (es && !d.kume && !d.total && !d.distinct) this.bulgu('C4', i, d, `${d.ozgunAd} ile içteki ${(ic as Fn).ozgunAd} aynı sonucu verir; Aggr gereksiz.`, { oneri: this.duz(ic, i) });
      if (es && !d.kume && !d.total && !d.distinct) this.gereksizAggr.add(arg);
      else if (d.ad === 'avg' && sade && ic.ad === 'sum' && arg.a.length === 2 && arg.a[1].k === 'alan') {
        const kume = ic.kume ? `${goster(i.acik.metin.slice(ic.kume.s, ic.kume.e), i.acik.yt)} ` : '';
        const k = alanYaz(arg.a[1].ad);
        const bos = this.model?.bos(arg.a[1].ad);
        // Aggr boş anahtarı da bir satır sayar, Count(distinct) saymaz
        const payda = bos ? `(Count(${kume}distinct ${k})+If(NullCount(${kume}${k})>0,1,0))` : `Count(${kume}distinct ${k})`;
        const not = bos === undefined ? ` ${arg.a[1].ad} boş olabiliyorsa paydaya If(NullCount(${kume}${k})>0,1,0) da eklenmeli, yoksa rakam değişir.` : '';
        this.bulgu('C5', i, d, `Ortalama için ${arg.a[1].ad} başına ara tablo kuruluyor.${d.kume ? '' : not}`, { oneri: d.kume ? undefined : `${this.duz(ic, i)}/${payda}` });
        if (!d.kume) this.gereksizAggr.add(arg);
      }
    }
    if (fnMi(arg, 'aggr') && !this.gereksizAggr.has(arg)) this.tekKume(d, arg, i);
    this.anahtarSayimi(d, arg, i);
    this.siraliConcat(d, i);
    this.gizliToplam(d, arg, i, c);
    const alanlar = [...new Set(d.a.flatMap((x) => this.alanlar(x, true)).map((a) => a.ad))];
    this.farkliTablolar(d, arg, alanlar, i, this.oranOrtalamasi(d, arg, i), this.bayrakCarpimi(d, arg, i));
    this.boslu(d, arg, i);
    if (!c.tekSefer) this.sabitCarpan(d, arg, i);
    if (this.model?.yetkisiz && i.yer === 'Ölçü' && !c.aggr && !c.tekSefer && this.secimsizToplam(d)) {
      const b = i.nesne.boyutlar.map((x) => x.etiket || x.alanlar.join(' / '));
      this.bulgu('E9', i, d, 'Bu toplam seçimlerden etkilenmiyor ve app’te section access yok; sonuç yüklemede bir kez hesaplanabilir.', {
        is: { tur: 'Özet tablo', not: `Script’te Group By ile hesapla${b.length ? `, grafiğin boyutlarına göre: ${b.join(', ')}` : ''}. Set analysis koşulları Where’e yazılır.`, alanlar, toplam: d },
      });
    }
    if (i.nesne.hiperkup && (i.yer === 'Ölçü' || i.yer === 'Sıralama') && !c.tekSefer) this.boyutIliskisi(d, alanlar, i, c);
    else if (c.aggr && !c.tekSefer) this.boyutIliskisi(d, alanlar, i, c);
  }

  /** C12: set yalnız dış ya da yalnız iç toplamda */
  private tekKume(d: Fn, a: Fn, i: Ifade) {
    const ic: Fn[] = [];
    const topla = (x: Dugum): void => void (toplamMi(x) ? ic.push(x) : cocuklar(x).forEach(topla));
    if (a.a[0]) topla(a.a[0]);
    if (!ic.length || (d.kume ? ic.some((x) => x.kume) : !ic.every((x) => x.kume))) return;
    const kume = d.kume ?? ic[0].kume!;
    const yazi = i.acik.metin.slice(kume.s, kume.e);
    const ayni = new Set(ic.map((x) => x.kume && kumeYaz(x.kume, { yt: i.acik.yt, bicim: 'anlam' }))).size === 1;
    this.bulgu('C12', i, d, `Set analysis yalnız ${d.kume ? 'dış' : 'iç'} toplamda; ${d.kume ? 'Aggr’ın içindeki' : 'dıştaki'} toplam seçili bütün kayıtlarla çalışıyor.`, {
      onem: d.kume ? 'uyari' : undefined,
      oneri: ayni ? this.degistir(d, i, (d.kume ? ic : [d]).map((x) => ({ s: this.parantezSonrasi(x, i), e: this.parantezSonrasi(x, i), yeni: `${yazi} ` }))) : undefined,
    });
  }

  /** D9: Count(Anahtar) */
  private anahtarSayimi(d: Fn, arg: Dugum, i: Ifade) {
    if (!['count', 'numericcount', 'textcount'].includes(d.ad) || d.distinct || !this.model) return;
    const sonuc = (x: Dugum): Alan[] => (x.k === 'alan' && !this.degiskenAdi(x) ? [x] : fnMi(x, 'if') ? x.a.slice(1).flatMap(sonuc) : []);
    const a = sonuc(arg).find((x) => this.model!.tablolar(x.ad).length > 1);
    if (!a) return;
    this.bulgu('D9', i, d, `${a.ad} ${this.model.tablolar(a.ad).join(', ')} tablolarını bağlıyor; hangi tablonun kayıtlarının sayılacağı belirsiz.`, { oneri: this.duz({ ...d, distinct: true }, i) });
  }

  /** B6: sıralama alanının farklı değeri daha çoksa aynı metin mutlaka yinelenir */
  private siraliConcat(d: Fn, i: Ifade) {
    if (d.ad !== 'concat' || !d.distinct || d.a.length < 3 || !this.model) return;
    const [deger, sira] = [d.a[0], d.a[2]].map((x) => [...new Set(this.alanlar(x).map((a) => a.ad))]);
    if (deger.length !== 1 || sira.length !== 1 || deger[0] === sira[0] || icerir(d.a[2], toplamMi)) return;
    const [fd, fs] = [this.model.farkli(deger[0]), this.model.farkli(sira[0])];
    if (!fd || !fs || fs <= fd) return;
    this.bulgu('B6', i, d, `Tekrarlar ${deger[0]} ve ${sira[0]} çiftine göre eleniyor; ${sira[0]} alanında ${say(fs)}, ${deger[0]} alanında ${say(fd)} farklı değer var, aynı değer birden çok kez yazılır.`, { oneri: this.duz({ ...d, a: d.a.slice(0, 2) }, i) });
  }

  /** D10: Avg(Kar/Ciro), Avg(KarOrani). Sum(A/B) tek başına bulgu değildir (kur bölmesi doğru olabilir) */
  private oranOrtalamasi(d: Fn, arg: Dugum, i: Ifade): boolean {
    if (d.ad !== 'avg') return false;
    if (arg.k === 'iki' && arg.op === '/' && this.satirAlani(arg.l) && this.satirAlani(arg.r)) {
      const topla = (x: Dugum) => this.duz({ ...d, ad: 'sum', ozgunAd: 'Sum', distinct: undefined, a: [x] }, i);
      this.bulgu('D10', i, d, `${kes(this.kaynak(arg, i))} oranının düz ortalaması alınıyor; küçük kayıt büyükle aynı ağırlıkta.`, { oneri: `${topla(arg.l)}/${topla(arg.r)}` });
      return true;
    }
    if (arg.k === 'alan' && !this.degiskenAdi(arg) && oranAdi(arg.ad)) this.bulgu('D10', i, d, `${arg.ad} adına göre bir oran; düz ortalaması alınıyor. Payı ve paydası modelde varsa ayrı toplanmalı.`);
    return false;
  }

  /** A11: Sum(Tutar*BuYilMi). Dönen: bayrak sayılan alanlar */
  private bayrakCarpimi(d: Fn, arg: Dugum, i: Ifade): Set<string> {
    const bos = new Set<string>();
    if (!['sum', 'avg', 'count'].includes(d.ad)) return bos;
    const carpan = (x: Dugum): Dugum[] => (x.k === 'iki' && x.op === '*' ? [...carpan(x.l), ...carpan(x.r)] : [x]);
    const l = carpan(arg);
    if (l.length < 2) return bos;
    const adli = (x: Dugum) => x.k === 'alan' && bayrakAdi(x.ad);
    const bayrak = l.filter((x) => {
      if (x.k !== 'alan' || this.degiskenAdi(x) || isaretAdi(x.ad)) return false;
      const f = this.model?.farkli(x.ad);
      return f === undefined ? !this.model && adli(x) : f > 0 && f <= 2 && this.model!.sayisal(x.ad) !== false;
    }) as Alan[];
    const kalan = l.filter((x) => !(bayrak as Dugum[]).includes(x));
    if (!bayrak.length || !kalan.some((x) => this.satirAlani(x))) return bos;
    const emin = bayrak.every(adli);
    const ad = bayrak.map((x) => x.ad).join(', ');
    const carpim = kalan.reduce((a, b) => ({ k: 'iki', op: '*', l: a, r: b, s: a.s, e: b.e }));
    const kume: Kume = { s: 0, e: 0, terimler: [{ s: 0, e: 0, d: bayrak.map((x) => ({ s: 0, e: 0, alan: x.ad, op: '*=', ogeler: [{ s: 0, e: 0, t: 'deger', v: '1', q: 'ciplak' }] })) }] };
    this.bulgu('A11', i, d, `Kayıtlar ${ad} ile çarpılarak süzülüyor${emin ? '' : ' (alanda en çok 2 farklı değer var; değerleri 0 ve 1 ise geçerli)'}${d.ad === 'sum' ? '' : `; ${d.ozgunAd} sıfırla çarpılan kayıtları da hesaba katar, sonuç yanlış`}.`, {
      onem: emin ? undefined : 'bilgi',
      oneri: d.kume ? undefined : this.duz({ ...d, kume, a: [carpim, ...d.a.slice(1)] }, i),
    });
    return new Set(bayrak.map((x) => x.ad));
  }

  /** Modele bağlı olmayan tek değerli alan (kur gibi) */
  private bagimsizTek(ad: string, oteki: string[]): boolean {
    const t = this.model!.tablolar(ad);
    return this.model!.farkli(ad) === 1 && t.length === 1 && !this.model!.yol(t[0], new Set(oteki.flatMap((x) => this.model!.tablolar(x))));
  }
  /** Ondalık virgüllü yerel ayarda $(=Only(Kur)) ifadeyi bozar, noktaya çevrilir */
  private tekDeger(ad: string) {
    return `$(=Replace(Only(${alanYaz(ad)}),',','.'))`;
  }

  private carpimlar(d: Dugum, out: Dugum[] = []): Dugum[] {
    if (toplamMi(d) || fnMi(d, 'aggr')) return out;
    if (d.k === 'iki' && (d.op === '*' || d.op === '/') && this.satirAlani(d.l) && this.satirAlani(d.r)) {
      out.push(d);
      return out;
    }
    cocuklar(d).forEach((x) => this.carpimlar(x, out));
    return out;
  }

  private farkliTablolar(d: Fn, arg: Dugum, alanlar: string[], i: Ifade, oran: boolean, bayrak: Set<string>) {
    if (alanlar.length > 1 && this.model) {
      const t = alanlar.map((a) => this.model!.tablolar(a));
      if (t.every((x) => x.length) && !t[0].some((x) => t.every((y) => y.includes(x)))) {
        const c = this.carpimlar(arg)[0];
        const yazi = alanlar.map((a, n) => `${a} (${t[n].join(', ')})`).join(', ');
        const ada = alanlar.filter((a) => this.bagimsizTek(a, alanlar.filter((x) => x !== a)));
        const kalan = alanlar.filter((a) => !ada.includes(a));
        const kt = kalan.map((a) => this.model!.tablolar(a));
        if (ada.length && kalan.length && kt[0].some((x) => kt.every((y) => y.includes(x)))) {
          this.bulgu('D1', i, d, `${ada.join(', ')} modele bağlı değil ve tek değeri var; toplamın içinde durduğu için motor kayıtlarla birleştirip geçici tablo kuruyor. Değeri toplamdan önce yerine yaz.`, {
            oneri: this.degistir(d, i, this.alanlar(d, true).concat(d.a.flatMap((x) => this.alanlar(x, true))).filter((a) => ada.includes(a.ad)).map((a) => ({ s: a.s, e: a.e, yeni: this.tekDeger(a.ad) }))),
          });
          return;
        }
        const kucuk = this.kucukBirlesim(t);
        this.bulgu('D1', i, d, `Tek toplam içinde farklı tablolardan alan var: ${yazi}.${kucuk ? ` Ölçünün dışındaki tablo küçük (${say(kucuk)} satır), etkisi sınırlı.` : ''}`, {
          onem: kucuk ? 'uyari' : undefined,
          is: c
            ? { tur: 'Kolon', script: `${this.duz(c, i)} as [Yeni_Kolon]`, not: `Önce alanları aynı tabloya getir (ApplyMap ya da Join): ${yazi}.`, alanlar, anahtar: this.n(c, i), kaynak: c }
            : { tur: 'Alan taşıma', not: `Alanları ölçünün tablosuna getir (ApplyMap ya da Join): ${yazi}.`, alanlar, anahtar: `tasima|${[...alanlar].sort().join('|')}` },
        });
        return;
      }
    }
    for (const c of this.carpimlar(arg)) {
      const al = [...new Set(this.alanlar(c, true).map((a) => a.ad))];
      if (al.filter((a) => !bayrak.has(a)).length < 2 || (oran && c === arg)) continue;
      this.bulgu('D1', i, c, `${kes(this.kaynak(c, i))} her kayıtta hesaplanıyor${this.model ? ' (alanlar aynı tabloda)' : '; model okunamadığı için alanların tablosu bilinmiyor'}.`, {
        onem: 'bilgi',
        is: { tur: 'Kolon', script: `${this.duz(c, i)} as [Yeni_Kolon]`, alanlar: al },
      });
    }
  }

  /** En büyük tablonun dışındakiler küçükse en büyüğünün satır sayısı; sayı bilinmiyorsa ya da kayıt çoğalabiliyorsa undefined */
  private kucukBirlesim(t: string[][]): number | undefined {
    const m = this.model!;
    const l = t.map((x) => x.map((ad) => ({ ad, n: m.satirBilinen(ad) })).sort((a, b) => (a.n ?? Infinity) - (b.n ?? Infinity))[0]);
    if (l.some((x) => x.n === undefined)) return undefined;
    const ana = l.reduce((a, b) => (b.n! > a.n! ? b : a));
    const oteki = l.filter((x) => x.ad !== ana.ad);
    const n = Math.max(...oteki.map((x) => x.n!));
    if (n >= this.lim.buyukTablo) return undefined;
    return oteki.every((x) => m.yol(ana.ad, new Set([x.ad]))?.every((a) => !m.ikiYandaTekrar(a))) ? n : undefined;
  }

  /** D6: Sum(A+B) */
  private boslu(d: Fn, arg: Dugum, i: Ifade) {
    if (!['sum', 'avg'].includes(d.ad) || arg.k !== 'iki' || (arg.op !== '+' && arg.op !== '-')) return;
    const terim: { x: Dugum; eksi: boolean }[] = [];
    const topla = (x: Dugum, eksi: boolean) => {
      if (x.k === 'iki' && (x.op === '+' || x.op === '-')) {
        topla(x.l, eksi);
        topla(x.r, x.op === '-' ? !eksi : eksi);
      } else terim.push({ x, eksi });
    };
    topla(arg, false);
    const alanli = terim.filter((t) => this.satirAlani(t.x));
    if (alanli.length < 2 || new Set(alanli.map((t) => this.anlam(t.x, i))).size < 2) return;
    const kume = d.kume ? `${goster(i.acik.metin.slice(d.kume.s, d.kume.e), i.acik.yt)} ` : '';
    const oneri = `${d.ozgunAd}(${kume}${d.total === true ? 'total ' : ''}RangeSum(${terim.map((t) => (t.eksi ? `-${t.x.k === 'iki' ? `(${this.duz(t.x, i)})` : this.duz(t.x, i)}` : this.duz(t.x, i))).join(', ')}))`;
    this.bulgu('D6', i, d, `${alanli.map((t) => kes(this.kaynak(t.x, i), 30)).join(' ile ')} toplanıyor; biri boşsa kayıt düşer.`, { oneri: Array.isArray(d.total) ? undefined : oneri });
  }

  private boyutAlanlari(n: HamNesne): Set<string> {
    const out = new Set<string>();
    for (const b of n.boyutlar)
      for (const a of b.alanlar) {
        const m = a.includes('$(') ? ac(a, this.tanimlar).metin.trim() : a;
        const ad = m.replace(/^\[(.*)\]$/, '$1');
        if (!m.startsWith('=') && (m === a || this.model?.var(ad))) out.add(ad);
        else {
          try {
            for (const x of this.alanlar(ayristir(m))) out.add(x.ad);
          } catch {
            /* boyut ifadesi ayrı raporlanır */
          }
        }
      }
    return out;
  }

  /** D7, D8: ölçünün tablosu ile boyutun tablosu arasındaki bağ */
  private boyutIliskisi(d: Fn, alanlar: string[], i: Ifade, c: Ctx) {
    if (!this.model || !alanlar.length || d.total) return;
    const boyutlar = c.aggr ? c.aggr.a.slice(1).flatMap((b) => { const x = b.k === 'liste' ? b.a[0] : b; return x.k === 'alan' ? [x.ad] : []; }) : [...this.boyutAlanlari(i.nesne)];
    if (!boyutlar.length) return;
    const t = alanlar.map((a) => this.model!.tablolar(a));
    const ortak = t[0].filter((x) => t.every((y) => y.includes(x)));
    if (!ortak.length) return; // D1
    for (const b of boyutlar) {
      const bt = new Set(this.model.tablolar(b));
      if (!bt.size || ortak.some((x) => bt.has(x))) continue;
      const yollar = ortak.map((o) => ({ o, y: this.model!.yol(o, bt) }));
      const bagli = yollar.filter((x) => x.y).sort((x, y) => x.y!.length - y.y!.length)[0];
      const kimlik = (o: string, h: string) => `${o}|${h}`;
      if (!bagli) {
        // ada tablo: ifade boyutu kendisi kullanıyorsa bilerek yapılmıştır
        if (icerir(i.kok, (x) => x.k === 'alan' && x.ad === b) || i.acik.yt.length || this.kumedeGecen(i.kok, b)) continue;
        if (alanlar.length === 1 && this.bagimsizTek(alanlar[0], [b])) {
          this.bulgu('D8', i, d, `${alanlar[0]} modele bağlı değil ve tek değeri var; ${b} kırılımında her satırda aynı değer gelir. Bilerek yapıldıysa modelde ilişki kurmak yerine değeri doğrudan yaz.`, { onem: 'bilgi', boyut: b, kimlik: `d8|${b}|${this.n(d, i)}`, oneri: this.tekDeger(alanlar[0]) });
          continue;
        }
        this.bulgu('D8', i, d, `${b} (${[...bt].join(', ')}) ile ölçünün tablosu (${ortak.join(', ')}) arasında bağ yok; her satırda aynı rakam çıkar.`, {
          boyut: b, kimlik: `d8|${b}|${this.n(d, i)}`, is: { tur: 'İlişki', not: `${[...bt][0]} ile ${ortak[0]} arasında ilişki kur.`, alanlar: [b, ...alanlar], anahtar: `iliski|${kimlik(ortak[0], [...bt][0])}` },
        });
        continue;
      }
      const yol = bagli.y!;
      const son = yol[yol.length - 1].b;
      const cog = yol.find((a) => this.model!.cogaltir(a));
      if (cog && ortak.length === 1 && this.model.ikiYandaTekrar(cog)) {
        const k = cog.alanlar[0];
        const x = this.tekrarliAnahtar.get(k) ?? { a: cog.a, b: cog.b, boyut: new Set<string>(), nesne: new Set<string>() };
        x.boyut.add(b);
        x.nesne.add(i.nesne.id);
        this.tekrarliAnahtar.set(k, x);
      }
      if (cog && ortak.length === 1 && (d.ad === 'sum' || (d.ad === 'count' && !d.distinct))) {
        this.bulgu('D8', i, d, `Ölçü ${bagli.o} tablosundan, boyut ${b} ${son} tablosundan. ${cog.a} tablosunun bir satırı ${cog.b} tablosunda birden çok satıra bağlanıyor (${cog.alanlar[0]}), aynı tutar birden çok ${b} satırında tam görünür.`, {
          boyut: b, kimlik: `d8|${b}|${this.n(d, i)}`, is: { tur: 'İlişki', not: `${alanlar.join(', ')} değerini script’te ${cog.b} satırlarına dağıt ya da ${cog.b} seviyesindeki ölçüyü kullan.`, alanlar: [b, ...alanlar], anahtar: `dagit|${kimlik(bagli.o, cog.b)}|${alanlar.join()}` },
        });
      }
      const buyuk = yol.map((a) => a.b).filter((x) => this.model!.satirSayisi(x) >= this.lim.buyukTablo);
      // aynı nesnede aynı tablodan gelen her ölçü için ayrı bulgu yazılmaz: çözüm tek
      const d7 = `${i.nesne.id}|${bagli.o}|${b}`;
      if (buyuk.length && !this.d7Yazildi.has(d7)) {
        this.d7Yazildi.add(d7);
        this.bulgu('D7', i, d, `Ölçü ${bagli.o}, boyut ${b} ${son} tablosundan (nesnedeki bütün ${bagli.o} ölçüleri için geçerli); arada büyük tablo var: ${buyuk.map((x) => `${x} (${say(this.model!.satirSayisi(x))} satır)`).join(', ')}.`, {
          boyut: b, kimlik: `d7|${bagli.o}|${son}|${b}`, is: { tur: 'Alan taşıma', script: buyuk.length === 1 && yol.length === 1 ? `ApplyMap('Map_${b}', ${alanYaz(yol[0].alanlar[0])}) as ${alanYaz(b)}` : undefined, not: `${b} alanını ${bagli.o} tablosuna getir ya da ${buyuk.join(', ')} ile birleştir.`, alanlar: [b], anahtar: `d7|${bagli.o}|${b}` },
        });
      }
    }
  }
  /** J6: iki tabloda da tekrar eden anahtar ve onun üzerinden gelen boyutlar */
  private readonly tekrarliAnahtar = new Map<string, { a: string; b: string; boyut: Set<string>; nesne: Set<string> }>();
  private readonly d7Yazildi = new Set<string>();
  private kumedeGecen(d: Dugum, alan: string): boolean {
    return icerir(d, (x) => (x.k === 'fn' || x.k === 'kumeli') && !!x.kume?.terimler.some((t) => t.d.some((m) => m.alan === alan || m.ogeler.some((o) => o.t === 'alan' && o.ad === alan))));
  }

  // ---------- C: Aggr ----------
  private aggrKurallari(d: Fn, i: Ifade, c: Ctx) {
    if (c.aggr) this.bulgu('C2', i, c.aggr, 'Aggr içinde ikinci bir Aggr var.', { is: { tur: 'Özet tablo', not: `İçteki hesaplamayı script’te Group By ile özet tabloya al: ${kes(this.kaynak(d, i), 120)}`, alanlar: this.aggrBoyutlari(d), toplam: d } });
    if (i.yer === 'Boyut' && !c.aggr) this.bulgu('C1', i, d, `Boyut değerleri Aggr ile üretiliyor.`, { is: { tur: 'Özet tablo', not: 'Hesaplama seçimden bağımsız: script’te Group By ile kolon yap.', alanlar: this.aggrBoyutlari(d), toplam: d } });
    const boyutlar = d.a.slice(1);
    for (const b of boyutlar) {
      const x = b.k === 'liste' ? b.a[0] : b;
      if (x.k === 'alan' && !this.degiskenAdi(x)) continue;
      if (x.k === 'yt' || x.k === 'alan') continue;
      const alan = this.alanlar(x)[0]?.ad;
      this.bulgu('C7', i, d, `Aggr boyutu alan değil, ifade: ${kes(this.kaynak(x, i))}.`, { is: { tur: F.TARIH.has(x.k === 'fn' ? x.ad : '') ? 'Takvim' : 'Kolon', script: `${this.duz(x, i)} as [Yeni_Alan]`, alanlar: alan ? [alan] : [], anahtar: this.n(x, i), kaynak: x } });
    }
    if (!c.tekSefer) this.aggrKapsami(d, i, c);
    const ic = d.a[0];
    if (ic && !boyutlar.some((b) => b.k === 'liste') && icerir(ic, (x) => x.k === 'fn' && ['above', 'below', 'top', 'bottom'].includes(x.ad))) {
      const son = boyutlar[boyutlar.length - 1];
      const oneri = son?.k === 'alan' ? `Aggr(${[ic, ...boyutlar.slice(0, -1)].map((x) => this.duz(x, i)).join(', ')}, (${alanYaz(son.ad)},(NUMERIC,ASCENDING)))` : undefined;
      this.bulgu('C8', i, d, 'Above/Below satır sırasına bağlı ama Aggr boyutunda sıra yazılmamış.', { oneri });
    }
    // Max(Aggr(NODISTINCT …)): Sum sarmalı aynı değeri kayıt sayısı kadar toplar, onun için hazır öneri yazılmaz
    const sar = c.agg?.a[0] === d && ['max', 'min', 'avg', 'sum'].includes(c.agg.ad) ? c.agg : undefined;
    if (d.nodistinct && (!c.agg || sar) && !c.aggr && ic && toplamMi(ic) && i.yer === 'Ölçü' && boyutlar.every((b) => b.k === 'alan')) {
      const kume = ic.kume ? `${goster(i.acik.metin.slice(ic.kume.s, ic.kume.e), i.acik.yt)} ` : '';
      this.bulgu('C6', i, sar ?? d, `Üst toplam için ${boyutlar.map((b) => (b as Alan).ad).join(', ')} bazında ara tablo kuruluyor.`, {
        oneri: ic.total || sar?.kume || sar?.total || sar?.distinct || sar?.ad === 'sum' ? undefined : `${ic.ozgunAd}(${kume}${ic.distinct ? 'distinct ' : ''}TOTAL <${boyutlar.map((b) => alanYaz((b as Alan).ad)).join(', ')}> ${ic.a.map((x) => this.duz(x, i)).join(', ')})`,
      });
    }
  }
  /** C9, C10, C11, D11 */
  private aggrKapsami(d: Fn, i: Ifade, c: Ctx) {
    const boyut = [...new Set(this.aggrBoyutlari(d))];
    const ic = d.a[0];
    const yalin = d.a.slice(1).every((b) => (b.k === 'liste' ? b.a[0] : b).k === 'alan');
    // C10: Aggr(If(Sum(X)>5, Musteri), Musteri) doğrudur, boyut alanı tek değerlidir
    const ham = ic ? this.alanlar(ic, true).filter((a) => !boyut.includes(a.ad) && this.model?.var(a.ad) !== false) : [];
    if (ham.length)
      this.bulgu('C10', i, d, `Aggr içinde ${[...new Set(ham.map((a) => a.ad))].join(', ')} toplamasız; ${boyut.join(', ') || 'boyut'} başına birden çok değer varsa sonuç boş olur.`, {
        oneri: ic.k === 'alan' && c.agg && ['sum', 'min', 'max'].includes(c.agg.ad) ? this.degistir(d, i, [{ s: ic.s, e: ic.e, yeni: `${c.agg.ozgunAd}(${this.duz(ic, i)})` }]) : undefined,
      });
    if (i.yer === 'Ölçü' && i.nesne.hiperkup && !c.aggr && !d.nodistinct && yalin && boyut.length) {
      const grafik = [...this.boyutAlanlari(i.nesne)];
      // Aggr'ın üretebileceği satır, grafiğin boyutundaki değerden azsa her değere satır düşmez: kesin
      const enCok = boyut.reduce((t, b) => t * (this.model?.farkli(b) || Infinity), 1);
      const dar = grafik.find((g) => !boyut.includes(g) && (this.model?.farkli(g) ?? 0) > enCok);
      if (dar && !c.agg?.total) this.bulgu('C9', i, d, `Aggr yalnız ${boyut.join(', ')} bazında (en çok ${say(enCok)} satır), grafiğin ${dar} boyutunda ${say(this.model!.farkli(dar)!)} değer var; kalan satırlar boş gelir.`, {
        oneri: this.degistir(d, i, [{ s: d.e - 1, e: d.e - 1, yeni: `, ${alanYaz(dar)}` }]),
      });
      else if (!c.agg && boyut.some((b) => !grafik.includes(b))) {
        const dis = ic && toplamMi(ic) ? ({ sum: 'Sum', count: 'Sum', max: 'Max', min: 'Min' } as Record<string, string>)[ic.ad] : undefined;
        this.bulgu('C11', i, d, `Aggr ${boyut.join(', ')} başına bir değer üretiyor ama dışında toplama yok; satıra birden çok değer düşünce boş gelir.`, { oneri: dis && `${dis}(${this.kaynak(d, i)})` });
      }
    }
    if (this.gereksizAggr.has(d) || !this.model) return;
    for (const b of boyut) {
      const t = this.model.tablolar(b);
      const f = this.model.farkli(b) ?? 0;
      if (t.length < 2 || f < this.lim.anahtarDeger) continue;
      const baslik = t.find((x) => this.model!.satirSayisi(x) === f);
      this.bulgu('D11', i, d, `Aggr boyutu ${b}, ${t.join(', ')} tablolarını bağlayan anahtar (${say(f)} farklı değer).`, {
        kimlik: `d11|${b}`,
        is: { tur: 'Kolon', script: `${alanYaz(b)} as [${b}_Kopya]`, not: `${baslik ? `${baslik} tablosuna` : 'Anahtarın her satırda tek olduğu başlık tablosuna'} ekle, Aggr’da onu kullan.`, alanlar: [b], anahtar: `kopya|${b}`, kaynak: null },
      });
    }
  }
  private aggrBoyutlari(d: Fn): string[] {
    return d.a.slice(1).flatMap((b) => this.alanlar(b.k === 'liste' ? b.a[0] : b)).map((a) => a.ad);
  }

  // ---------- E: set analysis ----------
  private kumeKurallari(k: Kume, i: Ifade, c: Ctx = {}, f?: Fn) {
    for (const t of k.terimler) {
      for (const d of t.d) {
        this.gizliSet(d, t, i, c, f);
        this.degistiriciKurallari(d, i, t);
      }
      const sabit = t.d.filter((d) => ['=', '*=', '-='].includes(d.op) && (!d.terim || (tersiMi(d) && d.op !== '-=')) && d.ogeler.length && d.ogeler.every((o) => o.t === 'deger' && !/[\uE000]/.test(o.v) && !(o.q === 'cift' && /^[<>=]/.test(o.v)) && !this.degiskenden(i, o)));
      if (new Set(sabit.map((d) => d.alan)).size >= this.lim.sabitAlan) {
        const kosul = sabit.map((d) => {
          const v = d.ogeler.map((o) => (o.t === 'deger' ? (o.q === 'ciplak' && /^-?\d+(\.\d+)?$/.test(o.v) ? o.v : metinYaz(o.v)) : ''));
          const joker = d.ogeler.some((o) => o.t === 'deger' && o.q !== 'metin' && /[*?]/.test(o.v));
          return `${d.op === '-=' || tersiMi(d) ? `Len(Trim(${alanYaz(d.alan)}))>0 and not ` : ''}${joker ? 'WildMatch' : 'Match'}(${alanYaz(d.alan)}, ${v.join(', ')})`;
        });
        const ezilen = sabit.filter((d) => d.op === '=').map((d) => `${alanYaz(d.alan)}=`);
        const alanlar = sabit.map((d) => d.alan);
        this.bulgu('E7', i, t, `${alanlar.join(', ')} alanlarında sabit koşul var (${alanlar.length} alan).`, {
          oneri: `{<Yeni_Bayrak={1}${ezilen.length ? `, ${ezilen.join(', ')}` : ''}>}`,
          kimlik: `e7|${kosul.slice().sort().join('&')}`,
          is: { tur: 'Bayrak', script: `If(${kosul.join(' and ')}, 1, 0) as [Yeni_Bayrak]`, not: 'Alanlar farklı tablolardaysa önce aynı tabloya getirilmeli.', alanlar, kaynak: null },
        });
      }
    }
  }

  private degistiriciKurallari(d: Degistirici, i: Ifade, t: KumeTerim) {
    const alan = d.alanYt !== undefined ? goster(`\uE000${d.alanYt}\uE001`, i.acik.yt) : d.alan;
    const farkli = this.model?.farkli(d.alan);
    const yt = (o: KumeOge, s: string) => {
      const m = o.t === 'yt' ? [String(o.i)] : o.t === 'deger' ? [...o.v.matchAll(/\uE000(\d+)\uE001/g)].map((x) => x[1]) : [];
      return m.some((n) => new RegExp(`\\b${s}\\s*\\(`, 'i').test(i.acik.yt[Number(n)]?.ifade ?? ''));
    };
    // {'a'}-{'b'} ya da -{'a'} yazımında öbür parçalar ve işaret korunur
    const tekDeger = (yeni: string, o: KumeOge) => (d.terim ? `{<${this.degistir(d, i, [{ s: o.s, e: o.e, yeni }])}>}` : `{<${alanYaz(d.alan)}${d.op}{${yeni}}>}`);
    for (const o of d.ogeler) {
      if (o.t === 'pe') {
        if (o.kume) this.kumeKurallari(o.kume, i);
        continue;
      }
      if (o.t === 'alan') {
        if (!o.durum && o.ad !== d.alan && !d.terim?.some((t) => t.on?.includes('-') || t.op === '+' || t.op === '/') && this.model?.var(o.ad) !== false) {
          this.bulgu('E1', i, d, `${alan} alanı ${o.ad} alanının yalnız seçili değerlerini alıyor; ${o.ad} alanında seçim yoksa sonuç 0 olur.`, { is: { tur: 'Bayrak', script: `If(${alanYaz(d.alan)}=${alanYaz(o.ad)}, 1, 0) as [Yeni_Bayrak]`, not: 'Set analysis seçili değer listesini eşitler, bayrak satır satır karşılaştırır: eski ve yeni rakamı karşılaştır.', alanlar: [d.alan, o.ad], kaynak: null } });
        }
        continue;
      }
      if (yt(o, 'GetFieldSelections') || yt(o, 'GetCurrentSelections')) {
        this.bulgu('E6', i, d, `${alan} filtresi GetFieldSelections metniyle yazılıyor.`, { oneri: d.alanYt === undefined && !d.terim ? `{<${alanYaz(d.alan)}${d.op}P(${alanYaz(d.alan)})>}` : undefined });
        break;
      }
      if (yt(o, 'Concat')) {
        this.bulgu('E5', i, d, `${alan} filtresi Concat ile metne çevrilen değer listesinden yazılıyor.`, { oneri: d.alanYt === undefined && !d.terim ? `{<${alanYaz(d.alan)}${d.op}P(${alanYaz(d.alan)})>}` : undefined });
        break;
      }
      if (this.hesapliTarih(d, o, i, t)) break;
      if (o.t !== 'deger') continue;
      const dinamik = o.v.includes('\uE000');
      if (o.q === 'metin' && o.v.includes('*')) {
        this.bulgu('E2', i, d, `'${kes(goster(o.v, i.acik.yt), 40)}' tek tırnakta: * joker değil, harf sayılır.`, { oneri: tekDeger(`"${goster(o.v, i.acik.yt)}"`, o) });
        continue;
      }
      const arama = o.q === 'cift' && o.v.trimStart().startsWith('=');
      const joker = o.q !== 'metin' && !arama && /[*?]/.test(o.v) && !/^\**$/.test(o.v.trim());
      if (arama || joker) {
        const cok = farkli !== undefined && farkli > this.lim.aramaDeger;
        this.bulgu('E8', i, d, `${alan} içinde ${arama ? 'hesaplamalı' : 'jokerli'} arama yapılıyor${farkli !== undefined ? ` (${say(farkli)} farklı değer)` : ''}.`, {
          onem: cok ? 'uyari' : undefined,
          is: joker && !dinamik && !this.degiskenden(i, o) ? { tur: 'Bayrak', script: `If(WildMatch(${alanYaz(d.alan)}, ${metinYaz(o.v)}), 1, 0) as [Yeni_Bayrak]`, not: 'Koşul sabitse.', alanlar: [d.alan], kaynak: null } : undefined,
        });
        if (arama) this.altIfade(o.v.trimStart().slice(1).replace(/\uE000(\d+)\uE001/g, (_, n) => i.acik.yt[Number(n)]?.ham ?? ''), i, goster(o.v, i.acik.yt));
      } else if (o.q === 'cift' && !dinamik && !/^\s*[<>]/.test(o.v) && !/^\**$/.test(o.v.trim())) {
        this.bulgu('E3', i, d, `"${kes(o.v, 40)}" çift tırnakta: birebir değer değil, arama.`, { oneri: tekDeger(metinYaz(o.v), o) });
      }
      if (!dinamik && !this.degiskenden(i, o) && this.donemMi(d.alan, o.v)) {
        this.bulgu('E4', i, d, `${alan} için dönem elle yazılmış: ${kes(o.v, 30)}.`, { oneri: /^\d{4}$/.test(o.v.trim()) && !d.terim ? `{<${alanYaz(d.alan)}={$(=Max(${alanYaz(d.alan)}))}>}` : undefined });
      }
    }
  }
  /** Set değerinin tamamı tek bir $(=…) ise içindeki hesap; ">=$(=…)" gibi aramada undefined */
  private tekHesap(d: Degistirici, o: KumeOge, i: Ifade): { y: YerTutucu; k: Dugum } | undefined {
    if (d.alanYt !== undefined) return undefined;
    const no = o.t === 'yt' ? o.i : o.t === 'deger' ? Number(/^\s*\uE000(\d+)\uE001\s*$/.exec(o.v)?.[1] ?? NaN) : NaN;
    const y = i.acik.yt[no];
    if (!y?.ifade) return undefined;
    try {
      return { y, k: ayristir(ac(y.ifade, this.tanimlar).metin) };
    } catch {
      return undefined;
    }
  }

  /** E13, E14, E15, E16 */
  private gizliSet(d: Degistirici, t: KumeTerim, i: Ifade, c: Ctx, f?: Fn) {
    if (d.op === '-=' && d.ogeler.length && d.alanYt === undefined) {
      const bos = this.model?.bos(d.alan);
      if (bos !== 0 && this.model?.var(d.alan) !== false)
        this.bulgu('E16', i, d, bos ? `${d.alan} alanı ${say(bos)} kayıtta boş; -= bu kayıtları da dışarıda bırakıyor.` : `-= ile ${d.alan} alanı boş olan kayıtlar da dışarıda kalır; alanda boş değer olup olmadığı okunamadı.`, { onem: bos ? undefined : 'bilgi', ...this.bosKalsinOnerisi(d, t, i) });
    }
    if ((d.op !== '=' && d.op !== '*=') || d.ogeler.length !== 1 || d.terim) return;
    const h = this.tekHesap(d, d.ogeler[0], i);
    if (!h) return;
    this.tekSecimDegeri(d, h, i);
    this.aySonu(d, h, i, f);
    if (d.op === '=' && this.oncekiDonemMi(d.alan, h.k)) this.oncekiDonem(d, h.k, t, i, c, f);
  }

  /** K10: {<Tarih={'$(=Date(AddMonths(Max(Tarih),-1)))'}>}, yalnız bakiye ve stok gibi dönem sonu değeri toplanırken */
  private aySonu(d: Degistirici, { y, k }: { y: YerTutucu; k: Dugum }, i: Ifade, f?: Fn) {
    const a = ayGeri(k);
    if (!a || !stokMu([...this.alanlar(f ?? i.kok).map((x) => x.ad), i.etiket ?? '', i.nesne.baslik])) return;
    const o = { yt: ac(y.ifade!, this.tanimlar).yt };
    this.bulgu('K10', i, d, `${kes(yaz(a.x, o))} ayın aynı gününe gider: 30 Haziran’dan 30 Mayıs’a. Bir önceki ayın son günü 31 Mayıs ise bakiyesi alınmaz.`, {
      ...tekOneri(`{<${alanYaz(d.alan)}${d.op}{'$(=Date(Floor(MonthEnd(${yaz(a.tarih, o)}, -${a.ay}))))'}>}`, 'Varsayım: istenen, önceki ayın son günü. Ay ortasındaki bir gün geçen ayın aynı günüyle karşılaştırılıyorsa bugünkü yazım doğrudur.'),
    });
  }

  /** E15: {<Yil={$(=Only(Yil))}>} */
  private tekSecimDegeri(d: Degistirici, { y, k }: { y: YerTutucu; k: Dugum }, i: Ifade) {
    const a = fnMi(k, 'only') && !k.kume ? k.a[0] : k;
    if (a?.k !== 'alan' || this.degiskenAdi(a) || this.model?.var(a.ad) === false || this.model?.tekSecim(a.ad)) return;
    const duz = (x: string) => x.toLowerCase().replace(/[\s[\]]/g, '');
    const metinler = [i.ham.metin, ...i.nesne.ifadeler.filter((x) => x.yer === 'Hesaplama koşulu' || x.yer === 'Gösterme koşulu').map((x) => x.metin)].map((x) => duz(goster(ac(x, this.tanimlar).metin, ac(x, this.tanimlar).yt)));
    const ad = duz(a.ad);
    if (metinler.some((m) => [`getselectedcount(${ad}`, `getpossiblecount(${ad}`, `count(distinct${ad})`].some((x) => m.includes(x)))) return;
    const tarih = this.model ? !['degil', undefined].includes(this.model.tarihTuru(a.ad)) : tarihAdi(a.ad);
    this.bulgu('E15', i, d, `${kes(y.ham, 40)} yalnız ${a.ad} alanında tek değer varken sonuç verir; seçim yokken ya da birden çok değer seçiliyken 0 görünür.`, {
      oneri: zamanAdi(a.ad) || tarih ? `{<${alanYaz(d.alan)}${d.op}{${tarih ? `'$(=Date(Max(${alanYaz(a.ad)})))'` : `$(=Max(${alanYaz(a.ad)}))`}}>}` : undefined,
    });
  }

  /** Max(Yil)-1, AddMonths(Max(Tarih),-1), YearStart(Today(),-1) */
  private oncekiDonemMi(alan: string, k: Dugum): boolean {
    if (!zamanAdi(alan) && ['degil', undefined].includes(this.model?.tarihTuru(alan))) return false;
    const eksi = (x?: Dugum) => x?.k === 'tek' && x.op === '-' && x.x.k === 'sayi';
    return icerir(k, (x) => (x.k === 'iki' && x.op === '-' && x.r.k === 'sayi' && x.r.v > 0 && !sabitMi(x.l)) || (x.k === 'fn' && F.TARIH.has(x.ad) && eksi(x.a[1])));
  }

  /** Tablonun dönem alanları ve tablonun takvim olup olmadığı. Hareket tablosundaki başka tarihler (vade, açılış) takvimin parçası değildir */
  private takvimTablosu(t: string): { zaman: ModelAlani[]; takvim: boolean } {
    const l = this.model!.tablodakiler(t);
    const zaman = l.filter((f) => (zamanAdi(f.ad) || f.tarih === 'tarih' || f.tarih === 'zaman') && !bayrakAdi(f.ad));
    return { zaman, takvim: takvimAdi(t) || (zaman.length >= 3 && zaman.length * 2 > l.length) };
  }

  /** alanla aynı takvimden gelen, önceki dönemi boşa düşürebilecek alanlar. Yıl için yalnız yılı da söyleyenler (Ay seçimi önceki yılda da geçerlidir) */
  private takvimAlanlari(alan: string): string[] {
    const m = this.model;
    if (!m) return [];
    const tarihli = (f: ModelAlani) => f.tarih === 'tarih' || f.tarih === 'zaman';
    const out = new Set<string>();
    for (const t of m.tablolar(alan)) {
      const { zaman, takvim } = this.takvimTablosu(t);
      for (const f of zaman) if (f.ad !== alan && (takvim || yalinDonem(f.ad)) && (!yilAdi(alan) || yilliAd(f.ad) || tarihli(f))) out.add(f.ad);
    }
    return [...out];
  }

  private oncekiDonem(d: Degistirici, k: Dugum, t: KumeTerim, i: Ifade, c: Ctx, f?: Fn) {
    const takvim = this.takvimAlanlari(d.alan);
    // Ay alanından çıkarma E11'dir
    const eksik = takvim.filter((a) => !t.d.some((x) => x.alan === a && (x.op === '' || x.op === '=')));
    if (t.kimlik !== '1' && !ayAdi(d.alan) && eksik.length)
      this.bulgu('E13', i, d, `Önceki dönem ${d.alan} ile bulunuyor ama aynı takvimin ${kes(eksik.join(', '), 120)} ${eksik.length > 1 ? 'alanları' : 'alanı'} boşaltılmamış; kullanıcı ${eksik.length > 1 ? 'bunlardan birini' : 'onu'} seçince sonuç 0 olur.`, {
        kimlik: `e13|${this.anlamKume(t, i)}`,
        oneri: `{${this.degistir(t, i, [{ s: t.d.at(-1)!.e, e: t.d.at(-1)!.e, yeni: eksik.map((a) => `, ${alanYaz(a)}=`).join('') }])}}`,
      });
    if (!f || f.total || c.aggr || c.tekSefer || !i.nesne.hiperkup || (i.yer !== 'Ölçü' && i.yer !== 'Renk/öznitelik')) return;
    const boyut = [...this.boyutAlanlari(i.nesne)].find((b) => b === d.alan || (yilAdi(d.alan) && takvim.includes(b)));
    if (boyut) this.bulgu('E14', i, f, `Önceki dönem ${d.alan} setiyle bulunuyor ama nesnenin boyutu ${boyut}. Set satırı kaydırmaz: önceki dönemin rakamı kendi satırında kalır, son dönemin satırında 0 görünür.`, this.ustSatirOnerisi(f, d, k, t, boyut, takvim, i));
  }
  private anlamKume(t: KumeTerim, i: Ifade) {
    return kumeYaz({ s: t.s, e: t.e, terimler: [{ ...t, op: undefined, on: undefined, son: undefined }] }, { yt: i.acik.yt, bicim: 'anlam' });
  }

  /** E10: {<Tarih={$(=Max(Tarih))}>} · E11: {<Ay={$(=Max(Ay)-1)}>}. ">=…" gibi aramalara bakılmaz */
  private hesapliTarih(d: Degistirici, o: KumeOge, i: Ifade, t: KumeTerim): boolean {
    const h = this.tekHesap(d, o, i);
    if (!h) return false;
    const { y, k } = h;
    const sade = (x: Dugum): Dugum => (x.k === 'fn' && ['num', 'floor'].includes(x.ad) && x.a[0] ? sade(x.a[0]) : x);
    if (ayAdi(d.alan) && (this.model?.farkli(d.alan) ?? 12) <= 12 && k.k === 'iki' && k.op === '-' && k.r.k === 'sayi') {
      const l = sade(k.l);
      if (l.k === 'fn' && (l.ad === 'month' || (['max', 'min', 'only'].includes(l.ad) && l.a[0]?.k === 'alan' && l.a[0].ad === d.alan))) {
        this.bulgu('E11', i, d, `Önceki dönem ${d.alan} alanından ${k.r.ham} çıkarılarak bulunuyor; yıl başında 0 ya da eksi ay aranır, yıl geçişi hesaba katılmaz.`, this.oncekiAyOnerisi(d, t, k.r.v, i));
        return true;
      }
    }
    const tur = this.model?.tarihTuru(d.alan) ?? (tarihAdi(d.alan) ? 'tarih' : 'degil');
    if (tur === 'degil') return false;
    const sayi = (k.k === 'fn' && ['max', 'min', 'floor', 'ceil', 'num', 'rangemax', 'rangemin'].includes(k.ad)) || (k.k === 'iki' && (k.op === '+' || k.op === '-'));
    if (!sayi) return false;
    const f = tur === 'zaman' ? 'Timestamp' : 'Date';
    this.bulgu('E10', i, d, `${kes(y.ham, 40)} sayı döndürür, ${d.alan} ise biçimli tarih; değerler eşleşmez.`, {
      oneri: d.ogeler.length === 1 && !d.terim ? `{<${alanYaz(d.alan)}${d.op}{'$(=${f}(${y.tur === 'degisken' && y.ad ? `$(${y.ad})` : y.ifade!.trim()}))'}>}` : undefined,
    });
    return true;
  }

  private donemMi(alan: string, v: string): boolean {
    const x = v.trim().replace(/^[<>=]+/, '');
    if (!/(y[ıi]l|year|donem|dönem|period|tarih|date|ay(\b|[A-Z_]|$)|month|ceyrek|çeyrek|quarter|hafta|week|gun|gün)/i.test(alan)) return false;
    return /^(19|20)\d{2}([-./]?(0?[1-9]|1[0-2])([-./]?\d{1,2})?)?(?!\d)/.test(x) || /^\d{1,2}[./-]\d{1,2}[./-](19|20)\d{2}/.test(x) || /^(0?[1-9]|1[0-2])[./-](19|20)\d{2}/.test(x) || /(19|20)\d{2}$/.test(x);
  }

  /** E12: ölçüde aynı set birden çok kez elle yazılmış. Aggr içindeki toplamlar sayılmaz (C12'nin önerisi budur) */
  private ayniKume(i: Ifade) {
    const l: Fn[] = [];
    let disKume = false;
    const gez = (x: Dugum): void => {
      if (x.k === 'kumeli') disKume = true;
      if (toplamMi(x)) l.push(x);
      else if (!fnMi(x, 'aggr')) cocuklar(x).forEach(gez);
      else disKume = true;
    };
    gez(i.kok);
    const m = new Map<string, Fn[]>();
    for (const x of l) {
      if (!x.kume || !x.kume.terimler.some((t) => t.d.length) || this.degiskenden(i, x.kume)) continue;
      const k = kumeYaz(x.kume, { yt: i.acik.yt, bicim: 'anlam' });
      m.set(k, [...(m.get(k) ?? []), x]);
    }
    for (const a of m.values()) {
      if (a.length < 2) continue;
      const hepsi = a.length === l.length && !disKume && !a.some((x) => icerir(x.a[0], (y) => toplamMi(y) || fnMi(y, 'aggr')));
      const bas = /^\s*=/.exec(i.acik.metin)?.[0].length ?? 0;
      const kume = (x: Fn) => x.kume!;
      this.bulgu('E12', i, kume(a[0]), `Aynı set bu ifadede ${a.length} kez yazılmış${new Set(a.map((x) => i.acik.metin.slice(kume(x).s, kume(x).e).replace(/\s+/g, ''))).size > 1 ? ', yazımları farklı' : ''}.`, {
        kimlik: `e12|${kumeYaz(kume(a[0]), { yt: i.acik.yt, bicim: 'norm' })}`,
        oneri: hepsi ? `${goster(i.acik.metin.slice(kume(a[0]).s, kume(a[0]).e), i.acik.yt)} ${this.degistir({ s: bas, e: i.acik.metin.length }, i, a.map((x) => ({ s: kume(x).s, e: kume(x).e + /^\s*/.exec(i.acik.metin.slice(kume(x).e))![0].length, yeni: '' })))}` : undefined,
      });
    }
  }

  // ---------- boyut, ölçü, değişken ----------
  private boyutKurallari(i: Ifade) {
    const bul = (d: Dugum): Dugum | undefined => (d.k === 'iki' && d.op === '&' ? d : toplamMi(d) || fnMi(d, 'aggr') ? undefined : cocuklar(d).map(bul).find(Boolean));
    const b = bul(i.kok);
    if (!b) return;
    const alanlar = [...new Set(this.alanlar(b, true).map((a) => a.ad))];
    if (alanlar.length) this.bulgu('B1', i, b, `Boyut değeri ${alanlar.join(' ve ')} birleştirilerek ekranda üretiliyor.`, { is: { tur: 'Kolon', script: `${this.duz(b, i)} as [Yeni_Kolon]`, alanlar } });
  }

  /** B5: ölçünün sonucu metin */
  private metneCevrilmis(kok: Dugum, i: Ifade) {
    const bak = (d: Dugum): void => {
      if (fnMi(d, 'if')) return d.a.slice(1).forEach(bak);
      if (d.k === 'fn' && ['pick', 'alt', 'coalesce'].includes(d.ad)) return d.a.slice(d.ad === 'pick' ? 1 : 0).forEach(bak);
      if (((d.k === 'iki' && d.op === '&') || fnMi(d, 'text')) && icerir(d, (x) => toplamMi(x) && !['concat', 'only', 'minstring', 'maxstring', 'mode', 'firstsortedvalue'].includes(x.ad))) this.bulgu('B5', i, d, 'Ölçünün sonucu sayı değil metin.', this.sayiKalsinOnerisi(d, i));
    };
    bak(kok);
  }

  /** H2: nesnenin boyutu olmayan alan toplamasız. Başlık ve koşullar satır satır hesaplanmaz, orada boyut da korumaz */
  private toplamasizAlan(i: Ifade) {
    const satirli = SATIRLI.has(i.yer);
    const boyut = satirli ? this.boyutAlanlari(i.nesne) : new Set<string>();
    const etiket = new Set([...i.nesne.ifadeler.map((x) => x.etiket), ...i.nesne.boyutlar.map((b) => b.etiket)]);
    const alanlar = this.alanlar(i.kok, true).filter((a) => !boyut.has(a.ad) && !etiket.has(a.ad) && !this.kutuphaneAdlari.has(a.ad) && this.model?.var(a.ad) !== false);
    const goruldu = new Set<string>();
    for (const a of alanlar) {
      if (goruldu.has(a.ad)) continue;
      goruldu.add(a.ad);
      const bos = icerir(i.kok, (x) => fnMi(x, 'isnull') && x.a[0] === a);
      const baslik = i.yer === 'Başlık/metin';
      this.bulgu('H2', i, a, `${a.ad} bir toplamın içinde değil${satirli ? ' ve nesnenin boyutu da değil' : ''}${bos ? '; birden çok değer varken de IsNull doğru döner' : baslik ? '; tek değer seçili değilken boş görünür' : ''}.`, { onem: baslik ? 'bilgi' : undefined, oneri: bos ? `NullCount(${alanYaz(a.ad)})>0` : `Only(${alanYaz(a.ad)}), Min(${alanYaz(a.ad)}) ya da Max(${alanYaz(a.ad)})` });
    }
  }

  private degiskenKurallari(i: Ifade) {
    const z = i.acik.zincir?.filter((v) => !this.sistemDegisken.has(v));
    if (z && z.length > 1) this.bulgu('H4', i, { s: 0, e: i.acik.metin.length }, `Değişken içinde değişken: ${z.join(' → ')}.`, { kimlik: `h4|${z.join('>')}`, ...this.tekDuzeyOnerisi(z) });
    if (i.yer !== 'Ölçü' || !i.nesne.boyutlar.length) return;
    const hesapli = (x: string | undefined) => {
      try {
        return !!x && icerir(ayristir(ac(x, this.tanimlar).metin), toplamMi);
      } catch {
        return false;
      }
    };
    const bak = (d: Dugum, ust: boolean) => {
      if (toplamMi(d) || fnMi(d, 'aggr')) return;
      let ad: string | undefined;
      if (d.k === 'yt' && i.acik.yt[d.i]?.tur === 'degisken' && hesapli(i.acik.yt[d.i].ifade)) ad = i.acik.yt[d.i].ad;
      if (d.k === 'alan' && this.degiskenAdi(d)) {
        const t = this.tanimlar.get(d.ad)!.trimStart();
        if (t.startsWith('=') && hesapli(t.slice(1))) ad = d.ad;
      }
      if (ad) {
        this.bulgu('H3', i, d, `${ad} = ile başlıyor: grafikten önce bir kez hesaplanır, her satırda aynı sayı kullanılır${ust ? '' : '. Bilerek genel toplam olarak kullanılıyorsa bilinçli işaretle'}.`, { onem: ust ? undefined : 'uyari', kimlik: `h3|${ad}|${ust}`, ...this.esitsizOnerisi(d, ad, ust, i) });
        return;
      }
      cocuklar(d).forEach((x) => bak(x, false));
    };
    bak(i.kok, true);
  }

  // ---------- G, C3: nesneler arası ----------
  private anaOlcuAnlamlari(): Map<string, string> {
    const m = new Map<string, string>();
    for (const o of this.ic.anaOlculer) {
      try {
        const a = ac(o.ifade, this.tanimlar);
        m.set(yaz(ayristir(a.metin), { yt: a.yt, bicim: 'anlam' }), o.ad);
      } catch {
        /* çözülemeyen ana ölçü eşleştirilmez */
      }
    }
    return m;
  }
  /** ifade no → ifadeyi değiştirecek model işleri */
  private ifadeIsleri(): Map<number, { kural: string; ozet: boolean }[]> {
    const m = new Map<number, { kural: string; ozet: boolean }[]>();
    for (const x of this.isler.values()) {
      if (x.tur === 'İlişki' || x.tur === 'Alan taşıma') continue;
      for (const id of x.bulgular) {
        const b = this.bulgular.get(id);
        if (b?.ifade !== undefined) m.set(b.ifade, [...(m.get(b.ifade) ?? []), { kural: b.kural, ozet: b.kural === 'E9' }]);
      }
    }
    return m;
  }
  /** Kayıt düzeyindeki parça modele, seçimle değişen toplam master measure'a */
  private tekrarCozumu(anaOlcu: string | undefined, isler: { kural: string; ozet: boolean }[]): string {
    if (anaOlcu) return `Bu hesaplama "${anaOlcu}" adıyla master measure olarak zaten var, onu kullan.`;
    const kod = [...new Set(isler.filter((x) => !x.ozet).map((x) => x.kural))].sort().join(', ');
    if (kod) return `Önce ${kod} bulgusundaki parçayı modele taşı, kalan toplamı master measure yap.`;
    if (isler.length) return 'Seçimden bağımsız olduğu için modelde özet tabloya da taşınabilir (E9); taşınmazsa master measure yap.';
    return 'Modele taşınacak parçası yok, doğrudan master measure yap.';
  }
  private nesnelerArasi() {
    const olcu = this.ifadeler.filter((i) => i.yer === 'Ölçü' && icerir(i.kok, toplamMi));
    const tekNesne = (l: Ifade[]) => [...new Map(l.map((i) => [i.nesne.id, i])).values()];
    const grupla = (l: Ifade[], f: (i: Ifade) => string | undefined) => {
      const m = new Map<string, Ifade[]>();
      for (const i of l) {
        const k = f(i);
        if (k !== undefined) m.set(k, [...(m.get(k) ?? []), i]);
      }
      return m;
    };
    const digerleri = (l: Ifade[], i: Ifade) => [...new Set(l.map((x) => x.nesne.id))].filter((x) => x !== i.nesne.id);
    const tum = (i: Ifade) => ({ s: 0, e: i.acik.metin.length });
    const sade = (d: Dugum) => toplamMi(d) && !d.kume && d.a.every((x) => x.k === 'alan');

    // tek yerden yönetilen yazım: ana ölçü ya da bütünü bir değişkenden gelen ifade
    const anaDegil = olcu.filter((i) => i.nesne.grup !== 'anaOlcu');
    const kutuphane = new Map(this.ifadeOzet.map((o, no) => [no, o.kutuphane]));
    const merkezi = (i: Ifade) => !!kutuphane.get(i.no) || this.degiskenden(i, i.kok);
    const ana = this.anaOlcuAnlamlari();
    const is = this.ifadeIsleri();
    for (const [a, l] of grupla(anaDegil, (i) => i.anlam)) {
      const el = l.filter((i) => !merkezi(i));
      if (!el.length) continue;
      const adet = new Map<string, number>();
      for (const i of l) adet.set(i.birebir, (adet.get(i.birebir) ?? 0) + 1);
      const nesne = tekNesne(l).length;
      const duz = sade(l[0].kok);
      const cozum = (i: Ifade) => (duz ? '' : ` ${this.tekrarCozumu(ana.get(a), is.get(i.no) ?? [])}`);
      if (adet.size > 1) {
        const yaygin = [...adet].sort((x, y) => y[1] - x[1])[0][0];
        for (const i of el) this.bulgu('G1', i, tum(i), `Aynı hesaplama ${nesne} nesnede ${adet.size} farklı yazımla var.${duz ? ' Düz toplam olduğu için yazımı eşitlemek yeter.' : cozum(i)}`, { onem: duz ? 'bilgi' : undefined, ilgili: digerleri(l, i), kimlik: i.norm, oneri: i.birebir !== yaygin ? yaygin : undefined });
      } else if (!duz && (nesne >= this.lim.ayniNesne || (ana.has(a) && nesne > 0))) {
        for (const i of el) this.bulgu('G2', i, tum(i), `${nesne > 1 ? `Aynı ifade ${nesne} nesnede, hepsinde aynı yazılmış.` : 'İfade elle yazılmış.'}${cozum(i)}`, { ilgili: digerleri(l, i), kimlik: i.norm, ...(ana.has(a) ? {} : this.anaOlcuOnerisi(i, l, is.get(i.no) ?? [])) });
      }
    }
    for (const [kalip, l] of grupla(olcu, (i) => yaz(i.kok, { yt: i.acik.yt, bicim: 'kalip' }))) {
      const farkli = new Set(l.map((i) => i.anlam));
      if (!kalip.includes('{?}') || farkli.size < 2) continue;
      const oneri = this.kalipOnerisi(l);
      for (const i of l) this.bulgu('G3', i, tum(i), `Aynı kalıp ${farkli.size} farklı filtre değeriyle yazılmış.`, { ilgili: digerleri(l, i), kimlik: kalip, ...oneri(i) });
    }
    for (const [, l] of grupla(olcu, (i) => (i.etiket && !i.etiket.startsWith('=') && i.etiket.trim().length > 1 ? kucult(i.etiket) : undefined))) {
      const farkli = new Set(l.map((i) => i.anlam));
      if (farkli.size < 2 || tekNesne(l).length < 2) continue;
      for (const i of l) this.bulgu('G4', i, tum(i), `"${i.etiket}" başlığı ${tekNesne(l).length} nesnede ${farkli.size} farklı ifadeyle kullanılıyor.`, { ilgili: digerleri(l, i), kimlik: `g4|${kucult(i.etiket!)}|${i.norm}`, ...this.baslikOnerisi(i, l) });
    }
    // C3
    const aggr = new Map<string, { i: Ifade; d: Fn }[]>();
    for (const i of this.ifadeler) {
      const topla = (d: Dugum) => {
        if (fnMi(d, 'aggr')) aggr.set(this.anlam(d, i), [...(aggr.get(this.anlam(d, i)) ?? []), { i, d }]);
        else cocuklar(d).forEach(topla);
      };
      topla(i.kok);
    }
    for (const l of aggr.values()) {
      const n = new Set(l.map((x) => x.i.nesne.id));
      // Ölçüldü (P35, P38, P44): birebir aynı yazılan Aggr, başka bir ifadenin içinde de yeniden hesaplanmıyor. Yazım farkı bunu bozar.
      const yazim = new Map<string, number>();
      for (const { i, d } of l) yazim.set(this.kaynak(d, i), (yazim.get(this.kaynak(d, i)) ?? 0) + 1);
      const farkli = yazim.size > 1 && new Set(l.map((x) => x.i.anlam)).size > 1;
      if (n.size < this.lim.aggrNesne && !(farkli && n.size > 1)) continue;
      const ortak = [...yazim].sort((x, y) => y[1] - x[1])[0][0];
      const oneri = (i: Ifade, d: Fn): Oneri[] | undefined =>
        this.degiskenden(i, d)
          ? undefined
          : [{
              parcalar: [
                { ad: 'Değişken vOrtakAggr', metin: ortak },
                { ad: 'İfadede', metin: this.degistir({ s: 0, e: i.acik.metin.length }, i, [{ s: d.s, e: d.e, yeni: '$(vOrtakAggr)' }]).replace(/^=\s*/, '') },
              ],
              uyari: 'Rakam değişmez. Değişkeni başına = koymadan tanımlayın ve bu Aggr’ı kullanan bütün nesnelerde kullanın; Aggr’ın dışındaki hesaplama her nesnede farklı olabilir. Önbellek kazancı aynı seçimde geçerlidir; grafiklerin boyutu farklı olsa da tutar.',
            }];
      const ek = farkli ? ` ${yazim.size} farklı yazımı var. Yazım birebir aynı olsaydı Qlik ara tabloyu bir kez kurup öteki nesnelerde önbellekten alabilirdi.` : '';
      for (const { i, d } of l) this.bulgu('C3', i, d, `Aynı Aggr ${n.size} nesnede ${farkli ? 'kullanılıyor.' : 'hesaplanıyor.'}${ek}`, { oneriler: oneri(i, d), ilgili: [...n].filter((x) => x !== i.nesne.id), is: { tur: 'Özet tablo', not: 'Hesaplama seçimden bağımsız: script’te Group By ile özet tablo kur.', alanlar: this.aggrBoyutlari(d), toplam: d } });
    }
  }

  // ---------- I: nesne ayarları ----------
  private nesneAyarlari(n: HamNesne) {
    if (!n.hiperkup || n.hesaplamaKosulu) return;
    const tablo = DUZ_TABLO.test(n.tip) || PIVOT.test(n.tip);
    const agir = [...this.bulgular.values()].filter((b) => b.nesneId === n.id && b.onem === 'kritik' && KURAL.get(b.kural)!.tur === 'hiz');
    const ifadeler = this.ifadeler.filter((i) => i.nesne === n);
    const aggr = ifadeler.some((i) => i.yer !== 'Hesaplama koşulu' && icerir(i.kok, (x) => fnMi(x, 'aggr')));
    // ağır hesap: Aggr, Kritik hız bulgusu ya da toplam içinde metin birleştirme (B2)
    const onem: Onem | undefined = aggr || agir.length || [...this.bulgular.values()].some((b) => b.nesneId === n.id && b.kural === 'B2') ? 'kritik' : undefined;
    const cok = tablo && n.kolon >= this.lim.tabloKolon;
    const enCok = tablo && this.model ? n.boyutlar.flatMap((b) => b.alanlar).map((a) => a.trim().replace(/^\[(.*)\]$/, '$1')).map((ad) => ({ ad, farkli: this.model!.farkli(ad) ?? 0 })).sort((a, b) => b.farkli - a.farkli)[0] : undefined;
    const buyuk = enCok && enCok.farkli >= this.lim.tabloDeger;
    if (tablo && buyuk && n.boyutlar.length >= this.lim.kayitBoyut && !this.kapali.has('I7')) {
      this.ekle('I7', n.id, undefined, `${n.boyutlar.length} boyutlu liste`, `${n.boyutlar.length} boyut var ve ${enCok.ad} alanında ${say(enCok.farkli)} farklı değer var; her benzersiz satır bellekte kurulur. Hesaplama koşulu yok.`, { kimlik: `i7|${n.id}`, onem, ...this.kosulOnerisi(n, true) });
      return; // I1 aynı şeyi söylerdi
    }
    if (!cok && !buyuk && !agir.length) {
      if (!n.boyutlar.length && !ifadeler.some((i) => icerir(i.kok, toplamMi))) return;
      this.ekle('I8', n.id, undefined, 'Hesaplama koşulu yok', `Nesnede hesaplama koşulu yok${onem ? ' ve ağır hesaplama var' : ''}; seçim yapılmadan açılırsa bütün veri hesaplanır.`, {
        kimlik: `i8|${n.id}`,
        onem,
        oneriYok: 'Hangi alanların seçilmesinin zorunlu olduğu app’ten okunamıyor. Zorunlu her alan için GetPossibleCount(Alan)=1 koşulu yaz, birden çoksa and ile bağla. Bazı düzeylerde seçilmeyen alanı koşula koyma, yoksa nesne o düzeyde boş kalır.',
      });
      return;
    }
    const neden = [buyuk && `boyutundaki ${enCok.ad} alanında ${say(enCok.farkli)} farklı değer var ve satırlar tek çekirdekte belirlenir`, cok && `${n.kolon} kolonlu tablo`, agir.length && `${agir.length} kritik hız bulgusu (${[...new Set(agir.map((b) => b.kural))].join(', ')})`].filter(Boolean).join(', ');
    this.ekle('I1', n.id, undefined, 'Hesaplama koşulu yok', `${neden}; hesaplama koşulu yok, seçim yapılmadan bütün veri hesaplanır.`, { kimlik: `i1|${n.id}`, onem, ...this.kosulOnerisi(n, false) });
  }

  /** I6. Alanda hiç boş yoksa ve bütün ölçüler alanın tablosundansa gizlenecek satır da yoktur */
  private gizlenenBos(n: HamNesne) {
    const l = n.boyutlar.filter((b) => b.bosGizli);
    if (!l.length) return;
    const olcu = this.ifadeler.filter((i) => i.nesne === n && i.yer === 'Ölçü').flatMap((i) => this.alanlar(i.kok).map((a) => a.ad));
    const kalan = l.filter((b) => {
      const ad = b.alanlar[0]?.trim().replace(/^\[(.*)\]$/, '$1') ?? '';
      const t = this.model?.tablolar(ad)[0];
      return !(this.model?.bos(ad) === 0 && olcu.length && olcu.every((o) => this.model!.tablolar(o).includes(t!)));
    });
    if (!kalan.length) return;
    const ad = kalan.map((b) => b.etiket || b.alanlar[0]).join(', ');
    this.ekle('I6', n.id, undefined, ad, `${ad} boyutunda boş değerler gizli; karşılığı olmayan tutar satırlarda da genel toplamda da görünmez.`, { kimlik: `i6|${n.id}`, ...this.bosBoyutOnerisi(kalan.map((b) => b.alanlar[0] ?? '')) });
  }

  // ---------- öneriler: varsayıma ya da ifadenin amacına bağlı olanlar ----------
  /** Tabloda kaydı tek başına ayırt eden alan: her satırda dolu ve farklı. Anahtarın sayısı bütün tabloları kapsadığı için bilinemez */
  private kayitAlani(tablo: string | undefined, sayisal = false): string | undefined {
    const n = tablo === undefined ? undefined : this.model?.satirBilinen(tablo);
    if (!n || n < 2) return undefined;
    const l = this.model!.tablodakiler(tablo!).filter((f) => f.tablolar.length === 1 && f.farkli === n && (f.dolu ?? n) === n && (!sayisal || f.sayisal === true) && !zamanAdi(f.ad) && (f.tarih ?? 'degil') === 'degil');
    return (l.find((f) => /(no|id)$/i.test(f.ad)) ?? l[0])?.ad;
  }
  private readonly modelYok = 'Model okunamadığı için uygun alan aranamadı.';

  /** A10 */
  private tekrarOnerisi(d: Fn, ortak: Fn, i: Ifade): OneriEki {
    const [kosul, evet, hayir] = d.a;
    const out: Oneri[] = [];
    const hesapli = (x?: Dugum) => !!x && icerir(x, toplamMi);
    const sonuc = hesapli(evet) && !hesapli(hayir) ? evet : hesapli(hayir) && !hesapli(evet) ? hayir : undefined;
    const oteki = sonuc === evet ? hayir : evet;
    const bosluk = !oteki || oteki.k === 'bos' || fnMi(oteki, 'null');
    if (sonuc && kosul.k === 'iki' && ((toplamMi(kosul.l) && sabitMi(kosul.r)) || (toplamMi(kosul.r) && sabitMi(kosul.l))) && (bosluk || sabitMi(oteki!)))
      out.push({
        niyet: 'Koşul yalnız sıfıra bölmeyi önlemek için yazıldıysa',
        parcalar: [{ metin: this.tumunde(i, [{ s: d.s, e: d.e, yeni: this.yerinde(d, i, this.kaynak(sonuc, i)) }]) }],
        uyari: `Qlik sıfıra bölünce boş döndürür, koşul gerekmez. Rakam değişebilir: koşulun ${bosluk ? 'boş bıraktığı' : `${this.kaynak(oteki!, i)} yazdığı`} satırlarda hesaplamanın kendi sonucu görünür.`,
      });
    const k = this.anlam(ortak, i);
    const yerler: Dugum[] = [];
    const topla = (x: Dugum): void => void (toplamMi(x) && this.anlam(x, i) === k ? yerler.push(x) : cocuklar(x).forEach(topla));
    topla(i.kok);
    out.push({
      niyet: 'Koşul gerçekten gerekliyse',
      parcalar: [{ ad: 'vHesap değişkeninin tanımı', metin: this.duz(ortak, i) }, { ad: 'İfade', metin: this.tumunde(i, yerler.map((x) => ({ s: x.s, e: x.e, yeni: '$(vHesap)' }))) }],
      uyari: 'Rakam değişmez. Değişkenin tanımı = ile başlamamalı, yoksa her satırda aynı sayı çıkar.',
    });
    return { oneriler: out };
  }

  /** H5: içteki toplam dıştakinin bütün bağımsız değişkeni değilse genellikle "en son tarih" gibi tek bir değerdir */
  private icToplamOnerisi(dis: Fn, ic: Fn, i: Ifade): OneriEki {
    const yaz_ = (yeni: string) => this.degistir(dis, i, [{ s: ic.s, e: ic.e, yeni }]);
    const ad = kes(this.kaynak(ic, i), 40);
    if (dis.a[0] !== ic)
      return { oneriler: [{ niyet: `${ad} bütün satırlar için tek değer olacaksa`, parcalar: [{ metin: yaz_(this.duz({ ...ic, total: true }, i)) }], uyari: 'Varsayım: içteki değer nesnenin satırına göre değişmeyecek. İfade bugün sonuç vermediği için çıkan rakamı bilinen bir örnekle karşılaştır.' }] };
    const alanlar = this.alanlar(ic).map((a) => a.ad);
    const t = alanlar.length ? this.model?.tablolar(alanlar[0]).find((x) => alanlar.every((a) => this.model!.tablolar(a).includes(x))) : undefined;
    const anahtar = t ? this.model!.tablodakiler(t).filter((f) => f.tablolar.length > 1 && !zamanAdi(f.ad) && !alanlar.includes(f.ad)).map((f) => f.ad) : [];
    if (!anahtar.length || anahtar.length > 3)
      return { oneriYok: `${ad} hangi kırılımda alınıp toplanacak, ifadeden anlaşılmıyor. Kırılımı seçip ${dis.ozgunAd}(Aggr(${ad}, Kırılım)) yaz.` };
    return { oneriler: anahtar.map((a) => ({ niyet: `${ad} her ${a} için ayrı alınacaksa`, parcalar: [{ metin: yaz_(`Aggr(${this.duz(ic, i)}, ${alanYaz(a)})`) }], uyari: 'Varsayım: kırılım budur; başka kırılım başka rakam verir.' })) };
  }

  /** H11 */
  private parametreOnerisi(x: Acilmis['fazla'][number], i: Ifade): OneriEki {
    const tanim = this.tanimlar.get(x.ad) ?? '';
    const arg = bol(/^\$\([^(]*\(([\s\S]*)\)\s*\)$/.exec(x.ham)?.[1] ?? '').map((a) => a.trim());
    if (arg.length < 2 && x.beklenen) return {};
    const out: Oneri[] = [];
    const son = `$${x.beklenen}`;
    const liste = new RegExp(`\\{\\s*\\$${x.beklenen}\\s*\\}`);
    if (x.beklenen && x.verilen <= 9 && liste.test(tanim))
      out.push({
        niyet: 'Değerlerin hepsi filtreye girecekse',
        parcalar: [{ ad: `${x.ad} değişkeninin tanımı`, metin: tanim.replace(liste, () => `{${Array.from({ length: x.verilen - x.beklenen + 1 }, (_, n) => `$${x.beklenen + n}`).join(',')}}`) }],
        uyari: `Rakam değişir, düşen değerler de sayılır. ${x.ad} değişkenini daha az parametreyle kullanan ifadelerde listede boş değer kalır; onlar için ayrı değişken aç.`,
      });
    if (x.beklenen && arg.length === x.beklenen + 1 && /^\d+$/.test(arg[x.beklenen - 1]) && /^\d+$/.test(arg[x.beklenen]))
      out.push({ niyet: `${arg[x.beklenen - 1]},${arg[x.beklenen]} tek bir ondalıklı sayıysa`, parcalar: [{ metin: `$(${x.ad}(${[...arg.slice(0, x.beklenen - 1), `${arg[x.beklenen - 1]}.${arg[x.beklenen]}`].join(', ')}))` }], uyari: 'Rakam değişir: virgülden sonrası da hesaba girer.' });
    out.push({
      niyet: 'Fazla parametre yanlışlıkla yazıldıysa',
      parcalar: [{ metin: x.beklenen ? `$(${x.ad}(${arg.slice(0, x.beklenen).join(', ')}))` : `$(${x.ad})` }],
      uyari: `Rakam değişmez; ${son === '$0' ? 'parametreler' : `${son} sonrası`} bugün de kullanılmıyor.`,
    });
    return { oneriler: out };
  }

  /** F1 */
  private satirOnerisi(i: Ifade): OneriEki {
    const b = i.nesne.boyutlar;
    const ad = b.length === 1 && !b[0].alanlar[0]?.startsWith('=') ? [...this.boyutAlanlari(i.nesne)][0] : undefined;
    if (!ad || b[0].alanlar.length > 1 || !zamanAdi(ad) || icerir(i.kok, (x) => fnMi(x, 'aggr'))) return { oneriYok: 'Satırlar arası hesaplamanın hangi sıraya göre yapılacağı ifadeden anlaşılmıyor. Ölçüye göre sıralama gerekiyorsa önceki dönemi script’te kolon yap.' };
    return { oneriler: [{ niyet: `Satır sırası ne olursa olsun önceki ${ad} ile karşılaştırılacaksa`, parcalar: [{ metin: `Aggr(${this.tumunde(i, [])}, (${alanYaz(ad)},(NUMERIC,ASCENDING)))` }], uyari: `Varsayım: ${ad} değerlerinin sayı karşılığı var ve eksik dönem yok. Toplam satırı boş kalır. Qlik’in sıralama kısıtının bu yazımla kalkıp kalkmadığı denenmedi; kısıt sürerse önceki dönemi script’te kolon yap.` }] };
  }

  /** D14: tarih ve kayıt no tek sayıda birleştirilir */
  private siraOnerisi(d: Fn, s: Alan, t: string[], i: Ifade): OneriEki {
    if (!this.model) return { oneriYok: this.modelYok };
    const ortak = t.find((x) => this.alanlar(d.a[0]).every((a) => this.model!.tablolar(a.ad).includes(x)));
    if (!ortak) return { oneriYok: `Sıralama alanı ${s.ad} ile getirilen değer aynı tabloda değil; eşitliği bozacak kayıt numarası seçilemedi.` };
    const no = this.kayitAlani(ortak, true);
    if (!no) return { oneriYok: `${ortak} tablosunda her kaydı tek başına ayırt eden sayısal bir alan bulunamadı. Script’te RowNo() as KayitNo ile üretilirse sıralamaya eklenebilir.` };
    if (this.model.tarihTuru(s.ad) === 'zaman') return { oneriYok: `${s.ad} saat de taşıyor; ${no} ile tek sayıda birleştirilince Qlik’in sayı duyarlığı yetmez. Son kaydı script’te Order By ${alanYaz(s.ad)}, ${alanYaz(no)} ile işaretle.` };
    const eksi = d.a[1].k === 'tek';
    const yeni = `${alanYaz(s.ad)}*10000000000+${alanYaz(no)}`;
    return tekOneri(
      this.degistir(d, i, [{ s: d.a[1].s, e: d.a[1].e, yeni: eksi ? `-(${yeni})` : yeni }]),
      `Varsayım: ${no} 10 haneden uzun değil ve ${s.ad} gün tutuyor. Eşitlikte ${no} değeri en ${eksi ? 'büyük' : 'küçük'} kayıt alınır; bugün boş gelen satırlar dolar. Bu yazım gerçek Qlik’te ölçülmedi.`,
    );
  }

  /** E16 */
  private bosKalsinOnerisi(d: Degistirici, t: KumeTerim, i: Ifade): OneriEki {
    const alan = alanYaz(d.alan);
    const tablo = this.model?.tablolar(d.alan) ?? [];
    const no = tablo.length === 1 ? this.kayitAlani(tablo[0]) : undefined;
    const out: Oneri[] = [];
    if (no && no !== d.alan && !t.d.some((x) => x.alan === no)) {
      const m = this.degistir(d, i, []);
      const kume = this.degistir(t, i, [{ s: d.s, e: d.e, yeni: `${alanYaz(no)}=E({<${alan}=${m.slice(m.indexOf('-=') + 2).trim()}>} ${alanYaz(no)})` }]);
      out.push({ niyet: 'Boş kayıtlar da sayılacaksa, script’e dokunmadan', parcalar: [{ metin: `{${kume}}` }], uyari: `Rakam değişir: ${d.alan} alanı boş kayıtlar da girer. Varsayım: ${no} her kayıtta farklı; kullanıcının ${no} alanındaki seçimi yok sayılır. Bu yazımın büyük tablodaki hızı ölçülmedi.` });
    }
    out.push({
      niyet: 'Boş kayıtlar da sayılacaksa, script’te',
      parcalar: [{ ad: 'Script', metin: `If(Len(Trim(${alan}))=0, 'Bilinmiyor', ${alan}) as ${alan}`, duz: true }],
      uyari: `İfade değişmez ama ${d.alan} alanını kullanan bütün rakamlar etkilenebilir; filtrede “Bilinmiyor” değeri görünür.${no || !this.model ? '' : ` Set ile çözüm için ${tablo.length === 1 ? `${tablo[0]} tablosunda` : 'alanın tablosunda'} her kaydı ayırt eden tek bir alan gerekirdi, bulunamadı.`}`,
    });
    return { oneriler: out };
  }

  /** E11: ay yerine takvimin tarih alanıyla bir önceki ayın tamamı */
  private oncekiAyOnerisi(d: Degistirici, t: KumeTerim, n: number, i: Ifade): OneriEki {
    if (!this.model) return { oneriYok: this.modelYok };
    if (i.nesne.hiperkup && i.yer === 'Ölçü' && this.boyutAlanlari(i.nesne).has(d.alan)) return { oneriYok: `Nesnenin boyutu da ${d.alan}: set satırı kaydırmaz, düzeltilmiş set de önceki ayı kendi satırında gösterir. Satır satır karşılaştırma için Above() ya da modelde dönem köprü tablosu gerekir.` };
    const eksik = (x: string) => ({ oneriYok: `${x} Script’te Year(Tarih)*12+Month(Tarih) as AySira üretilirse önceki ay {<AySira={$(=Max(AySira)-${n})}>} ile bulunur.` });
    const tablo = this.model.tablolar(d.alan).find((x) => this.takvimTablosu(x).takvim);
    if (!tablo) return eksik(`${d.alan} alanının bulunduğu tablo takvim gibi görünmüyor, hangi tarihin kullanılacağı belli değil.`);
    const { zaman } = this.takvimTablosu(tablo);
    const gunler = zaman.filter((f) => f.tarih === 'tarih' || (f.tarih === undefined && tarihAdi(f.ad)));
    const gun = gunler.length > 1 ? gunler.filter((f) => f.tablolar.length > 1) : gunler;
    if (gun.length !== 1) return eksik(`${tablo} tablosunda gün tutan tek bir tarih alanı bulunamadı.`);
    if (!Number.isInteger(n) || n < 1 || t.kimlik === undefined && !t.d.length) return {};
    const g = alanYaz(gun[0].ad);
    const oteki = zaman.map((f) => f.ad).filter((a) => a !== gun[0].ad);
    const kalan = t.d.filter((x) => x !== d && x.alan !== gun[0].ad && !oteki.includes(x.alan)).map((x) => this.kaynak({ ...x, k: 'bos' }, i));
    const sinir = (f: string) => `$(=Date(${f}(Max(${g}),-${n})))`;
    const l = [`${g}={">=${sinir('MonthStart')}<=${sinir('MonthEnd')}"}`, ...oteki.map((a) => `${alanYaz(a)}=`), ...kalan];
    return tekOneri(`{${t.kimlik ?? ''}<${l.join(', ')}>}`, `Rakam değişir: yıl geçişinde doğru ay bulunur. Varsayım: ${gun[0].ad} gün tutuyor ve app’in DateFormat biçiminde. Önceki ay, seçili son günün ayından geriye sayılır ve ayın tamamı alınır.`);
  }

  /** E14: Above ile önceki satır */
  private ustSatirOnerisi(f: Fn, d: Degistirici, k: Dugum, t: KumeTerim, boyut: string, takvim: string[], i: Ifade): OneriEki {
    const yok = (x: string) => ({ oneriYok: `${x} Modelde dönem köprü tablosu (bu dönem, önceki dönem) kurmak bu durumda da çalışır.` });
    const son = i.nesne.boyutlar.at(-1);
    if (!son || son.alanlar.length !== 1 || son.alanlar[0].trim().replace(/^\[(.*)\]$/, '$1') !== boyut) return yok(`Above() bir üst satıra bakar; bunun önceki dönem olması için ${boyut} nesnenin son boyutu ve kendisi (ifade değil) olmalı.`);
    if (k.k !== 'iki' || k.op !== '-' || k.r.k !== 'sayi' || !Number.isInteger(k.r.v)) return yok('Kaç dönem geriye gidildiği ifadeden anlaşılmıyor.');
    const aylik = boyut !== d.alan && sozler(boyut).some((x) => /^(ay|ayi|month|yilay|yearmonth)$/.test(x));
    if (boyut !== d.alan && !aylik) return yok(`${d.alan} setiyle ${boyut} boyutu arasında kaç satır olduğu bilinmiyor.`);
    if (f.kume!.terimler.length !== 1) return yok('Set birden çok kümeden oluşuyor.');
    const kac = k.r.v * (aylik ? 12 : 1);
    const kalan = t.d.filter((x) => x !== d && !(takvim.includes(x.alan) && !x.ogeler.length));
    const sade = this.duz({ ...f, kume: kalan.length || (t.kimlik && t.kimlik !== '$') ? { ...f.kume!, terimler: [{ ...t, d: kalan }] } : undefined }, i);
    return tekOneri(`Above(${sade}${kac > 1 ? `, ${kac}` : ''})`, `Rakam değişir: her satır kendi önceki dönemini gösterir. Varsayım: satırlar ${boyut} alanına göre artan sıralı ve arada eksik dönem yok. Tek dönem seçilirse üst satır olmadığı için boş gelir; ölçüye göre sıralama da kapanır (F1).`);
  }

  /** B5: birim sayı biçimine; ifadenin yalnız bir dalı metinse Dual ile değer sayı kalır */
  private sayiKalsinOnerisi(d: Dugum, i: Ifade): OneriEki {
    const l = d.k === 'fn' ? [d.a[0]] : this.birlesim(d);
    const sayi = l.filter((x) => x.k !== 'metin');
    if (sayi.length !== 1 || l.some((x) => x.k === 'metin' && x.v.includes('\uE000'))) return { oneriYok: 'Metinde birden çok hesaplama birleştirilmiş; hangisinin sayısal değer olacağı ifadeden anlaşılmıyor. Her hesaplamayı ayrı ölçü yap.' };
    const num = fnMi(sayi[0], 'num') ? sayi[0] : undefined;
    const x = num?.a[0] ?? sayi[0];
    const desen = num?.a[1]?.k === 'metin' && num.a.length === 2 ? num.a[1].v : undefined;
    const yer = l.indexOf(sayi[0]);
    const yazi = (p: Dugum[]) => p.map((y) => (y.k === 'metin' ? y.v : '')).join('');
    const [on, son] = [yazi(l.slice(0, yer)), yazi(l.slice(yer + 1))];
    if (d === i.kok && !/[#0-9%.,;'"\\]/.test(on + son) && (!num || desen || num.a.length === 1)) {
      const ayrac = (ad: string, y: string) => this.tanimlar.get(ad)?.trim() || y;
      return {
        oneriler: [{
          parcalar: [{ ad: 'İfade', metin: this.duz(x, i) }, { ad: 'Ölçünün sayı biçimi (Özel)', duz: true, metin: `${on.trim() ? on : ''}${desen ?? `#${ayrac('ThousandSep', '.')}##0${ayrac('DecimalSep', ',')}##`}${son.trim() ? son : ''}` }],
          uyari: `Rakam değişmez; ölçü sayı kalır, birim biçimden gelir.${desen ? '' : ' İfadede biçim yazmıyordu, ondalık gösterimini kontrol et.'}`,
        }],
      };
    }
    return tekOneri(this.tumunde(i, [{ s: d.s, e: d.e, yeni: `Dual(${this.kaynak(d, i)}, ${this.duz(x, i)})` }]), 'Görünen metin değişmez, altındaki değer sayı olur; sıralama düzelir. Ölçünün sayı biçimi Otomatik kalmalı. Excel’e aktarım denenmedi.');
  }

  /** H3 */
  private esitsizOnerisi(d: Dugum, ad: string, ust: boolean, i: Ifade): OneriEki {
    const t = this.tanimlar.get(ad)!.trimStart().slice(1).trim();
    const parcalar = [{ ad: `${ad} değişkeninin tanımı`, metin: !ust && disIslecler(t).size ? `(${t})` : t }];
    if (d.k === 'alan') parcalar.push({ ad: 'İfade', metin: this.tumunde(i, [{ s: d.s, e: d.e, yeni: `$(${ad})` }]) });
    return { oneriler: [{ niyet: 'Her satır kendi değerini hesaplayacaksa', parcalar, uyari: `Rakam değişir. ${ad} değişkenini kullanan öbür ifadeler de etkilenir; emin değilsen tanımı yeni bir değişkene yaz.${ust ? '' : ' Genel toplam bilerek isteniyorsa değiştirme.'}` }] };
  }
  /** H4 */
  private tekDuzeyOnerisi(z: string[]): OneriEki {
    const a = ac(this.tanimlar.get(z[0]) ?? '', this.tanimlar);
    const m = goster(a.metin, a.yt).trim();
    if (!m || m.length > 2000) return {};
    return tekOneri(m, `Rakam değişmez. Bundan sonra ${z.slice(1).join(', ')} değişirse ${z[0]} değişmez; içteki değişken başka yerlerde de kullanılıyorsa iç içe bırakmak daha doğru olabilir.`, `${z[0]} değişkeninin tanımı`);
  }

  /** G2 */
  private anaOlcuOnerisi(i: Ifade, l: Ifade[], isler: { kural: string; ozet: boolean }[]): OneriEki {
    const ad = [i, ...l].map((x) => x.etiket).find((x) => x && !x.startsWith('='));
    const kod = [...new Set(isler.filter((x) => !x.ozet).map((x) => x.kural))].sort().join(', ');
    return { oneriler: [{ parcalar: [...(ad ? [{ ad: 'Master measure adı', metin: ad, duz: true }] : []), { ad: 'Master measure ifadesi', metin: i.acik.ozgun.trim().replace(/^=\s*/, '') }], uyari: `Rakam değişmez. ${kod ? `Önce ${kod} bulgusundaki parçayı modele taşı; ifade o zaman sadeleşir.` : 'Nesnelerdeki kopyaların yerine bu master measure seçilir.'}` }] };
  }

  /** G3: değişen filtre değerleri $1, $2… olur. Yazılan, her ifadede geri açılıp aynı hesap olduğu doğrulanır */
  private kalipOnerisi(l: Ifade[]): (i: Ifade) => OneriEki {
    const yerler = (i: Ifade): Degistirici[] => {
      const out: Degistirici[] = [];
      const kume = (k?: Kume) => k?.terimler.forEach((t) => {
        const yazi = (d: Degistirici) => kumeYaz({ s: 0, e: 0, terimler: [{ s: 0, e: 0, d: [d] }] }, { yt: i.acik.yt, bicim: 'kalip' });
        [...t.d].sort((a, b) => (yazi(a) < yazi(b) ? -1 : yazi(a) > yazi(b) ? 1 : 0)).forEach((d) => {
          out.push(d);
          d.ogeler.forEach((o) => o.t === 'pe' && kume(o.kume));
        });
      });
      const gez = (x: Dugum): void => {
        if (x.k === 'fn' || x.k === 'kumeli') kume(x.kume);
        cocuklar(x).forEach(gez);
      };
      gez(i.kok);
      return out;
    };
    const deger = (d: Degistirici | undefined, i: Ifade) => (d ? d.ogeler.map((o) => this.kaynak({ ...o, k: 'bos' }, i)).join(',') : '');
    const hepsi = l.map(yerler);
    const ilk = hepsi[0];
    const degisen = ilk.map((_, n) => n).filter((n) => new Set(hepsi.map((y, x) => deger(y[n], l[x]))).size > 1);
    const yok = (x: string) => () => ({ oneriYok: `${x} Filtre alanını boyut yapmayı düşün.` });
    if (hepsi.some((y) => y.length !== ilk.length) || !degisen.length) return () => ({});
    if (degisen.length > 3) return yok(`Kopyalar ${degisen.length} ayrı filtrede farklılaşıyor; bu kadar parametreli değişken okunmaz.`);
    if (hepsi.some((y, x) => degisen.some((n) => y[n].terim || y[n].ogeler.length !== 1 || y[n].ogeler[0].t !== 'deger' || /[,\uE000]/.test(deger(y[n], l[x]))))) return yok('Değişen filtrelerden biri birden çok değer taşıyor ya da hesaplanıyor; virgüllü değer değişkene parametre olarak verilemez.');
    const tanim = this.tumunde(l[0], degisen.map((n, x) => ({ s: ilk[n].ogeler[0].s, e: ilk[n].ogeler.at(-1)!.e, yeni: `$${x + 1}` })));
    const ad = 'vOlcu';
    const tanimlar = new Map([...this.tanimlar, [ad, tanim]]);
    return (i) => {
      const y = hepsi[l.indexOf(i)];
      const kullanim = `$(${ad}(${degisen.map((n) => deger(y[n], i)).join(', ')}))`;
      try {
        const a = ac(kullanim, tanimlar);
        if (yaz(ayristir(a.metin), { yt: a.yt, bicim: 'anlam' }) !== i.anlam) return {};
      } catch {
        return {};
      }
      return { oneriler: [{ parcalar: [{ ad: `${ad} değişkeninin tanımı (adını sen seç)`, metin: tanim }, { ad: 'Bu nesnede', metin: kullanim }], uyari: 'Rakam değişmez. Değişkenin tanımı = ile başlamamalı.' }] };
    };
  }

  /** G4: doğru tanım bilinemez; en çok üç tanım varsa her biri ayrı öneri */
  private baslikOnerisi(i: Ifade, l: Ifade[]): OneriEki {
    const m = new Map<string, Ifade>([[i.anlam, i]]);
    for (const x of l) if (!m.has(x.anlam)) m.set(x.anlam, x);
    if (m.size > 3) return { oneriYok: `Bu başlık ${m.size} farklı tanımla kullanılıyor; hangisinin doğru olduğuna iş birimi karar vermeli.` };
    return {
      oneriler: [...m.values()].map((x) => ({
        niyet: x === i ? 'Doğru tanım bu nesnedekiyse, öbür nesnelere' : `Doğru tanım “${this.duzBaslik(x.nesne.baslik) || x.nesne.id}” nesnesindekiyse${x.nesne.sayfa ? ` (${x.nesne.sayfa})` : ''}`,
        parcalar: [{ metin: x.acik.ozgun.trim().replace(/^=\s*/, '') }],
        uyari: x === i ? 'Öbür nesnelerin rakamı değişir. İkisi ayrı göstergeyse ifadeye dokunma, başlıklardan birini değiştir.' : 'Bu nesnenin rakamı değişir. Hangisinin doğru olduğuna iş birimi karar vermeli.',
      })),
    };
  }

  /** I1, I7: en kalabalık boyut daralmadan hesaplama başlamaz */
  private kosulOnerisi(n: HamNesne, liste: boolean): OneriEki {
    const l = n.boyutlar.flatMap((b) => b.alanlar).map((a) => a.trim().replace(/^\[(.*)\]$/, '$1')).filter((a) => a && !/^[=$]/.test(a));
    const enCok = l.map((ad) => ({ ad, farkli: this.model?.farkli(ad) ?? 0 })).sort((a, b) => b.farkli - a.farkli)[0];
    if (!enCok) return { oneriYok: 'Nesnenin alan olan bir boyutu yok; hangi seçimin beklenmesi gerektiği anlaşılmıyor.' };
    const ad = alanYaz(enCok.ad);
    const cok = enCok.farkli > 1000;
    const out: Oneri[] = [{
      niyet: liste ? 'Kullanıcı az sayıda kayda bakacaksa' : undefined,
      parcalar: [{ ad: 'Hesaplama koşulu', metin: cok ? `GetPossibleCount(${ad})<=1000` : `GetSelectedCount(${ad})>0` }, { ad: 'Koşul sağlanmayınca ileti', metin: cok ? `En çok 1.000 ${enCok.ad} kalacak şekilde seçim yapın.` : `${enCok.ad} seçin.`, duz: true }],
      uyari: `Rakam değişmez; nesne seçim yapılana kadar boş görünür.${cok ? ' 1.000 başlangıç değeridir, ihtiyaca göre değiştir.' : ''} Açılışta dolu görünmesi gereken nesnede kullanma.`,
    }];
    if (liste) out.push({ niyet: 'Özet yetiyorsa', parcalar: [{ ad: 'Kalacak boyutlar', duz: true, metin: l.filter((a) => a !== enCok.ad).join(', ') }], uyari: `${enCok.ad} boyutu kalkınca kayıtlar birleşir, liste kısalır; genel toplam değişmez.` });
    return { oneriler: out };
  }

  /** I6 */
  private bosBoyutOnerisi(alanlar: string[]): OneriEki {
    const duz = alanlar.map((a) => a.trim().replace(/^\[(.*)\]$/, '$1')).filter((a) => a && !/^[=$]/.test(a));
    return {
      oneriler: [
        { niyet: 'Karşılığı olmayan tutar görünecekse', parcalar: [{ ad: 'Boyut ayarı › Boş değerleri göster', duz: true, metin: 'Açık' }], uyari: 'Genel toplam değişebilir: boş satırın tutarı eklenir.' },
        ...(duz.length ? [{ niyet: 'Boş satır adıyla görünecekse', parcalar: [{ ad: 'Script', duz: true, metin: duz.map((a) => `If(Len(Trim(${alanYaz(a)}))=0, 'Tanımsız', ${alanYaz(a)}) as ${alanYaz(a)}`).join(',\n') }], uyari: 'Genel toplam değişebilir. Yalnız alanın kendi tablosundaki boşları doldurur; tablolar arasında eşi olmayan kayıtlar için önce eksik anahtarları boyut tablosuna ekle.' }] : []),
      ],
    };
  }

  /** J10 */
  private ayriTabloOnerisi(f: ModelAlani, satir: number): OneriEki {
    const t = f.tablolar[0];
    const no = this.kayitAlani(t);
    if (!no) return { oneriYok: `${t} tablosunda her kaydı tek başına ayırt eden bir alan yok. Bu iş için yeni anahtar üretmek, kazanılan yerden çoğunu geri alır.` };
    const bit = (n: number) => Math.ceil(Math.log2(n + 2));
    const kazanc = satir * bit(f.farkli) - f.dolu! * (bit(f.farkli) + bit(satir));
    if (kazanc <= 0) return { oneriYok: `Alan ayrı tabloya alınsa ${no} anahtarı orada yeniden yer tutar; hesaplamaya göre bellek kazancı yok.` };
    const [a, k, x] = [f.ad, no, t].map((y) => `[${y.replace(/]/g, ']]')}]`);
    return tekOneri(
      `[${f.ad}_Dolu]:\nLOAD ${k}, ${a}\nResident ${x}\nWhere Len(Trim(${a}))>0;\n\nDROP FIELD ${a} FROM ${x};`,
      `Varsayım: ${no} her kayıtta farklı. Tahmini kazanç ${say(Math.max(1, Math.round(kazanc / 8 / 1024)))} KB; ${kazanc / satir < 2 ? 'küçük bir kazanç, ' : ''}rakamlar aynı kalmalı. ${f.ad} ile ${t} alanlarını tek toplamda birlikte kullanan ifade varsa yavaşlar (D1).`,
      'Script',
      true,
    );
  }

  /** D16: Sum(Tutar/100) → Sum(Tutar)/100 */
  private sabitCarpan(d: Fn, arg: Dugum, i: Ifade) {
    if (!['sum', 'avg', 'median', 'min', 'max'].includes(d.ad) || arg.k !== 'iki') return;
    const l: { x: Dugum; bolen: boolean }[] = [];
    const gez = (x: Dugum, bolen: boolean): void => {
      if (x.k !== 'iki' || (x.op !== '*' && x.op !== '/')) return void l.push({ x, bolen });
      gez(x.l, bolen);
      gez(x.r, x.op === '/' ? !bolen : bolen);
    };
    gez(arg, false);
    // satıra göre değişmeyen: sayı, tek değer hesaplayan $(=…) ve değişken. Metin üretebilen açılım sayılmaz
    const sabit = (x: Dugum): boolean => {
      if (x.k === 'yt') { const y = i.acik.yt[x.i]; return (y.tur === 'ifade' || y.tur === 'degisken') && !/['"&]|\$\(/.test(y.ifade ?? "'"); }
      return x.k === 'sayi' || (x.k === 'alan' && this.degiskenAdi(x)) || (x.k === 'tek' && (x.op === '-' || x.op === '+') && sabit(x.x)) || (x.k === 'iki' && '+-*/'.includes(x.op) && sabit(x.l) && sabit(x.r));
    };
    const sabitler = l.filter((y) => sabit(y.x));
    const kalan = l.filter((y) => !sabitler.includes(y));
    // iki alanın çarpımı D1'in, oranı D10'un, karşılaştırma H8'in konusu
    if (!sabitler.length || kalan.length !== 1 || kalan[0].bolen || !this.satirAlani(kalan[0].x) || icerir(kalan[0].x, (x) => x.k === 'iki' && KARSILASTIRMA.has(x.op) && !toplamMi(x)) && !icerir(kalan[0].x, (x) => fnMi(x, 'if'))) return;
    // eksi çarpan en küçüğü en büyük yapar
    if ((d.ad === 'min' || d.ad === 'max') && !sabitler.every((y) => y.x.k === 'sayi' && y.x.v > 0)) return;
    const yazi = sabitler.map((y) => {
      const m = ozgunYazim(i.acik, y.x.s, y.x.e) ?? this.duz(y.x, i);
      return `${y.bolen ? '/' : '*'}${(y.x.k === 'iki' || y.x.k === 'tek') && !/^\([^()]*\)$/.test(m) ? `(${m})` : m}`;
    });
    this.bulgu('D16', i, d, `Bütün kayıtlarda aynı olan ${yazi.map((x) => x.slice(1)).join(', ')} her kayıtta ayrı ayrı ${sabitler.every((y) => y.bolen) ? 'bölünüyor' : 'hesaplanıyor'}; ${d.ozgunAd} alındıktan sonra bir kez yeter.`,
      tekOneri(this.yerinde(d, i, `${this.duz({ ...d, a: [kalan[0].x, ...d.a.slice(1)] }, i)}${yazi.join('')}`), 'Rakam aynı kalır; ondalıklı sayılarda son basamakta yuvarlama farkı olabilir.'));
  }

  // ---------- J: veri modeli alanları ----------
  /** J1-J3 alanın bütün app'teki kullanımına bakar; bir nesne bile okunamadıysa çalışmaz. J4 ve J5 yalnız modele bakar */
  private alanKurallari(nesneler: HamNesne[]): NesneOzet[] {
    const { ic } = this;
    if (!this.model) return [];
    const out: NesneOzet[] = [];
    for (const t of ic.model!.tablolar) {
      if (t.satir !== 0) continue;
      const id = `alan:tablo:${t.ad}`;
      const alanlar = ic.model!.alanlar.filter((f) => f.tablolar.includes(t.ad)).map((f) => f.ad);
      this.ekle('J5', id, undefined, t.ad, `${t.ad} tablosunda kayıt yok. Alanları: ${kes(alanlar.join(', '), 200)}.`, { kimlik: `j5|${t.ad}`, oneriYok: 'Tablonun neden boş kaldığı ancak yükleme script’inden ve kaynaktan anlaşılır; hazır öneri yazılamaz.', ilgili: [...new Set(alanlar.flatMap((a) => (ic.model!.alanlar.find((f) => f.ad === a)!.tablolar.length > 1 ? [] : this.kullanim.nesneler(a))))] });
      if (!this.kapali.has('J5')) out.push({ id, tip: 'tablo', baslik: t.ad, sayfa: 'Veri modeli', grup: 'alan', boyutlar: [], ifadeSayisi: 0, ozellik: { Alanlar: [...alanlar].sort().join(', ') }, alan: { tablolar: [t.ad], farkli: 0 } });
    }
    const tam = this.kullanimHazirla(nesneler);
    for (const f of ic.model!.alanlar) {
      if (f.sistem || !f.tablolar.length || /^[$=]/.test(f.ad)) continue;
      const once = this.bulgular.size;
      if (tam && !f.tablolar.every((t) => this.model!.bosTablo(t))) this.alanKurali(f, tam.has(f.ad));
      this.genisAlan(f);
      this.gizliAlan(f, tam ? tam.has(f.ad) || f.tablolar.length > 1 : true);
      if (this.bulgular.size > once) out.push({ id: `alan:${f.ad}`, tip: 'alan', baslik: f.ad, sayfa: 'Veri modeli', grup: 'alan', boyutlar: [], ifadeSayisi: 0, ozellik: alanOzelligi(f), kullanan: this.kullanim.nesneler(f.ad), alan: { tablolar: f.tablolar, farkli: f.farkli, bayt: f.bayt } });
    }
    return out;
  }

  /** J6, J8, J9, J10 */
  private gizliAlan(f: ModelAlani, geciyor: boolean) {
    const id = `alan:${f.ad}`;
    const j6 = this.tekrarliAnahtar.get(f.ad);
    if (j6) {
      const n = (t: string) => `${t} (${say(this.model!.satirSayisi(t))} satır)`;
      this.ekle('J6', id, undefined, f.ad, `${f.ad} hem ${n(j6.a)} hem ${n(j6.b)} tablosunda tekrar ediyor (${say(f.farkli)} farklı değer). ${[...j6.boyut].join(', ')} kırılımında aynı tutar birden çok satırda görünür, satırların toplamı genel toplamı aşar.`, {
        kimlik: `j6|${f.ad}`, ilgili: [...j6.nesne],
        is: { tur: 'Anahtar', not: `${j6.b} tablosunda ${f.ad} başına tek kayıt bırak; birden çok kayıt gerçekten gerekiyorsa tutarı dağıtan bir köprü tablosu kur.`, alanlar: [f.ad], anahtar: `j6|${f.ad}` },
      });
    }
    const j1 = [...this.bulgular.values()].some((b) => b.kural === 'J1' && b.nesneId === id);
    if (geciyor && !j1 && f.tarih === 'zaman' && tarihAdi(f.ad) && !saatAdi(f.ad) && f.farkli > 1) {
      this.ekle('J8', id, undefined, f.ad, `Adına göre gün tutuyor ama Qlik’in etiketine göre değerleri saat de taşıyor (${say(f.farkli)} farklı değer). Ekranda aynı gün birden çok satır olabilir.`, {
        kimlik: `j8|${f.ad}`, ilgili: this.kullanim.nesneler(f.ad),
        is: { tur: 'Kolon', script: `Date(Floor(${alanYaz(f.ad)})) as ${alanYaz(f.ad)}`, not: 'Saat gerekiyorsa ayrı alana al.', alanlar: [f.ad], anahtar: `gun|${f.ad}` },
      });
    }
    if (geciyor && f.sayisal === true && kodAdi(f.ad) && f.farkli > 1) {
      this.ekle('J9', id, undefined, f.ad, `Adına göre kod ama sayı olarak yüklenmiş (${say(f.farkli)} farklı değer). Kodlar 0 ile başlayabiliyorsa 01, 1 ve 001 tek kod olmuştur; kaynakla karşılaştırın.`, {
        kimlik: `j9|${f.ad}`, ilgili: this.kullanim.nesneler(f.ad),
        is: { tur: 'Kolon', script: `Text(${alanYaz(f.ad)}) as ${alanYaz(f.ad)}`, not: `Yalnız kod 0 ile başlayabiliyorsa. Kaynaktan ilk okunduğu yerde ve alanın geçtiği bütün tablolarda yapılmalı: ${f.tablolar.join(', ')}.`, alanlar: [f.ad], anahtar: `kod|${f.ad}` },
      });
    }
    const satir = f.tablolar.length === 1 ? this.model!.satirBilinen(f.tablolar[0]) : undefined;
    if (satir && satir >= this.lim.seyrekSatir && f.dolu !== undefined && f.dolu * 100 <= satir * this.lim.seyrekYuzde) {
      const yuzde = ((f.dolu / satir) * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
      this.ekle('J10', id, undefined, f.ad, `${f.tablolar[0]} tablosundaki ${say(satir)} satırın yalnız ${say(f.dolu)} tanesinde dolu (%${yuzde}). ${this.satirYeri(f, satir)}`, { kimlik: `j10|${f.ad}`, ...this.ayriTabloOnerisi(f, satir), ilgili: this.kullanim.nesneler(f.ad) });
    }
  }

  /** Satırdaki işaretçi, tekil değerleri (boş varsa 2 fazlasını) ayırt edecek kadar bittir; Qlik Sense'te kolon bir bütün olarak byte'a yuvarlanır */
  private satirYeri(f: ModelAlani, satir: number): string {
    const bit = Math.ceil(Math.log2(f.farkli + 2));
    const yer = (n: number) => { const mb = (n * bit) / 8 / 1024 ** 2; return mb >= 1 ? `${say(Math.round(mb))} MB` : `${say(Math.ceil(mb * 1024))} KB`; };
    return `${say(f.farkli)} tekil değer satır başına yaklaşık ${bit} bit ister: ${say(satir)} satırda ${yer(satir)}, bunun ${yer(satir - f.dolu!)} kadarı boş satırlara gidiyor. Tekil değer arttıkça bütün satırlar uzar.`;
  }

  /** J4: sayı ya da tarih, metniyle birlikte saklanıyor */
  private genisAlan(f: ModelAlani) {
    const tarih = f.tarih !== undefined && f.tarih !== 'degil';
    if (f.bayt === undefined || f.sayisal === false || (!tarih && !f.sayisal) || f.farkli < this.lim.ayrintiDeger || f.bayt <= f.farkli * 8) return;
    const ad = alanYaz(f.ad);
    this.ekle('J4', `alan:${f.ad}`, undefined, f.ad, `Farklı değer başına ${(f.bayt / f.farkli).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} bayt tutuyor (${say(f.farkli)} farklı değer); sayı olarak 8 bayt yeterdi.`, {
      kimlik: `j4|${f.ad}`, ilgili: this.kullanim.nesneler(f.ad),
      is: { tur: 'Kolon', script: tarih ? `${f.tarih === 'zaman' ? 'Timestamp' : 'Date'}(Num(${ad})) as ${ad}` : `Num(${ad}) as ${ad}`, not: 'Yükleme sonrası alanın boyutuna yeniden bak.', alanlar: [f.ad], anahtar: `genis|${f.ad}` },
    });
  }

  /** Alanların app'teki bütün kullanımını toplar; güvenilir değilse undefined (J1-J3 çalışmaz) */
  private kullanimHazirla(nesneler: HamNesne[]): Set<string> | undefined {
    const { ic } = this;
    if (!ic.gecenAlanlar || ic.okunamayan || !this.ifadeOzet.length) return undefined;
    const sade = (x: string) => x.trim().replace(/^\[(.*)\]$/, '$1');
    const gecen = new Set(ic.gecenAlanlar);
    ic.gecenAlanlar.forEach((a) => this.kullanim.ham(a));
    const hamMetin = (x: string, nesneId?: string) => {
      const l = new Set<string>();
      adlar(x, l);
      for (const a of l) if (this.model!.tablolar(a).length) this.kullanim.ham(a, nesneId);
    };
    for (const n of nesneler)
      for (const a of n.boyutlar.flatMap((b) => b.alanlar)) {
        gecen.add(sade(a));
        adlar(a, gecen);
        if (!a.trimStart().startsWith('=')) this.kullanim.ham(sade(a), n.id);
      }
    for (const i of this.ifadeOzet) {
      adlar(yorumsuz(i.metin), gecen);
      if (i.acik) adlar(i.acik, gecen);
      if (i.cozulemedi || i.dinamik || i.olasi || ic.sozdizimi?.[i.metin]) hamMetin(i.acik ?? yorumsuz(i.metin), i.nesneId);
    }
    const denetlenen = new Set(nesneler.map((n) => n.id));
    for (const d of ic.degiskenler) {
      if (d.sistem) continue;
      adlar(yorumsuz(d.tanim), gecen);
      if (!this.kullanilanDegisken.has(d.ad) && !denetlenen.has(`degisken:${d.ad}`)) hamMetin(yorumsuz(d.tanim));
    }
    for (const x of [...ic.anaOlculer.map((o) => o.ifade), ...ic.anaBoyutlar.flatMap((b) => b.alanlar)]) adlar(yorumsuz(x), gecen);

    return gecen;
  }

  /** Alan, denetlenmeyen sayfalarda kullanılıyor olabilir: silmeden önce bilinmeli */
  private disSayfaNotu(): string {
    const n = this.ic.disSayfa;
    return n ? ` App'teki ${say(n)} kişisel ya da topluluk sayfası denetlenmez; alan oralarda kullanılıyor olabilir.` : '';
  }
  private alanKurali(f: ModelAlani, geciyor: boolean) {
    const id = `alan:${f.ad}`;
    const ad = alanYaz(f.ad);
    const deger = `${say(f.farkli)} farklı değer`;
    const anahtar = f.tablolar.length > 1;
    if (!anahtar && !geciyor) {
      this.ekle('J2', id, undefined, f.ad, `Bu app'in hiçbir ifadesinde, boyutunda, değişkeninde ve yer iminde geçmiyor (${deger}).${this.ic.model!.sectionAccess ? ' App’te section access var; alan yetki için kullanılıyor olabilir.' : ''}${this.disSayfaNotu()}`, { kimlik: `j2|${f.ad}`, ...tekOneri(`DROP FIELD ${ad};`, 'Script’in sonuna eklenir. Önce section access, mashup, NPrinting ve başka app’lerde kullanılmadığını doğrula; bu app’in dışındaki kullanımı uygulama göremez. Yükleme süresini de kısaltmak için alanı LOAD satırından çıkar.', 'Script', true) });
      return;
    }
    if (anahtar) {
      if (f.sayisal === false && f.farkli >= this.lim.anahtarDeger && !this.kullanim.gorunur(f.ad)) {
        this.ekle('J3', id, undefined, f.ad, `${f.tablolar.join(', ')} tablolarını bağlayan anahtar metin (${deger}). Ekranda değeri gösterilmiyor; yalnız sayılıyorsa AutoNumber sonucu değiştirmez.`, {
          kimlik: `j3|${f.ad}`, ilgili: this.kullanim.nesneler(f.ad),
          is: { tur: 'Anahtar', script: `AutoNumber(${ad}, '${f.ad.replace(/'/g, "''")}') as ${ad}`, not: `Aynı satır şu tabloların hepsinde olmalı: ${f.tablolar.join(', ')}.`, alanlar: [f.ad] },
        });
      }
      return;
    }
    const k = f.farkli >= this.lim.ayrintiDeger ? this.kullanim.kaba(f.ad) : undefined;
    if (!k) return;
    const yazim = k.bicimler.map((b) => b.replace('·', () => ad));
    const n = this.kullanim.nesneler(f.ad);
    const [nerede, script] =
      k.tur === 'gun' ? ['hep gün ayrıntısında kullanılıyor, saat kısmı hiç gerekmiyor', k.tarih ? `Date(Floor(${ad})) as ${ad}` : `Floor(${ad}) as ${ad}`]
      : k.tur === 'parca' ? [`hep parçalanarak kullanılıyor (${yazim.join('; ')})`, yazim.map((y, i) => `${y} as [${f.ad}_${i + 1}]`).join(',\n')]
      : [`her yerde ${yazim[0]} olarak kullanılıyor`, `${yazim[0]} as ${k.sade ? ad : `[${f.ad}_Yeni]`}`];
    this.ekle('J1', id, undefined, yazim.join('; '), `${f.ad} ${nerede} (${say(n.length)} yer, ${deger}).${this.disSayfaNotu()}`, {
      kimlik: `j1|${f.ad}|${[...k.bicimler].sort().join('|')}`, ilgili: n,
      is: { tur: 'Kolon', script, not: k.sade ? 'Alanın adı değişmediği için ifadeler aynen çalışır.' : 'İfadelerde yeni kolonu kullan, asıl alanı yükleme.', alanlar: [f.ad] },
    });
  }
}
