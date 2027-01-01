/** Fonksiyon grupları (Qlik Sense Mayıs 2026 fonksiyon listesine göre; adlar küçük harf) */
const k = (x: string) => new Set(x.trim().split(/\s+/));

export const TOPLAM = k(`sum min max only mode firstsortedvalue count numericcount textcount nullcount missingcount avg median fractile
  fractileexc stdev sterr steyx correl skew kurtosis mutualinfo linest_b linest_m linest_r2 linest_seb linest_sem linest_sey linest_df linest_f
  linest_ssreg linest_ssresid concat minstring maxstring irr xirr npv xnpv ttest_conf ttest_df ttest_dif ttest_lower ttest_sig ttest_sterr
  ttest_t ttest_upper ttest1_conf ttest1_df ttest1_dif ttest1_lower ttest1_sig ttest1_sterr ttest1_t ttest1_upper ttestw_conf ttestw_df
  ttestw_dif ttestw_lower ttestw_sig ttestw_sterr ttestw_t ttestw_upper ttest1w_conf ttest1w_df ttest1w_dif ttest1w_lower ttest1w_sig
  ttest1w_sterr ttest1w_t ttest1w_upper ztest_dif ztest_sig ztest_sterr ztest_z ztest_conf ztest_lower ztest_upper ztestw_z ztestw_sig
  ztestw_dif ztestw_sterr ztestw_conf ztestw_lower ztestw_upper chi2test_chi2 chi2test_df chi2test_p geoaggrgeometry`);

export const ESLESTIRME = k('match mixmatch wildmatch wildmatch5');
export const METIN = k(`subfield left mid right replace trim ltrim rtrim upper lower capitalize index textbetween keepchar purgechar len repeat
  findoneof substringcount`);
export const DESEN = k(`extractregex extractregexgroup extractregexi indexregex indexregexgroup matchregex countregex replaceregex replaceregexgroup
  subfieldregex isregex extractregexgroupi indexregexi matchregexi countregexi replaceregexi subfieldregexi jsonget jsonset jsongetex jsonsetex
  isjson hash128 hash160 hash256 levenshteindist`);
export const TARIH = k(`year month day week weekday weekyear hour minute second monthname monthstart monthend monthsname monthsstart monthsend
  yearname yearstart yearend quartername quarterstart quarterend weekname weekstart weekend dayname daystart dayend daynumberofquarter
  daynumberofyear inyear inyeartodate inquarter inquartertodate inmonth inmonthtodate inmonths inmonthstodate inweek inweektodate inlunarweek
  inlunarweektodate inday indaytotime yeartodate addmonths addyears networkdays firstworkdate lastworkdate age lunarweekstart lunarweekend
  lunarweekname setdateyear setdateyearmonth makedate makeweekdate timezone converttolocaltime`);
export const TUR_CEVIRME = k('num# date# time# timestamp# interval# money# text');
export const SATIRLAR_ARASI = k('above below top bottom before after first last');
/** Verilen bütün değerlere bakan fonksiyonlar */
export const RANGE = k(`rangemax rangemaxstring rangemin rangeminstring rangemode rangeonly rangesum rangecount rangemissingcount rangenullcount rangenumericcount
  rangetextcount rangeavg rangecorrel rangefractile rangekurtosis rangeskew rangestdev rangeirr rangenpv rangexirr rangexnpv
  numsum numavg numcount nummax nummin`);
/** İlk uygun değeri döndürenler; öteki değerler yine de hesaplanıyor olabilir (P49) */
export const YEDEK = k('alt coalesce');
export const RENK = k('rgb argb hsl colormix1 colormix2 colormaphue colormapjet syscolor');
export const SECIM = k(`getselectedcount getpossiblecount getexcludedcount getalternativecount getnotselectedcount getfieldselections
  getcurrentselections getactivesheetid getobjectfield getobjectdimension getobjectmeasure objectid`);
/** Bağımsız değişkeni alan olan ama satır değeri okumayan fonksiyonlar */
export const ALAN_BILGI = k(`getselectedcount getpossiblecount getexcludedcount getalternativecount getnotselectedcount getfieldselections
  fieldvaluecount fieldindex fieldvalue valuelist valueloop`);

export const YALNIZ_SCRIPT = k(`applymap mapsubstring peek previous lookup exists autonumber autonumberhash128 autonumberhash256 recno iterno
  fieldname fieldnumber nooffields nooftables tablename tablenumber evaluate firstvalue lastvalue filebasename filedir fileextension filename
  filepath filesize filetime connectstring getfolderpath qvdcreatetime qvdfieldname qvdnooffields qvdnoofrecords qvdtablename attribute
  scripterror scripterrorcount scripterrordetails`);
/** eski ama çalışan fonksiyon → yerine */
export const ESKI: Record<string, string> = {
  numsum: 'RangeSum', numavg: 'RangeAvg', numcount: 'RangeCount', nummax: 'RangeMax', nummin: 'RangeMin',
  vrank: 'Rank', year2date: 'YearToDate', wildmatch5: 'WildMatch', color: 'RGB ya da ColorMix1',
  qliktechblue: 'RGB(8,18,90)', qliktechgray: 'RGB(158,148,137)', qlikviewversion: 'EngineVersion', productversion: 'EngineVersion', qvuser: 'OSUser',
};
