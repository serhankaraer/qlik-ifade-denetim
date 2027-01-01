import { cocuklar, fnMi, icerir, kes, sabitMi, toplamMi } from '../ifade/agac';
import type { Alan, Dugum, Fn } from '../ifade/ayristir';
import * as F from '../ifade/fonksiyonlar';
import { metinYaz } from '../ifade/yaz';
import type { Oneri } from '../tipler';
import { aralikAdi, baslangicAdi, dogumAdi, oranAdi, saatAdi, siraAdi, sonuAdi, stokAdi, tarihAdi, tutarAdi, zamanAdi } from './alan-adi';
import type { ModelGrafi } from './model';

/**
 * K kuralları: parametresi hata vermeden yanlış çalışan fonksiyonlar. Kaynak: https://claude.ai/artifact/BPX3KBTxT7UGASesWbAyic
 * Yanlışlığı yazımdan kesin anlaşılmayan durum yazılmaz. K7 (toplamda -1) H8 ile, K10 ve K16'nın set ve değişken tarafı denetle.ts'tedir.
 */
type Yer = { s: number; e: number };
type Degisim = Yer & { yeni: string };
type Iki = Extract<Dugum, { k: 'iki' }>;
export interface Arac {
  model?: ModelGrafi;
  boyutta: boolean;
  /** nesnenin satırlarında çalışan ifade: Above, Column ve ValueList burada anlamlıdır */
  satirda: boolean;
  boyutlar(): Set<string>;
  listeler(): string[][];
  /** nesnedeki ölçü sayısı */
  olcu(): number;
  stok(): boolean;
  /** toplam dışındaki alanlar */
  alanlar(d: Dugum): Alan[];
  /** toplamların içindekiler de */
  hepsi(d: Dugum): Alan[];
  degiskenden(d: Yer): boolean;
  duz(d: Dugum): string;
  kaynak(d: Dugum): string;
  degistir(d: Yer, l: Degisim[]): string;
  /** fonksiyonun yalnız adını değiştirir */
  adi(d: Fn, yeni: string): Degisim;
  bulgu(kural: string, d: Yer, aciklama: string, ek: { oneri?: string; oneriler?: Oneri[]; oneriYok?: string }): void;
}

const k = (x: string) => new Set(x.split(' '));
/** Doğru için -1 döndüren dönem fonksiyonları */
export const DOGRU_EKSI = k('inyear inyeartodate inquarter inquartertodate inmonth inmonthtodate inmonths inmonthstodate inweek inweektodate inlunarweek inlunarweektodate inday indaytotime yeartodate');
/** Günün değil, dönemin son anını (23:59:59) verenler */
const SON_AN = k('yearend quarterend monthend monthsend weekend lunarweekend dayend');
const BUGUN = k('today now reloadtime');
const SAYI_ISTEYEN = k('num# money# interval# sum avg min max median rangesum rangeavg rangemax rangemin round floor ceil');

const oneri = (metin: string, uyari?: string, niyet?: string): Oneri => ({ niyet, parcalar: [{ metin }], uyari });
const bosMu = (x?: Dugum) => !x || x.k === 'bos' || fnMi(x, 'null');
/** sayı sabiti; -1 de */
const sayi = (x?: Dugum): number | undefined => (x?.k === 'sayi' ? x.v : x?.k === 'tek' && x.op === '-' && x.x.k === 'sayi' ? -x.x.v : undefined);
/** Yalnız görüntüyü değiştiren fonksiyonların içi */
const soyun = (x: Dugum): Dugum => (x.k === 'fn' && ['date', 'num', 'timestamp'].includes(x.ad) && x.a[0] ? soyun(x.a[0]) : x);
/** Max(Tarih) → Tarih */
const tekAlan = (x: Dugum): Alan | undefined => (x.k === 'alan' ? x : x.k === 'fn' && ['only', 'max', 'min'].includes(x.ad) && x.a.length === 1 ? tekAlan(x.a[0]) : undefined);
export const yildizli = (v: string) => /^\*+[\p{L}\p{N}]|[\p{L}\p{N}]\*+$/u.test(v.trim());
export const stokMu = (adlar: string[]) => adlar.some(stokAdi);
/** Değerlerinin hepsi sabitse listesi */
export const sabitDegerler = (d: Fn): string[] | undefined => {
  const l = d.a.map((x) => (x.k === 'metin' ? x.v : sayi(x) !== undefined ? String(sayi(x)) : undefined));
  return l.length && l.every((x) => x !== undefined && !x.includes('\uE000')) ? (l as string[]) : undefined;
};
/** Date(AddMonths(Max(Tarih),-1)): ayın aynı gününe geri gider. Üçüncü parametre 1 ise ay sonuna göre sayar, sorun yoktur */
export function ayGeri(d: Dugum): { x: Fn; tarih: Dugum; ay: number } | undefined {
  let x = soyun(d);
  if (fnMi(x, 'floor') && x.a[0]) x = soyun(x.a[0]);
  const ay = fnMi(x, 'addmonths') ? sayi(x.a[1]) : undefined;
  if (!fnMi(x, 'addmonths') || ay === undefined || ay >= 0 || !x.a[0] || (x.a[2] && sayi(x.a[2]) !== 0)) return undefined;
  if (icerir(x.a[0], (y) => y.k === 'fn' && /(start|name)$/.test(y.ad))) return undefined;
  return { x, tarih: x.a[0], ay: -ay };
}

