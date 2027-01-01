import type { HamBoyut, HamIfade, HamNesne, HamYerImi, Yer, YerImiSecimi } from '../tipler';

/** GetFullPropertyTree çıktısı */
export interface NesneAgaci {
  qProperty: any;
  qChildren?: NesneAgaci[];
}
export interface Kutuphane {
  olcu: Map<string, { ad: string; ifade: string; bicim?: string }>;
  boyut: Map<string, { ad: string; alanlar: string[] }>;
}

/** Nesnenin kullanmadığı eski kopyalar ve anlık görüntüler */
const ATLA = new Set(['qLayoutExclude', 'qUndoExclude', 'snapshotData', 'qChildListDef', 'qMetaDef', 'qInfo']);
const KOSUL = /show.*condition|condition.*show|^qShowCondition$|^condition$/i;
/** Düz metin olarak tutulan ifade alanları (renk, referans çizgisi...) */
const DUZ_IFADE = /^(colorExpression|labelExpression|refLineExpr|expression)$/;

const metin = (x: any): string => (typeof x === 'string' ? x : typeof x?.qv === 'string' ? x.qv : typeof x?.qExpr === 'string' ? x.qExpr : typeof x?.qStringExpression?.qExpr === 'string' ? x.qStringExpression.qExpr : typeof x?.qStringExpression === 'string' ? x.qStringExpression : typeof x?.qValueExpression?.qExpr === 'string' ? x.qValueExpression.qExpr : '');
/** Otomatik biçimde (qType U) desen kullanılmaz */
export const bicimOku = (f: any): string | undefined => (f?.qFmt && f.qType !== 'U' ? String(f.qFmt) : undefined);
const etiketli = (x: string) => (x.trimStart().startsWith('=') ? x : undefined);

/** Başlık türü özellikler: içindeki metin alan adı olsa da alanı kullanmaz */
const YAZI = /title|label|footnote|description|^(qType|qId|qName|visualization|version|name|type)$/i;

/** Ağaçta tek başına yazılmış kısa metinler; modeldeki alan adlarıyla karşılaştırmak için (kullanılmayan alan kuralı) */
export function gecenMetinler(a: NesneAgaci, k: Kutuphane, out: Set<string>) {
  const gez = (x: any, anahtar: string) => {
    if (typeof x === 'string') {
      const m = x.trim();
      if (m && m.length <= 128 && !m.startsWith('=') && !YAZI.test(anahtar)) out.add(m.replace(/^\[(.*)\]$/, '$1'));
    } else if (Array.isArray(x)) x.forEach((y) => gez(y, anahtar));
    else if (x && typeof x === 'object') for (const [b, y] of Object.entries(x)) if (!ATLA.has(b)) gez(y, b);
    // ana boyuttan gelen liste kutusu
    if (x?.qLibraryId) for (const f of k.boyut.get(x.qLibraryId)?.alanlar ?? []) if (!f.trim().startsWith('=')) out.add(f.trim().replace(/^\[(.*)\]$/, '$1'));
  };
  gez(a.qProperty, '');
  (a.qChildren ?? []).forEach((c) => gecenMetinler(c, k, out));
}

/** Bir sayfanın (ya da ana görselleştirmenin) ağacındaki bütün nesneleri ve ifadelerini çıkarır */
export function nesneleriCikar(agac: NesneAgaci, sayfa: Pick<HamNesne, 'sayfaId' | 'sayfa' | 'grup'>, k: Kutuphane): HamNesne[] {
  const out: HamNesne[] = [];
  const gez = (a: NesneAgaci) => {
    const n = nesne(a.qProperty ?? {}, sayfa, k);
    if (n.ifadeler.length || n.hiperkup) out.push(n);
    (a.qChildren ?? []).forEach(gez);
  };
  gez(agac);
  return out;
}

/** Yer imi yerleşimi (qBookmark.qStateData) → seçimler. Seçili değerler alınmaz. */
export function yerImiCevir(id: string, meta: any, b: any): HamYerImi {
  const secimler = (b?.qStateData ?? []).flatMap((s: any) =>
    (s.qFieldItems ?? []).map((f: any): YerImiSecimi => ({
      durum: s.qStateName && s.qStateName !== '$' ? String(s.qStateName) : undefined,
      alan: String(f.qDef?.qName ?? ''),
      sayi: Number(f.qValuesCount) || f.qValues?.length || undefined,
      arama: String(f.qSelectInfo?.qTextSearch ?? '').trim() || undefined,
    })),
  );
  return { id, ad: String(meta?.title || meta?.qName || 'Adsız yer imi'), aciklama: meta?.description || undefined, secimler: secimler.filter((x: YerImiSecimi) => x.alan) };
}

