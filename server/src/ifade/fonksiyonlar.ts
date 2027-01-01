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

/** Ekranda görünen yazımlar (Qlik belgelerindeki gibi); listede olmayan fonksiyon ifadede yazıldığı gibi görünür */
const YAZIMLAR = `Sum Min Max Only Mode FirstSortedValue Count NumericCount TextCount NullCount MissingCount Avg Median Fractile FractileExc StDev StErr StEyx Correl Skew
  Kurtosis Concat MinString MaxString IRR XIRR NPV XNPV Aggr If Pick Match MixMatch WildMatch Class Alt Coalesce Null IsNull EmptyIsNull Dual ValueList ValueLoop
  SubField Left Mid Right Replace Trim LTrim RTrim Upper Lower Capitalize Index TextBetween KeepChar PurgeChar Len Repeat FindOneOf SubStringCount Chr Ord ApplyCodepage Evaluate
  Year Month Day Week WeekDay WeekYear Hour Minute Second MonthName MonthStart MonthEnd MonthsName MonthsStart MonthsEnd YearName YearStart YearEnd QuarterName QuarterStart
  QuarterEnd WeekName WeekStart WeekEnd DayName DayStart DayEnd DayNumberOfQuarter DayNumberOfYear InYear InYearToDate InQuarter InQuarterToDate InMonth InMonthToDate InMonths
  InMonthsToDate InWeek InWeekToDate InLunarWeek InLunarWeekToDate InDay InDayToTime YearToDate AddMonths AddYears NetWorkDays FirstWorkDate LastWorkDate Age LunarWeekStart
  LunarWeekEnd LunarWeekName SetDateYear SetDateYearMonth MakeDate MakeWeekDate MakeTime TimeZone ConvertToLocalTime Today Now UTC LocalTime GMT ReloadTime
  Num Num# Date Date# Time Time# Timestamp Timestamp# Interval Interval# Money Money# Text IsNum IsText
  Above Below Top Bottom Before After First Last RowNo ColumnNo NoOfRows NoOfColumns Column Dimensionality SecondaryDimensionality Rank HRank VRank
  RangeMax RangeMaxString RangeMin RangeMinString RangeMode RangeOnly RangeSum RangeCount RangeMissingCount RangeNullCount RangeNumericCount RangeTextCount RangeAvg RangeCorrel
  RangeFractile RangeKurtosis RangeSkew RangeStDev RangeIRR RangeNPV RangeXIRR RangeXNPV NumSum NumAvg NumCount NumMax NumMin
  RGB ARGB HSL ColorMix1 ColorMix2 ColorMapHue ColorMapJet SysColor Color Red Green Blue Gray LightGray DarkGray LightRed LightGreen LightBlue Cyan LightCyan Magenta LightMagenta Yellow
  Black White Brown
  GetSelectedCount GetPossibleCount GetExcludedCount GetAlternativeCount GetNotSelectedCount GetFieldSelections GetCurrentSelections GetCurrentField GetActiveSheetId GetObjectField GetObjectDimension GetObjectMeasure ObjectId StateName
  FieldValueCount FieldIndex FieldValue OSUser DocumentTitle DocumentName DocumentPath EngineVersion ProductVersion ComputerName InObject ClientPlatform GetRegistryString IsPartialReload Author
  Round Floor Ceil Frac Fabs Mod Div Even Odd Sign Sqrt Sqr Pow Exp Log Log10 Exp10 Sin Cos Tan ASin ACos ATan ATan2 Fact Combin Permut Rand Pi E True False BitCount
  Hash128 Hash160 Hash256 JsonGet JsonSet ExtractRegEx MatchRegEx ReplaceRegEx IndexRegEx CountRegEx SubFieldRegEx IsRegEx IsJson LevenshteinDist
  GeoAggrGeometry GeoBoundingBox GeoCountVertex GeoGetBoundingBox GeoGetPolygonCenter GeoInvProjectGeometry GeoMakePoint GeoProject GeoProjectGeometry GeoReduceGeometry
  KMeans2D KMeansND KMeansCentroid2D KMeansCentroidND STL_Trend STL_Seasonal STL_Residual NormDist NormInv ChiDist ChiInv TDist TInv FDist FInv BlackAndSchole FV nPer Pmt PV Rate
  ApplyMap Exists Peek Previous Lookup RecNo IterNo AutoNumber`;
const YAZIM = new Map(YAZIMLAR.trim().split(/\s+/).map((x) => [x.toLowerCase(), x]));
export const fnYazimi = (ad: string) => YAZIM.get(ad.toLowerCase());
/** Qlik'in bildiği fonksiyon mu */
export const fnBilinir = (ad: string) => YAZIM.has(ad) || TOPLAM.has(ad) || DESEN.has(ad) || YALNIZ_SCRIPT.has(ad) || ad in ESKI;

const KOSULLU = k('if pick match mixmatch wildmatch wildmatch5 class alt coalesce null isnull emptyisnull');
const BICIM = k('num date time timestamp interval money text dual isnum istext');
const ZAMAN = k('today now utc localtime gmt reloadtime maketime');
const KONUM = k('rowno columnno noofrows noofcolumns column dimensionality secondarydimensionality rank hrank vrank');
const SAYISAL = k('round floor ceil frac fabs mod div even odd sign sqrt sqr pow exp log log10 exp10 sin cos tan asin acos atan atan2 fact combin permut rand pi e true false bitcount');
const RENKLER = /^(light|dark)?(red|green|blue|gray|cyan|magenta|yellow|black|white|brown)$|^color$/;
/** Arama ekranındaki fonksiyon türü */
export function fnTuru(ad: string): string {
  if (ad === 'aggr') return 'Aggr';
  if (TOPLAM.has(ad)) return 'Toplama';
  if (KOSULLU.has(ad)) return 'Koşul ve seçme';
  if (RANGE.has(ad)) return 'Range';
  if (SATIRLAR_ARASI.has(ad) || KONUM.has(ad)) return 'Satırlar arası ve konum';
  if (TARIH.has(ad) || ZAMAN.has(ad)) return 'Tarih ve zaman';
  if (BICIM.has(ad) || TUR_CEVIRME.has(ad)) return 'Biçim ve tür çevirme';
  if (METIN.has(ad) || DESEN.has(ad) || ad === 'chr' || ad === 'ord') return 'Metin';
  if (RENK.has(ad) || RENKLER.test(ad)) return 'Renk';
  if (SECIM.has(ad) || ALAN_BILGI.has(ad)) return 'Seçim ve alan';
  if (SAYISAL.has(ad)) return 'Sayı';
  return fnBilinir(ad) ? 'Diğer' : 'Bilinmeyen ad';
}