/** Sonucu sayı olarak kullanılan PurgeChar: '1.250 TL' → 1.250 doğru çalışır */
const sayiyaDonen = new WeakSet<Dugum>();
/** Range içindeki Above(x,0) pencerenin parçası olabilir */
const pencerede = new WeakSet<Dugum>();

export function parametreKurallari(d: Fn | Iki, a: Arac): void {
  if (d.k === 'iki') {
    if ('+-*/'.includes(d.op)) isaretle(d, sayiyaDonen, 'purgechar');
    if (d.op === '=' || d.op === '<>') esitlik(d, a);
    return;
  }
  if (SAYI_ISTEYEN.has(d.ad)) isaretle(d, sayiyaDonen, 'purgechar');
  if (F.RANGE.has(d.ad)) d.a.forEach((x) => pencerede.add(x));
  if (d.ad === 'count' || d.ad === 'numericcount') sifirSayan(d, a);
  else if (d.ad === 'max' || d.ad === 'min') ikinciDeger(d, a);
  else if (d.ad === 'alt') metinAlt(d, a);
  else if (d.ad === 'match' || d.ad === 'mixmatch') eslesme(d, a);
  else if (['round', 'ceil', 'floor'].includes(d.ad)) basamak(d, a);
  else if (d.ad === 'age' || DOGRU_EKSI.has(d.ad)) tarihSirasi(d, a);
  else if (d.ad === 'pick') gunSecme(d, a);
  else if (d.ad === 'purgechar' || d.ad === 'keepchar') sozcukSilme(d, a);
  else if (a.satirda) satirKurallari(d, a);
}
function isaretle(d: Dugum, w: WeakSet<Dugum>, ad: string) {
  for (const x of cocuklar(d)) {
    if (x.k === 'iki' && x.op === '&') continue;
    if (fnMi(x, ad)) w.add(x);
    else isaretle(x, w, ad);
  }
}