function nesne(p: any, sayfa: Pick<HamNesne, 'sayfaId' | 'sayfa' | 'grup'>, k: Kutuphane): HamNesne {
  const tip = String(p.visualization || p.qInfo?.qType || 'nesne');
  const ifadeler: HamIfade[] = [];
  const boyutlar: HamBoyut[] = [];
  let hiperkup = false;
  let hesaplamaKosulu = false;
  let kolon = 0;
  let konum: string | undefined;
  const ekle = (yer: Yer, m: string, ek: Partial<HamIfade> = {}) => {
    if (m.trim()) ifadeler.push({ yer, metin: m, konum, ...ek });
  };
  /** yalnız = ile başlayan metin ifadedir */
  const metinEkle = (yer: Yer, m: string) => etiketli(m) && ekle(yer, m);

  const siralama = (s: any) => {
    for (const x of Array.isArray(s) ? s : s ? [s] : []) ekle('Sıralama', metin(x?.qExpression));
  };
  const oznitelik = (x: any) => {
    for (const a of x?.qAttributeExpressions ?? []) ekle('Renk/öznitelik', metin(a?.qExpression) || metin(a));
    for (const a of x?.qAttributeDimensions ?? []) metinEkle('Renk/öznitelik', metin(a?.qDef));
  };
  const boyut = (d: any, sira: number, listede = false) => {
    const kut = d?.qLibraryId ? k.boyut.get(d.qLibraryId) : undefined;
    const alanlar: string[] = (kut?.alanlar ?? d?.qDef?.qFieldDefs ?? []).map(String).filter((x: string) => x.trim());
    const etiket = kut?.ad ?? (String(d?.qDef?.qLabel || d?.qDef?.qFieldLabels?.[0] || '').trim() || undefined);
    konum = `${listede ? 'Liste alanı' : `Boyut ${sira}`}: ${etiket ?? alanlar[0] ?? ''}`;
    if (alanlar.length && !listede) boyutlar.push({ etiket, alanlar, kutuphane: kut?.ad, bosGizli: d?.qNullSuppression === true || undefined });
    // nesnenin = ile başlamayan değişkenli boyutunu denetim ekler; liste kutusununki yalnız burada bilinir
    for (const a of alanlar) if (etiketli(a) || (listede && a.includes('$('))) ekle('Boyut', a, { etiket, kutuphane: kut?.ad });
    siralama(d?.qDef?.qSortCriterias);
    oznitelik(d);
    ekle('Gösterme koşulu', metin(d?.qCalcCondition?.qCond) || metin(d?.qCalcCond));
    const t = d?.qOtherTotalSpec;
    if (t?.qOtherMode && t.qOtherMode !== 'OTHER_OFF') for (const x of [t.qOtherCounted, t.qOtherLimit]) metinEkle('Sınırlama', metin(x));
  };
  const olcu = (m: any, sira: number) => {
    const kut = m?.qLibraryId ? k.olcu.get(m.qLibraryId) : undefined;
    const ifade = kut?.ifade ?? metin(m?.qDef?.qDef);
    const etiket = kut?.ad ?? (String(m?.qDef?.qLabel || '').trim() || undefined);
    konum = `Ölçü ${sira}${etiket && !etiketli(etiket) ? `: ${etiket}` : ''}`;
    ekle('Ölçü', ifade, { etiket: etiket && !etiketli(etiket) ? etiket : undefined, kutuphane: kut?.ad, toplamTuru: m?.qDef?.qAggrFunc || undefined, bicim: bicimOku(m?.qDef?.qNumFormat) ?? kut?.bicim });
    metinEkle('Başlık/metin', String(m?.qDef?.qLabelExpression || etiket || ''));
    siralama(m?.qSortBy);
    oznitelik(m);
    ekle('Gösterme koşulu', metin(m?.qCalcCondition?.qCond) || metin(m?.qCalcCond));
  };

  /** yol: ifadenin nesne özelliklerindeki yeri (ör. components.refLine.label) */
  const gez = (x: any, anahtar: string, yol = '') => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach((y) => gez(y, anahtar, yol));
    if (anahtar === 'qHyperCubeDef') {
      const d = x.qDimensions ?? [];
      const m = x.qMeasures ?? [];
      if (d.length + m.length) {
        hiperkup = true;
        kolon = Math.max(kolon, d.length + m.length);
        d.forEach((y: any, i: number) => boyut(y, i + 1));
        m.forEach((y: any, i: number) => olcu(y, i + 1));
        konum = undefined;
      }
      const kosul = metin(x.qCalcCondition?.qCond) || metin(x.qCalcCond);
      if (kosul.trim()) hesaplamaKosulu = true;
      ekle('Hesaplama koşulu', kosul);
      for (const [a, y] of Object.entries(x)) if (!/^q(Dimensions|Measures|CalcCond|CalcCondition)$/.test(a) && !ATLA.has(a)) gez(y, a, yol ? `${yol}.${a}` : a);
      return;
    }
    if (anahtar === 'qListObjectDef') {
      boyut(x, 1, true);
      konum = undefined;
      return;
    }
    if (typeof x.qExpr === 'string' || x.qStringExpression !== undefined || x.qValueExpression !== undefined) {
      const m = metin(x);
      ekle(KOSUL.test(anahtar) ? 'Gösterme koşulu' : 'Başlık/metin', m, { konum: yol });
      return;
    }
    for (const [a, y] of Object.entries(x)) {
      if (ATLA.has(a)) continue;
      const alt = yol ? `${yol}.${a}` : a;
      if (typeof y === 'string') {
        konum = alt;
        if (KOSUL.test(a)) metinEkle('Gösterme koşulu', y);
        else if (DUZ_IFADE.test(a)) metinEkle('Renk/öznitelik', y);
        konum = undefined;
      } else gez(y, a, alt);
    }
  };
  gez(p, '');

  const ham = metin(p.title) || metin(p.qMetaDef?.title) || '';
  return { id: String(p.qInfo?.qId ?? ''), tip, baslik: ham || boyutlar[0]?.etiket || ifadeler.find((i) => i.etiket)?.etiket || tip, ...sayfa, hiperkup, hesaplamaKosulu, kolon, boyutlar, ifadeler, anaNesne: p.qExtendsId || undefined };
}
