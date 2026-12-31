/** Alan adından anlam çıkarma: modelin söylemediği yerde (değerler okunmaz) adın sözcüklerine bakılır */
const SADE: Record<string, string> = { ı: 'i', İ: 'i', I: 'i', ş: 's', Ş: 's', ğ: 'g', Ğ: 'g', ü: 'u', Ü: 'u', ö: 'o', Ö: 'o', ç: 'c', Ç: 'c' };
/** "BuYilMi" → bu, yil, mi · "KAR_ORANI" → kar, orani */
export const sozler = (ad: string) =>
  ad.replace(/([\p{Ll}])(\p{Lu})/gu, '$1 $2').replace(/[ıİIşŞğĞüÜöÖçÇ]/g, (c) => SADE[c]).toLowerCase().split(/[^a-z]+/).filter(Boolean);

const YILLI = /^(yil|yili|year|donem|donemi|period|yearmonth|yilay|ayyil|tarih|tarihi|date)$/;
const AY = /^(ay|ayi|ayno|ayadi|month|monthno|monthname)$/;
const DIGER_ZAMAN = /^(hafta|week|gun|day|ceyrek|quarter)$/;

export const zamanAdi = (ad: string) => sozler(ad).some((x) => YILLI.test(x) || AY.test(x) || DIGER_ZAMAN.test(x));
/** yılı olmayan ay alanı */
export const ayAdi = (ad: string) => sozler(ad).some((x) => AY.test(x)) && !sozler(ad).some((x) => YILLI.test(x));
/** adı yalnız dönem söyleyen alan: Yil, YilAy, AyNo. "VadeTarihi" gibi ayrı bir olayın tarihi değildir */
export const yalinDonem = (ad: string) => {
  const s = sozler(ad);
  return s.length > 0 && s.every((x) => ((YILLI.test(x) && !/^(tarih|tarihi|date)$/.test(x)) || AY.test(x) || DIGER_ZAMAN.test(x) || /^(no|adi|ad|kod|kodu|name)$/.test(x)));
};
/** değeri hangi yıla ait olduğunu da söyler: YilAy, Donem, Tarih. Ay, Hafta, Ceyrek söylemez */
export const yilliAd = (ad: string) => sozler(ad).some((x) => YILLI.test(x));
/** yalnız yıl */
export const yilAdi = (ad: string) => sozler(ad).some((x) => /^(yil|yili|year)$/.test(x)) && !sozler(ad).some((x) => AY.test(x) || DIGER_ZAMAN.test(x));
export const saatAdi = (ad: string) => sozler(ad).some((x) => /^(saat|saati|zaman|zamani|time|timestamp|datetime)$/.test(x));
export const kodAdi = (ad: string) => /^(kod|kodu|code)$/.test(sozler(ad).at(-1) ?? '');
export const takvimAdi = (ad: string) => sozler(ad).some((x) => /^(takvim|takvimi|calendar)$/.test(x));
export const tarihAdi = (ad: string) => sozler(ad).some((x) => /^(tarih|tarihi|date)$/.test(x));
export const oranAdi = (ad: string) => /^(oran|orani|yuzde|yuzdesi|ratio|pct|percent|percentage|marj|marji)$/.test(sozler(ad).at(-1) ?? '');
export const bayrakAdi = (ad: string) => {
  const s = sozler(ad);
  return /^(mi|mu)$/.test(s.at(-1) ?? '') || /^(is|bu)$/.test(s[0] ?? '') || s.some((x) => /^(flag|bayrak|bayragi|ytd|mtd|qtd)$/.test(x));
};
/** +1/-1 taşıyan alan: çarpmak filtre değildir */
export const isaretAdi = (ad: string) => sozler(ad).some((x) => /^(isaret|isareti|yon|yonu|sign|carpan|katsayi)$/.test(x));