/** K1: Count(If(Durum='Açık',1,0)) */
function sifirSayan(d: Fn, a: Arac) {
  const kok = d.a[0];
  if (!kok || !fnMi(kok, 'if') || !kok.a[0] || !a.alanlar(kok.a[0]).length) return;
  const yaprak: { x?: Dugum; once?: Dugum; son: boolean }[] = [];
  const gez = (f: Fn) =>
    [1, 2].forEach((n) => {
      const x = f.a[n];
      if (x && fnMi(x, 'if')) gez(x);
      else yaprak.push({ x, once: f.a[n - 1], son: n === 2 });
    });
  gez(kok);
  const dolu = yaprak.filter((y) => !bosMu(y.x));
  const sayilir = (x: Dugum) => (d.ad === 'count' ? sabitMi(x) : sayi(x) !== undefined);
  const hic = dolu.filter((y) => sayi(y.x) === 0 || (d.ad === 'count' && y.x!.k === 'metin' && !y.x!.v.trim()));
  const oteki = dolu.filter((y) => !hic.includes(y));
  const hepsiSabit = !d.distinct && dolu.length === yaprak.length && dolu.every((y) => sayilir(y.x!));
  if (!(hic.length && oteki.length && (!d.distinct || oteki.some((y) => a.alanlar(y.x!).length))) && !hepsiSabit) return;
  const sifir = hic.length ? a.kaynak(hic[0].x!) : undefined;
  const aciklama = d.distinct
    ? `${d.ozgunAd} boş olmayan her değeri sayar; koşula uymayan kayıtların ${sifir} değeri de ayrı bir değer sayılır, sonuç bir fazla çıkar.`
    : `${d.ozgunAd} değerin ne olduğuna değil dolu olmasına bakar${sifir ? `; ${sifir} da sayılır` : ''}. Koşula uymayan kayıtlar da sayıya girer.`;
  if (!d.distinct && dolu.length === yaprak.length && dolu.every((y) => [0, 1].includes(sayi(y.x) ?? -1)) && hic.length)
    return a.bulgu('K1', d, aciklama, { oneriler: [oneri(a.degistir(d, [a.adi(d, 'Sum')]), 'Rakam düşer: yalnız koşula uyan kayıtlar sayılır.')] });
  if (!hic.length) return a.bulgu('K1', d, aciklama, { oneriYok: 'Hangi sonucun sayılacağı ifadeden anlaşılmıyor. Sayılmayacak dalı boş bırak: Count(If(koşul, 1)).' });
  const l = hic.map((y) => (y.son ? { s: y.once!.e, e: y.x!.e, yeni: '' } : { s: y.x!.s, e: y.x!.e, yeni: 'Null()' }));
  a.bulgu('K1', d, aciklama, { oneriler: [oneri(a.degistir(d, l), 'Rakam düşer: yalnız koşula uyan kayıtlar sayılır.')] });
}

/** K2: Max(Tutar,0), Max(Tutar,Limit) */
function ikinciDeger(d: Fn, a: Arac) {
  const [x, p] = d.a;
  if (!x || !p || p.k === 'bos') return;
  const buyuk = d.ad === 'max';
  const range = buyuk ? 'RangeMax' : 'RangeMin';
  const sade = a.duz({ ...d, a: [x] });
  const ne = `${d.ozgunAd} içinde ikinci parametre karşılaştırılacak değer değil, sıradır: 2 yazılırsa ikinci en ${buyuk ? 'büyük' : 'küçük'} değer gelir`;
  const n = sayi(p);
  if (n !== undefined) {
    if (n >= 1 && Number.isInteger(n)) return;
    return a.bulgu('K2', d, `${ne}; ${a.kaynak(p)} diye bir sıra yok.`, { oneriler: [oneri(`${range}(${sade}, ${a.kaynak(p)})`, `Varsayım: sonuç ${a.kaynak(p)} değerinden ${buyuk ? 'küçük' : 'büyük'} olmayacak.`)] });
  }
  if (icerir(p, toplamMi)) {
    if (icerir(x, toplamMi) && !d.kume && !d.total) a.bulgu('K2', d, `${ne}. İki hesaplamanın ${buyuk ? 'büyüğünü' : 'küçüğünü'} ${range} verir.`, { oneriler: [oneri(`${range}(${a.duz(x)}, ${a.duz(p)})`)] });
    return;
  }
  const alanlar = a.alanlar(p);
  // Max(total Tutar, Sira): satırdaki sıra numarası parametre olarak bilerek verilir
  if (!alanlar.length || alanlar.some((y) => siraAdi(y.ad) || a.boyutlar().has(y.ad))) return;
  a.bulgu('K2', d, `${ne}. ${kes(a.kaynak(p), 40)} sıra numarası gibi okunuyor.`, {
    oneriler: [
      oneri(a.duz({ ...d, a: [{ k: 'fn', ad: range.toLowerCase(), ozgunAd: range, a: [x, p], s: x.s, e: p.e }] }), undefined, `Her kayıtta ${buyuk ? 'büyük' : 'küçük'} olan alınıp sonra en ${buyuk ? 'büyüğüne' : 'küçüğüne'} bakılacaksa`),
      oneri(`${range}(${sade}, ${a.duz({ ...d, a: [p] })})`, undefined, `İki alanın en ${buyuk ? 'büyük' : 'küçük'} değerleri karşılaştırılacaksa`),
    ],
  });
}

