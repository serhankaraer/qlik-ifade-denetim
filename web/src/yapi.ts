import { ac } from '../../server/src/ifade/ac';
import { ayristir, type Dugum, type Kume, type KumeOge } from '../../server/src/ifade/ayristir';
import { KALIP_TURLERI, sorguOku, sorguYaz, YER_ALANLARI, type Kalip, type OgeKalip, type SetKalip, type SetKosulKalip, type Sorgu } from '../../server/src/ifade/kalip';

export { ogeYaz, kalipYaz, KalipHatasi, KALIP_TURLERI, setYaz, sorguOku, sorguYaz, type Kalip, type OgeKalip, type SetKalip, type SetKosulKalip, type Sorgu } from '../../server/src/ifade/kalip';

/** Kutuda gösterilen parça örnekten geldiyse ilk hali; yazıya dökülmez */
export type Ornekli<T> = T & { ornek?: T };
export type Yol = (string | number)[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Nesne = any;

export const yoldan = (x: Nesne, yol: Yol): Nesne => yol.reduce((y, k) => y?.[k], x);
/** Ağacın kopyası, yoldaki parça değişmiş; undefined verilirse parça listeden çıkar */
export function degistir<T>(x: T, [k, ...kalan]: Yol, v: unknown): T {
  if (k === undefined) return v as T;
  const y: Nesne = Array.isArray(x) ? [...x] : { ...x };
  if (kalan.length) y[k] = degistir(y[k], kalan, v);
  else if (v !== undefined) y[k] = v;
  else if (Array.isArray(y)) y.splice(k as number, 1);
  else delete y[k];
  return y;
}

// ---------- örnekten ----------
const HER: Kalip = { k: 'her' };
const ornekli = <T>(x: T, ornek: T): T => ({ ...x, ornek });
const turKalibi = (ad: string, ornek: Kalip): Kalip => ornekli<Kalip>({ k: 'tur', ad }, ornek);

/**
 * İfadedeki parçadan kalıp: fonksiyonlar ve iç içe kuruluş kalır, alan adları * olur, sabitler türüyle aranır. Hepsinin örnekteki hali kutuda seçilebilir.
 * undefined: parça tek başına okunamıyor
 */
export function ornekten(metin: string): Sorgu | undefined {
  const dene = (on: string, son: string): { d: Dugum; c: Cevirici } | undefined => {
    try {
      const a = ac(on + metin + son, new Map());
      return { d: ayristir(a.metin), c: new Cevirici(a.yt) };
    } catch {
      return undefined;
    }
  };
  const x = dene('', '');
  if (x && x.d.k !== 'bos') return { k: 'kalip', x: x.c.cevir(x.d) };
  for (const [on, son] of [['Count(', ' 1)'], ['Count({<', '>} 1)'], ['Count({', '} 1)']]) {
    const y = dene(on, son);
    if (y?.d.k === 'fn' && y.d.kume) return { k: 'kalip', x: { k: 'set', set: y.c.set(y.d.kume) } };
  }
  return undefined;
}
class Cevirici {
  constructor(private readonly yt: ReturnType<typeof ac>['yt']) {}

  cevir(d: Dugum): Kalip {
    switch (d.k) {
      case 'fn': {
        const nit = Object.fromEntries((['distinct', 'nodistinct', 'total', 'all'] as const).filter((n) => d[n]).map((n) => [n, true]));
        return { k: 'fn', ad: [d.ozgunAd], a: d.a.map((x) => this.cevir(x)), ...(Object.keys(nit).length && { nit }), ...(d.kume && { set: this.set(d.kume) }) };
      }
      case 'iki': return { k: 'iki', op: d.op, l: this.cevir(d.l), r: this.cevir(d.r) };
      case 'tek': return d.x.k === 'sayi' ? turKalibi('sayı', { k: 'tek', op: d.op, x: { k: 'sayi', ham: d.x.ham } }) : { k: 'tek', op: d.op, x: this.cevir(d.x) };
      case 'kumeli': return { k: 'kumeli', set: this.set(d.kume), x: this.cevir(d.x) };
      case 'alan': return ornekli(HER, { k: 'alan', ad: d.ad });
      case 'sayi': return turKalibi('sayı', { k: 'sayi', ham: d.ham });
      case 'metin': return /[\uE000*?]/.test(d.v) ? { k: 'tur', ad: 'metin' } : turKalibi('metin', { k: 'metin', v: d.v });
      case 'yt': return this.acilim(d.i);
      case 'bos': return { k: 'bos' };
      default: return HER;
    }
  }
  private acilim(i: number): Kalip {
    const y = this.yt[i];
    if (y?.tur !== 'ifade') return y?.ad && !/[\uE000()]/.test(y.ad) ? turKalibi('değişken', { k: 'degisken', ad: y.ad }) : { k: 'tur', ad: 'değişken' };
    const s = ornekten(y.ifade!);
    return s?.k === 'kalip' ? { k: 'dse', x: s.x } : { k: 'tur', ad: 'dse' };
  }
  set(s: Kume): SetKalip {
    const t = s.terimler.map((x, i) => {
      const d = x.d.map((y): SetKosulKalip => {
        const k: SetKosulKalip = y.alanYt !== undefined ? { alan: '#dse' } : ornekli<SetKosulKalip>({ alan: '*' }, { alan: y.alan });
        if (!y.op) return k;
        if (y.op === '=' && !y.ogeler.length) return { ...k, op: '=', kaldir: true };
        return { ...k, op: y.op, ...(y.ogeler.length && { deger: y.ogeler.map((o) => this.oge(o)) }) };
      });
      // aynı kalıba dönen koşullar bir kez yazılır
      const gorulen = new Set<string>();
      const tekil = d.filter((y) => {
        const a = JSON.stringify([y.alan, y.op, y.kaldir, y.deger?.map((o) => ({ ...o, ornek: undefined }))]);
        return !gorulen.has(a) && !!gorulen.add(a);
      });
      return { ...(i && { op: x.op ?? '+' }), ...(x.kimlik !== undefined && !x.kimlik.includes('\uE000') && { kimlik: x.kimlik }), ...(x.d.length && { d: tekil }) };
    });
    return { t };
  }
  private oge(o: KumeOge): OgeKalip {
    if (o.t === 'alan') return { t: 'tur', ad: 'seçim' };
    if (o.t === 'pe') return { t: 'pe', fn: o.fn, ...(o.kume && { set: this.set(o.kume) }) };
    const acik = (i: number): OgeKalip => {
      const x = this.acilim(i);
      return x.k === 'dse' ? { t: 'dse', x: x.x } : ornekli<OgeKalip>({ t: 'tur', ad: 'değişken' }, x.k === 'tur' && (x as Ornekli<Kalip>).ornek?.k === 'degisken' ? { t: 'degisken', ad: ((x as Ornekli<Kalip>).ornek as { ad: string }).ad } : { t: 'tur', ad: 'değişken' });
    };
    if (o.t === 'yt') return acik(o.i);
    const tek = /^\s*\uE000(\d+)\uE001\s*$/.exec(o.v);
    if (tek) return acik(Number(tek[1]));
    if (o.q !== 'metin' && /^\s*=/.test(o.v)) {
      const ham = o.v.replace(/\uE000(\d+)\uE001/g, (_, i) => this.yt[Number(i)]?.ham ?? '');
      const s = ornekten(ham.slice(ham.indexOf('=') + 1));
      return s?.k === 'kalip' ? { t: 'arama', x: s.x } : { t: 'tur', ad: 'hesaplama' };
    }
    const ad = o.q !== 'metin' && /^\s*[<>]/.test(o.v) ? 'aralık' : o.q !== 'metin' && /[*?]/.test(o.v) ? 'joker' : o.v.includes('\uE000') ? 'dse' : /^\s*[-+]?\d+([.,]\d+)?\s*$/.test(o.v) ? 'sayı' : 'metin';
    return ['sayı', 'metin'].includes(ad) && !/[*?]/.test(o.v) ? ornekli<OgeKalip>({ t: 'tur', ad }, { t: 'metin', q: ad === 'sayı' ? 'yok' : 'tek', v: o.v.trim(), x: [] }) : { t: 'tur', ad };
  }
}

// ---------- kutularda seçenekler ----------
/** Sunucunun saydığı değer ("If(...)", "#sayı", "[Tutar]") ağaç parçasına çevrilir; $(=…) seçilince içi de kurulabilir */
export function secenekKalibi(x: string): Kalip {
  if (x === '#dse') return { k: 'dse', x: HER };
  const s = sorguOku(x);
  return s.k === 'kalip' ? s.x : HER;
}
export function secenekOgesi(x: string): OgeKalip {
  if (x === '#dse') return { t: 'dse', x: HER };
  if (x === '#hesaplama') return { t: 'arama', x: HER };
  const s = sorguOku(`{<A={${x}}>}`);
  return (s as { x: { set: SetKalip } }).x.set.t[0].d![0].deger![0];
}
/** Bulgudaki türlerin sorgudaki adı */
export const FN_TURU_KALIBI: Record<string, string> = { Toplama: '#toplam', 'Koşul ve seçme': '#seçme', Range: '#range', 'Satırlar arası ve konum': '#satır', 'Tarih ve zaman': '#tarih', 'Biçim ve tür çevirme': '#biçim', Metin: '#yazı', Renk: '#renk' };
const TUR_ACIKLAMASI = new Map(KALIP_TURLERI.map((t) => [`#${t.ad}`, t.aciklama]));
/** Seçeneğin okunur adı */
export const secenekAdi = (x: string): string => (x === '#kaldır' ? 'seçimi kaldıran koşul (Alan=)' : TUR_ACIKLAMASI.get(x.replace(/\(\.\.\.\)$/, '')) ?? x.replace(/^\[(.*)\]$/, '$1'));

// ---------- yazarken öneri ----------
export interface OneriYeri {
  /** yazılan parçanın aralığı */
  bas: number;
  son: number;
  q: string;
  tur: 'ad' | 'alan' | 'tur' | 'degisken' | 'yer';
  /** yer: sorgudaki ad */
  yer?: string;
}
const YER_ADLARI = Object.keys(YER_ALANLARI);
/** İmlecin olduğu yerde ne öneriliyor; metin sabiti içindeyse undefined */
export function oneriYeri(x: string, imlec: number): OneriYeri | undefined {
  const on = x.slice(0, imlec);
  let acik = '';
  let bas = 0;
  for (let i = 0; i < on.length; i++) {
    if (acik) {
      if (on[i] === (acik === '[' ? ']' : acik)) acik = '';
    } else if (on[i] === "'" || on[i] === '"' || on[i] === '[') [acik, bas] = [on[i], i];
  }
  const yerli = /(?:^|[\s(])([\p{L}]+):("?)([^"()|]*)$/u.exec(on);
  const yer = yerli && YER_ADLARI.find((y) => y === yerli[1].toLocaleLowerCase('tr'));
  if (yer && (yerli[2] || !/\s/.test(yerli[3]))) return { tur: 'yer', yer, q: yerli[3], bas: imlec - yerli[3].length - yerli[2].length, son: imlec };
  if (acik === '[') return { tur: 'alan', q: on.slice(bas + 1), bas, son: x[imlec] === ']' ? imlec + 1 : imlec };
  if (acik) return undefined;
  const v = /\$\(([\p{L}\p{N}_.]*)$/u.exec(on);
  if (v) return { tur: 'degisken', q: v[1], bas: imlec - v[1].length, son: x[imlec] === ')' ? imlec + 1 : imlec };
  const m = /(#?)([\p{L}_][\p{L}\p{N}_#.]*)?$/u.exec(on)!;
  if (!m[0]) return undefined;
  return { tur: m[1] ? 'tur' : 'ad', q: m[2] ?? '', bas: imlec - m[0].length, son: imlec };
}

/** Parça eklenir, imleç: değişikliğin ardından imlecin yeri */
export const oneriKoy = (x: string, y: OneriYeri, v: string): { metin: string; imlec: number } => ({ metin: x.slice(0, y.bas) + v + x.slice(y.son), imlec: y.bas + v.length - (v.endsWith('()') ? 1 : 0) });

// ---------- örnekler ve yardım ----------
export const ORNEKLER: { q: string; ad: string }[] = [
  { q: 'Max(*, *)', ad: 'İki parametreli Max' },
  { q: 'Round(*, #sayı)', ad: 'Sabit sayıya yuvarlayan Round' },
  { q: 'If(...){kat>=3}', ad: 'En az üç kat iç içe If' },
  { q: 'If(*, *, If(*, *, If(...)))', ad: "Üçüncü parametresinde If, onun da üçüncüsünde If" },
  { q: 'Aggr(>> Aggr(...), ...)', ad: 'Aggr içinde Aggr' },
  { q: 'Sum({<*={$(=Max({<...>} *))}>} ...)', ad: "Set'inde, kendi set'i olan Max bulunan Sum" },
  { q: '{<*={$(=>> *({<*={$(=...)}>} ...))}>}', ad: "Set içinde $(=…), onun set'inde yine $(=…)" },
  { q: 'Sum(>> If(...)) VE DEĞİL Aggr(...)', ad: 'İçinde If olan Sum, ifadede Aggr yok' },
  { q: 'If(?x:#toplam(...) ~ *, ?x, ...)', ad: "If'te aynı toplama iki kez yazılmış" },
  { q: '#toplam(...)/#toplam(...)', ad: 'İki toplamanın bölümü' },
  { q: 'Match(...){parametre>10}', ad: 'Ondan çok parametreli Match' },
  { q: '{<*={"=>> #toplam(...)"}>}', ad: 'Set içinde hesaplamalı arama' },
  { q: 'yer:Ölçü Sum(!{...} ...)', ad: "Ölçülerde set'i olmayan Sum" },
];
export const YARDIM: { ad: string; l: [yazim: string, aciklama: string][] }[] = [
  {
    ad: 'Parametreler', l: [
      ['*', 'herhangi bir değer'], ['...', 'kalan parametreler, kaç tane olursa olsun'], ['Max(*, *)', 'tam iki parametreli Max'], ['>> If(...)', 'içinde herhangi bir derinlikte If'],
      ['>>{2,} If(...)', 'en az iki fonksiyon düzeyi içeride; >>{1,3} birle üç arası'], ['!If(...)', 'If dışında bir değer'], ['(A | B)', 'biri ya da öteki'],
    ],
  },
  {
    ad: 'Fonksiyonlar', l: [
      ['(Sum|Avg)(...)', 'Sum ya da Avg'], ['[Range*](...)', 'adı Range ile başlayanlar'], ['*(...)', 'herhangi bir fonksiyon'], ['Match(...){parametre>4}', 'dörtten çok parametreli Match'], ['If(...){kat>=3}', 'en az üç kat iç içe If'],
      ['Count(distinct *)', 'distinct yazılmış; yazılmamış olan için !distinct'],
    ],
  },
  {
    ad: 'Değerler', l: [
      ['#sayı, #metin, #alan', 'türüne göre'], ['#sayı{>5}', "5'ten büyük sabit; aralık için #sayı{>=2, <=5}"], ["[Tarih*], 'iptal*'", 'yıldızlı alan adı ve metin'], ['#değişken, $(vKur*)', 'değişkenden gelen değer'],
      ['#dse, $(=Max(...))', '$(=…) açılımı, içindekiyle'], ['#koşul, #işlem', 'karşılaştırma ve dört işlem'], ['?x', 'iki yerde aynı parça: If(?x:Sum(...) ~ *, ?x, ...)'], ['~', 'herhangi bir karşılaştırma işareti'],
    ],
  },
  {
    ad: 'Set analysis', l: [
      ['Sum({...} ...)', "set'i olan Sum; olmayan için !{...}"], ['{<Yil=...>}', 'Yil koşulu olan set, başka koşullar da olabilir'], ['{<Yil=#kaldır>}', 'Yil seçimini kaldıran set'], ['{<Yil-={2025}>}', 'işleci ve değeri belli koşul'],
      ['#arama, #joker, #aralık, #hesaplama', 'set değeri arama ise: {<Ad={#joker}>}'], ['{<Ay=P(...)>}', 'P() ya da E() ile'], ['{1<...>}', 'bütün veride'], ['{>> Max(...)}', "set'in içinde herhangi bir yerde"],
    ],
  },
  {
    ad: 'Birleştirme', l: [
      ['VE, VEYA, DEĞİL', 'büyük harfle; aynı ifade için geçerlidir'], ['yer:Ölçü app:Satış* kural:B3', `yerine göre: ${YER_ADLARI.join(', ')}; boşluk varsa app:"Satış Panosu"`],
    ],
  },
];

// ---------- ifadede parçaya tıklama ----------
/** Tıklanan yeri saran fonksiyon çağrıları, içten dışa. Yazıya bakılır: $(=…) ve set içindeki aramalar da parçadır, tek tırnaklı metin ve köşeli alan adı değildir */
export function saranlar(metin: string, konum: number): [bas: number, son: number][] {
  const out: [number, number][] = [];
  const acik: number[] = [];
  for (let i = 0; i < metin.length; i++) {
    const c = metin[i];
    if (c === "'" || c === '[') {
      const k = metin.indexOf(c === '[' ? ']' : c, i + 1);
      if (k > 0) i = k;
    } else if (c === '(') {
      const ad = /[\p{L}_][\p{L}\p{N}_#]*\s*$/u.exec(metin.slice(Math.max(0, i - 60), i));
      acik.push(ad && !/^(and|or|not|xor|like)\s*$/i.test(ad[0]) ? i - ad[0].length : -1);
    } else if (c === ')') {
      const b = acik.pop();
      if (b !== undefined && b >= 0 && b <= konum && konum <= i) out.push([b, i + 1]);
    }
  }
  return out;
}