/** K3: Alt(MusteriAdi,'Yok'). Yalnız modelin sayısal olmadığını söylediği alanda */
function metinAlt(d: Fn, a: Arac) {
  const metinAlan = (x: Dugum): boolean => {
    if (x.k === 'fn' && ['only', 'maxstring', 'minstring', 'concat'].includes(x.ad) && x.a[0]) return metinAlan(x.a[0]);
    return x.k === 'alan' && a.model?.sayisal(x.ad) === false && !['tarih', 'zaman'].includes(a.model.tarihTuru(x.ad) ?? '');
  };
  // Alt(Kod, 0) sayı olmayanı 0 yapmak için bilerek yazılır; yedeği de metin olan yazım ise ad ve açıklama içindir
  const metin = (x: Dugum) => metinAlan(x) || (x.k === 'metin' && !x.v.includes('\uE000') && (!x.v.trim() || !Number.isFinite(Number(x.v.replace(',', '.')))));
  const n = d.a.findIndex(metinAlan);
  if (n < 0 || !d.a.slice(n + 1).some(metin)) return;
  a.bulgu('K3', d, `${d.ozgunAd} ilk sayısal değeri arar. ${kes(a.kaynak(d.a[n]), 40)} metin olduğu için atlanır, sonuç hep sondaki değer olur.`, {
    oneriler: [oneri(a.degistir(d, [a.adi(d, 'Coalesce')]), 'Coalesce boş (null) olmayan ilk değeri alır; boş metin dolu sayılır.')],
  });
}

const haftaGunu = (x?: Dugum): Fn | undefined => {
  const y = x && soyun(x);
  return y && fnMi(y, 'weekday') ? y : undefined;
};

/** K4: Match(Kod,'A*') · K11: Match(WeekDay(T),1,…,7) */
function eslesme(d: Fn, a: Arac) {
  const [x, ...l] = d.a;
  const y = l.find((m) => m.k === 'metin' && !m.v.includes('\uE000') && yildizli(m.v));
  if (y)
    a.bulgu('K4', d, `${d.ozgunAd} içinde * joker değildir; ${kes(a.kaynak(y), 40)} yıldızıyla birlikte aranır ve bulunmaz.`, {
      oneriler: [oneri(a.degistir(d, [a.adi(d, 'WildMatch')]), d.ad === 'match' ? 'WildMatch büyük ve küçük harfi ayırmaz, Match ayırır.' : undefined)],
    });
  if (haftaGunu(x) && l.some((m) => sayi(m) === 7))
    a.bulgu('K11', d, 'WeekDay 0 ile 6 arasında değer verir; 7 hiç gelmez, haftanın ilk günü de 0’dır.', { oneriler: [oneri(a.degistir(d, [{ s: x.e, e: x.e, yeni: '+1' }]), GUN)] });
}
const GUN = 'Varsayım: 1 haftanın ilk günüdür. İlk gün app’in FirstWeekDay ayarına göre değişir.';

/** K11: Pick(WeekDay(T),'Pzt','Sal',…) */
function gunSecme(d: Fn, a: Arac) {
  const x = d.a[0];
  if (!haftaGunu(x)) return;
  a.bulgu('K11', d, 'WeekDay 0’dan başlar, Pick 1’den. Haftanın ilk günü boş kalır, öteki günler bir önceki günün değerini alır.', { oneriler: [oneri(a.degistir(d, [{ s: x.e, e: x.e, yeni: '+1' }]), GUN)] });
}

/** K5: Round(X,2). 5, 10, 100 gibi adımlar bilerek yazılır; saat, gün ve yaş 2'li, 3'lü aralığa bölünebilir */
function basamak(d: Fn, a: Arac) {
  const [x, p] = d.a;
  const n = sayi(p);
  if (!x || d.a.length !== 2 || n === undefined || ![2, 3, 4].includes(n) || a.boyutta) return;
  if (icerir(x, (y) => (y.k === 'fn' && (F.TARIH.has(y.ad) || ['rowno', 'rank', 'floor', 'ceil', 'networkdays'].includes(y.ad))) || (y.k === 'alan' && (zamanAdi(y.ad) || saatAdi(y.ad) || aralikAdi(y.ad))))) return;
  const adim = (1 / 10 ** n).toFixed(n);
  a.bulgu('K5', d, `${d.ozgunAd} içinde ikinci parametre basamak sayısı değil adımdır; sonuç ${n} basamağa değil, ${n}’${n === 2 ? 'nin' : 'ün'} katına yuvarlanır.`, {
    oneriler: [oneri(a.degistir(d, [{ s: p.s, e: p.e, yeni: adim }]), `Varsayım: ${n} ondalık basamak isteniyor.`)],
  });
}

/** K6, K9, K10, K11 */
function esitlik(d: Iki, a: Arac) {
  for (const [x, y] of [[d.l, d.r], [d.r, d.l]]) {
    if (bicimEsitligi(d, x, y, a) || donemSonu(d, x, y, a)) return;
    if (haftaGunu(x) && sayi(y) === 7) return a.bulgu('K11', d, 'WeekDay 0 ile 6 arasında değer verir, 7 hiç gelmez.', { oneriler: [oneri(a.degistir(d, [{ s: y.s, e: y.e, yeni: '6' }]), 'Varsayım: haftanın son günü isteniyor; hafta pazartesi başlıyorsa pazar 6’dır.')] });
    const g = ayGeri(x);
    if (g && tarihli(tekAlan(soyun(y)), a) && a.stok())
      return a.bulgu('K10', d, `${kes(a.kaynak(g.x))} ayın aynı gününe gider: 30 Haziran’dan 30 Mayıs’a. Bir önceki ayın son günü 31 Mayıs ise bakiyesi alınmaz.`, {
        oneriler: [oneri(a.degistir(d, [{ s: x.s, e: x.e, yeni: `Floor(MonthEnd(${a.duz(g.tarih)}, -${g.ay}))` }]), 'Varsayım: istenen, önceki ayın son günü. Ay ortasındaki bir gün geçen ayın aynı günüyle karşılaştırılıyorsa bugünkü yazım doğrudur.')],
      });
  }
}
const tarihli = (x: Alan | undefined, a: Arac): boolean => !!x && (a.model?.tarihTuru(x.ad) === 'tarih' || (a.model?.tarihTuru(x.ad) === undefined && tarihAdi(x.ad)));
const saatli = (x: Alan, a: Arac): boolean => a.model?.tarihTuru(x.ad) === 'zaman' || (a.model?.tarihTuru(x.ad) === undefined && saatAdi(x.ad) && tarihAdi(x.ad));

/** K6: Date(Zaman)=Today(), Num(Kar/Ciro,'0%')=0.5 */
function bicimEsitligi(d: Iki, x: Dugum, y: Dugum, a: Arac): boolean {
  if (x.k !== 'fn' || (x.ad !== 'date' && x.ad !== 'num') || !x.a[0]) return false;
  const ic = x.a[0];
  const simdi = ic.k === 'fn' && (ic.ad === 'now' || ic.ad === 'reloadtime') ? ic : undefined;
  const alan = tekAlan(ic);
  const baska = soyun(y);
  if (simdi || (alan && saatli(alan, a))) {
    // iki yanı da saatli ya da metin olan eşitliğin niyeti bilinmez
    if (y.k === 'metin' || a.alanlar(baska).some((z) => saatli(z, a)) || (tekAlan(baska) && saatli(tekAlan(baska)!, a))) return false;
    if (simdi && !tarihli(tekAlan(baska), a)) return false;
    const l: Degisim[] = [{ s: x.s, e: x.e, yeni: simdi?.ad === 'now' ? 'Today()' : `Floor(${a.duz(ic)})` }];
    if (baska.k === 'fn' && baska.ad === 'now') l.push({ s: y.s, e: y.e, yeni: 'Today()' });
    else if (baska.k === 'fn' && baska.ad === 'reloadtime') l.push({ s: y.s, e: y.e, yeni: 'Floor(ReloadTime())' });
    a.bulgu('K6', d, `${x.ozgunAd} yalnız görüntüyü değiştirir; ${kes(a.kaynak(ic), 40)} içindeki saat altta durur, gün ile ${d.op === '=' ? 'eşitlik tutmaz' : 'hep farklı çıkar'}.`, { oneriler: [oneri(a.degistir(d, l))] });
    return true;
  }
  const desen = x.a[1];
  const n = sayi(y);
  if (x.ad !== 'num' || desen?.k !== 'metin' || !desen.v.trim() || desen.v.includes('\uE000') || !n) return false;
  const oran = icerir(ic, (z) => (z.k === 'iki' && z.op === '/') || fnMi(z, 'avg') || (z.k === 'alan' && oranAdi(z.ad)));
  if (!oran || icerir(ic, (z) => z.k === 'fn' && ['round', 'floor', 'ceil'].includes(z.ad))) return false;
  const ondalik = /[.,]([0#]+)[^0#.,]*$/.exec(desen.v.replace(/#[.,]##0/, '0'))?.[1].length ?? 0;
  const basamak = ondalik + (desen.v.includes('%') ? 2 : 0);
  a.bulgu('K6', d, `${x.ozgunAd} yalnız görüntüyü değiştirir; ${desen.v} biçiminde aynı görünen değerler altta farklıdır, eşitlik tutmaz.`, { oneriler: [oneri(a.degistir(d, [{ s: x.s, e: x.e, yeni: `Round(${a.duz(ic)}, ${basamak ? (1 / 10 ** basamak).toFixed(basamak) : 1})` }]))] });
  return true;
}

/** K9: Tarih=MonthEnd(Tarih). Adı dönem sonu olan alan MonthEnd ile üretilmiş olabilir */
function donemSonu(d: Iki, x: Dugum, y: Dugum, a: Arac): boolean {
  const son = soyun(x);
  const t = soyun(y);
  if (son.k !== 'fn' || !SON_AN.has(son.ad) || icerir(t, (z) => z.k === 'fn' && SON_AN.has(z.ad))) return false;
  const alan = tekAlan(t);
  if (!(alan ? tarihli(alan, a) && !sonuAdi(alan.ad) : t.k === 'fn' && ['today', 'floor', 'makedate'].includes(t.ad))) return false;
  a.bulgu('K9', d, `${son.ozgunAd} dönemin son gününün 23:59:59 anını verir; saati olmayan ${kes(a.kaynak(t), 40)} buna hiç eşit olmaz.`, { oneriler: [oneri(a.degistir(d, [{ s: x.s, e: x.e, yeni: `Floor(${a.duz(son)})` }]))] });
  return true;
}

/** K8: Age(DogumTarihi,Today()), InYearToDate(Today(),Tarih,0) */
function tarihSirasi(d: Fn, a: Arac) {
  const n = d.ad.startsWith('inmonths') ? 1 : 0;
  const [x, y, kayma] = d.a.slice(n);
  if (!x || !y || x.k === 'bos' || y.k === 'bos') return;
  const bugun = (z: Dugum) => !a.alanlar(z).length && icerir(z, (q) => q.k === 'fn' && BUGUN.has(q.ad));
  let neden: string;
  if (d.ad === 'age') {
    const [p, q] = [tekAlan(soyun(x)), tekAlan(soyun(y))];
    if (!p || (q && baslangicAdi(q.ad)) || !(dogumAdi(p.ad) ? q || bugun(y) : baslangicAdi(p.ad) && bugun(y))) return;
    neden = `önce bakılan gün, sonra ${p.ad} yazılır`;
  } else {
    if (d.ad === 'yeartodate' || !bugun(x) || !a.alanlar(y).length) return;
    // InYear(Today(),Tarih,0) ile InYear(Tarih,Today(),0) aynı sonucu verir; fark "bugüne kadar" ve kaydırılmış dönemde çıkar
    if (!/to(date|time)$/.test(d.ad) && (!kayma || sayi(kayma) === 0 || sayi(kayma) === undefined)) return;
    neden = `önce kaydın tarihi (${kes(a.kaynak(y), 30)}), sonra dönemi belirleyen gün yazılır`;
  }
  a.bulgu('K8', d, `${d.ozgunAd} içinde tarihlerin sırası ters: ${neden}.`, { oneriler: [oneri(a.degistir(d, [{ s: x.s, e: x.e, yeni: a.kaynak(y) }, { s: y.s, e: y.e, yeni: a.kaynak(x) }]))] });
}

/** K12: PurgeChar(Ad,'TL'). Rakam, noktalama, alfabe ya da iki harf boyuyla yazılmış harf listesi bilerek verilmiştir */
function sozcukSilme(d: Fn, a: Arac) {
  const [x, p] = d.a;
  if (!x || p?.k !== 'metin' || sayiyaDonen.has(d) || a.hepsi(x).some((y) => tutarAdi(y.ad))) return;
  const v = p.v.trim();
  if (!/^\p{L}{2,9}$/u.test(v)) return;
  const harf = [...v.toLocaleLowerCase('tr')];
  const ikiBoy = new Set(v).size > new Set(harf).size;
  const ardisik = harf.every((c, n) => !n || c.codePointAt(0)! - harf[n - 1].codePointAt(0)! === 1);
  if (ikiBoy || ardisik || harf.every((c) => 'aeıioöuü'.includes(c))) return;
  const sil = d.ad === 'purgechar';
  a.bulgu('K12', d, `${d.ozgunAd} sözcüğe değil harflere bakar: ${metinYaz(v)} sözcüğünü değil, metindeki bütün ${[...new Set(v)].join(', ')} harflerini ${sil ? 'siler' : 'bırakır, ötekileri siler'}.`, {
    oneriler: [sil ? oneri(`Replace(${a.duz(x)}, ${metinYaz(v)}, '')`) : oneri(`If(Index(${a.duz(x)}, ${metinYaz(v)})>0, ${metinYaz(v)})`, undefined, `Metinde ${v} geçip geçmediği aranıyorsa`)],
  });
}

/** K13, K14, K15 */
function satirKurallari(d: Fn, a: Arac) {
  if (['above', 'below', 'before', 'after'].includes(d.ad) && d.a.length === 2 && sayi(d.a[1]) === 0 && !pencerede.has(d) && !a.degiskenden(d.a[1]))
    a.bulgu('K13', d, `${d.ozgunAd} içinde 0, satırın kendisidir; ${['below', 'after'].includes(d.ad) ? 'sonraki' : 'önceki'} değer değil aynı değer gelir.`, { oneriler: [oneri(a.duz({ ...d, a: [d.a[0]] }), 'Rakam değişir: komşu satırın ya da kolonun değeri gelir.')] });
  if (d.ad === 'column') {
    const [n, say] = [sayi(d.a[0]), a.olcu()];
    if (n !== undefined && say && (n > say || n < 1)) a.bulgu('K14', d, `Nesnede ${say} ölçü var, ${n}. ölçü yok; sonuç boş gelir. Column yalnız ölçüleri sayar, boyutları saymaz.`, { oneriYok: `Hangi ölçünün istendiği ifadeden anlaşılmıyor. Boyutları saymadan ölçünün sırasını yaz (1 ile ${say} arası).` });
  }
  if (d.ad === 'valuelist' && !a.boyutta) {
    const l = sabitDegerler(d);
    const boyut = a.listeler();
    const sirali = (x: string[]) => [...x].sort().join('\u0000');
    // sıranın da aynı olması gerekip gerekmediği belgede yazmıyor; yalnız değerler karşılaştırılır
    if (!l || !boyut.length || boyut.some((b) => sirali(b) === sirali(l))) return;
    const fark = boyut.length === 1 ? [...boyut[0].filter((v) => !l.includes(v)), ...l.filter((v) => !boyut[0].includes(v))] : [];
    a.bulgu('K15', d, `ValueList değerleri boyuttaki listeyle aynı değil${fark.length ? ` (fark: ${fark.map(metinYaz).join(', ')})` : ''}; ölçü, boyutun satırıyla eşleşmez.`, {

      ...(boyut.length === 1 ? { oneriler: [oneri(`ValueList(${boyut[0].map((v) => (/^-?\d+(\.\d+)?$/.test(v) ? v : metinYaz(v))).join(', ')})`, 'Varsayım: doğru liste boyuttakidir. Liste bir If ya da Pick seçiyorsa onların değerlerini de denetle.')] } : { oneriYok: 'Boyutlarda birden çok ValueList var; hangisinin istendiği ifadeden anlaşılmıyor.' }),
    });
  }
}
