import type { AppIcerik, HamNesne, Model } from '../tipler';
import { gecenMetinler, nesneleriCikar, type Kutuphane, type NesneAgaci } from './cikar';
import type { AppKaydi, Kaynak } from './kaynak';

/** Örnek veri: Engine'in GetFullPropertyTree ve metadata çıktısıyla aynı biçimde, elle yazılmış birkaç app */
type Olcu = [etiket: string, ifade: string, ek?: { toplam?: string; bicim?: string }];
interface Grafik {
  id: string;
  tip: string;
  ad?: string;
  boyut?: (string | [string, string])[];
  olcu?: Olcu[];
  kosul?: string;
  goster?: string;
  bosGizli?: boolean;
  renk?: string;
}
interface MockApp {
  id: string;
  ad: string;
  stream?: string;
  sahipKimlik?: string;
  sahip: string;
  degistiren: string;
  dakikaOnce: number;
  boyut: number;
  sayfalar: { id: string; ad: string; grafikler: Grafik[] }[];
  degiskenler: Record<string, string>;
  model?: Model;
  anaOlculer?: AppIcerik['anaOlculer'];
  anaBoyutlar?: AppIcerik['anaBoyutlar'];
  yerImleri?: AppIcerik['yerImleri'];
}

function agac(id: string, ad: string, g: Grafik[]): NesneAgaci {
  return {
    qProperty: { qInfo: { qId: id, qType: 'sheet' }, qMetaDef: { title: ad } },
    qChildren: g.map((x) => ({
      qProperty: {
        qInfo: { qId: x.id, qType: x.tip },
        visualization: x.tip,
        title: x.ad?.startsWith('=') ? { qStringExpression: { qExpr: x.ad } } : (x.ad ?? ''),
        ...(x.goster ? { showCondition: { qStringExpression: { qExpr: x.goster } } } : {}),
        ...(x.boyut || x.olcu
          ? {
              qHyperCubeDef: {
                qDimensions: (x.boyut ?? []).map((b) => ({ qNullSuppression: x.bosGizli, qDef: { qFieldDefs: [typeof b === 'string' ? b : b[1]], qFieldLabels: [typeof b === 'string' ? '' : b[0]] } })),
                qMeasures: (x.olcu ?? []).map(([l, d, ek], i) => ({ ...(d.startsWith('ana:') ? { qLibraryId: d.slice(4) } : { qDef: { qLabel: l, qDef: d, qAggrFunc: ek?.toplam, ...(ek?.bicim ? { qNumFormat: { qType: 'F', qFmt: ek.bicim } } : {}) } }), ...(x.renk && !i ? { qAttributeExpressions: [{ qExpression: x.renk }] } : {}) })),
                ...(x.kosul ? { qCalcCondition: { qCond: { qv: x.kosul } } } : {}),
              },
            }
          : {}),
      },
    })),
  };
}

/** bayt: farklı değer başına yer (metin 24, sayı 8) */
const alan = (tablolar: string, adlar: string, farkli = 20, metin = false) => adlar.split(' ').map((ad) => ({ ad, tablolar: tablolar.split(' '), farkli, sayisal: !metin, bayt: farkli * (metin ? 24 : 8) }));

const TAHSILAT: Model = {
  tablolar: [{ ad: 'Tahsilat', satir: 4_200_000 }, { ad: 'Dosya', satir: 380_000 }, { ad: 'Sube', satir: 412 }, { ad: 'Takvim', satir: 1461 }, { ad: 'KpiListe', satir: 6 }, { ad: 'Kur', satir: 1 }, { ad: 'IcraHareket', satir: 0 }],
  alanlar: [
    ...alan('Tahsilat Dosya', 'DosyaNo', 380_000, true), ...alan('Dosya Sube', 'SubeKod', 412), ...alan('Tahsilat Takvim', 'Tarih', 1461),
    ...alan('Tahsilat', 'TahsilatTutari Masraf Kanal TahsilatTipi', 9000), ...alan('Dosya', 'DosyaDurum DosyaTipi BorcTutari AcilisTarihi KapanisTarihi HedefTarihi MusteriAd MusteriSoyad Avukat', 30_000),
    ...alan('Sube', 'SubeAd Bolge', 412), ...alan('Takvim', 'Yil Ay Donem', 48), ...alan('KpiListe', 'KpiAdi', 6),
    ...alan('Tahsilat', 'BuYilMi', 2), ...alan('Tahsilat', 'MasrafOrani', 900), ...alan('Kur', 'DolarKuru', 1), ...alan('IcraHareket', 'IcraNo IcraTarihi', 0),
    { ad: 'VadeTarihi', tablolar: ['Tahsilat'], farkli: 3650, sayisal: true, bayt: 3650 * 18, tarih: 'tarih' }, ...alan('Tahsilat', 'IslemZamani', 4_100_000), ...alan('Tahsilat', 'DekontNo', 4_200_000, true), ...alan('Dosya', 'EskiDosyaNo', 290_000, true),
  ],
  sectionAccess: true,
};
const OLAY: Model = {
  tablolar: [{ ad: 'Olay', satir: 860_000 }, { ad: 'Takim', satir: 140 }, { ad: 'Uygulama', satir: 620 }, { ad: 'Degisiklik', satir: 430_000 }, { ad: 'OlayTakvim', satir: 1461 }],
  sectionAccess: false,
  alanlar: [
    ...alan('Olay Takim', 'TakimKod', 140), ...alan('Olay Uygulama', 'UygulamaKod', 620), ...alan('Olay Degisiklik', 'OlayAnahtar', 410_000, true), ...alan('Degisiklik', 'DegisiklikNo', 52_000, true),
    ...alan('Olay', 'OlayNo', 860_000), ...alan('Olay', 'Aciklama', 640_000), ...alan('Olay', 'Durum Oncelik Kanal', 8), ...alan('Olay', 'AcilisZamani KapanisZamani SlaDk CozumDk', 200_000), ...alan('Olay', 'Yil Ay', 12), ...alan('Olay OlayTakvim', 'AcilisGunu', 1461), ...alan('OlayTakvim', 'TakvimYil', 4), ...alan('OlayTakvim', 'TakvimAy', 12), ...alan('OlayTakvim', 'TakvimYilAy', 48),
    ...alan('Olay', 'Maliyet KesintiDk', 9000), ...alan('Olay', 'OncelikKodu', 40), { ad: 'IslemTarihi', tablolar: ['Olay'], farkli: 790_000, sayisal: true, bayt: 6_320_000, tarih: 'zaman' }, { ad: 'KokNeden', tablolar: ['Olay'], farkli: 14, sayisal: false, bayt: 336, dolu: 610_000 },
    ...alan('Takim', 'TakimAdi Direktorluk', 140), ...alan('Uygulama', 'UygulamaAdi Kritiklik', 620),
  ],
};

const APPLER: MockApp[] = [
  {
    id: '1c0a7f52-0001-4d3e-9a10-000000000001', ad: 'Tahsilat Panosu', stream: 'Operasyon', sahip: 'Ekip A', degistiren: 'ayse.y', dakikaOnce: 95, boyut: 812_000_000, model: TAHSILAT,
    degiskenler: { vOlcu: 'Tutar', vDonem: 'YTD', vTutar: "Sum({<DosyaDurum={'$1'}>} TahsilatTutari)", vToplam: '=Sum(TahsilatTutari)', vOran: '$(vTutar(Açık))/$(vToplam)', vYil: '2026', vRenk: "If(Sum(TahsilatTutari)>1000,Green(),Red())" },
    anaOlculer: [
      { id: 'mo1', ad: 'Borç', ifade: 'Sum(BorcTutari)' },
      { id: 'mo2', ad: 'Açık borç', ifade: "Sum(If(DosyaDurum='Açık', BorcTutari))" },
    ],
    anaBoyutlar: [{ id: 'mb1', ad: 'Dönem', alanlar: ['Yil', 'Ay'] }],
    yerImleri: [
      { id: 'bm1', ad: 'Açık hukuk dosyaları', secimler: [{ alan: 'DosyaTipi', sayi: 1 }, { alan: 'DosyaDurum', sayi: 2 }] },
      { id: 'bm2', ad: 'Eski bölge kırılımı', secimler: [{ alan: 'EskiBolge', sayi: 3 }, { alan: 'Yil', sayi: 1 }] },
    ],
    sayfalar: [
      {
        id: 'th-ozet', ad: 'Özet', grafikler: [
          { id: 'thKpi1', tip: 'kpi', ad: 'Açık dosya tahsilatı', olcu: [['Açık dosya tahsilatı', "Sum(If(DosyaDurum='Açık', TahsilatTutari))"]] },
          { id: 'thKpi2', tip: 'kpi', ad: 'Tahsilat oranı', olcu: [['Tahsilat Oranı', 'Sum(TahsilatTutari)/Sum(BorcTutari)']] },
          { id: 'thKpi6', tip: 'kpi', ad: 'Dönem tahsilatı', olcu: [['Dönem tahsilatı', 'Sum(If(Tarih>=$(=Min(Tarih)), TahsilatTutari))']] },
          { id: 'thKpi3', tip: 'kpi', ad: 'Geciken dosya', olcu: [['Geciken dosya', 'Count(distinct If(KapanisTarihi>HedefTarihi, DosyaNo))']] },
          { id: 'thBar1', tip: 'barchart', ad: 'Bölgeye göre tahsilat', boyut: ['Bolge'], olcu: [['Tahsilat', 'Sum(TahsilatTutari)']], renk: '$(vRenk)' },
          { id: 'thBar2', tip: 'barchart', ad: 'Dosya yaşı', boyut: [['Dosya yaşı', "=If(Today()-AcilisTarihi<30,'0-30',If(Today()-AcilisTarihi<90,'31-90','90+'))"]], olcu: [['Dosya adedi', 'Count(distinct DosyaNo)']] },
          { id: 'thLine', tip: 'linechart', ad: 'Aylık tahsilat', boyut: [['Ay', "=Date(Tarih,'MM.YYYY')"]], olcu: [['Tahsilat', 'sum( TahsilatTutari )'], ['2025', 'Sum({<Yil={2025}>} TahsilatTutari)'], ['2026', 'Sum({<Yil={2026}>} TahsilatTutari)']] },
        ],
      },
      {
        id: 'th-detay', ad: 'Dosya detayı', grafikler: [
          {
            id: 'thTab1', tip: 'table', ad: 'Dosya listesi',
            boyut: ['DosyaNo', ['Müşteri', "=MusteriAd & ' ' & MusteriSoyad"], 'SubeAd', 'Avukat', 'DosyaTipi', ['Açılış ayı', '=MonthName(AcilisTarihi)']],
            olcu: [['Borç', 'Sum(BorcTutari)'], ['Tahsilat', 'Sum(TahsilatTutari)'], ['Net', 'Sum(TahsilatTutari-Masraf)'], ['Oran', "Num(Sum(TahsilatTutari)/Sum(BorcTutari),'#.##0,0%') & ' '"], ['Bölge payı', 'Sum(TahsilatTutari)/Aggr(NODISTINCT Sum(TahsilatTutari), Bolge)']],
          },
          { id: 'thTab2', tip: 'table', ad: 'KPI karnesi', boyut: ['KpiAdi'], olcu: [['Değer', "Pick(Match(KpiAdi,'Tahsilat','Borç','Dosya'), Sum(TahsilatTutari), Sum(BorcTutari), Count(distinct DosyaNo))"]], kosul: 'Count(distinct DosyaNo)<50000' },
          { id: 'thBar3', tip: 'barchart', ad: 'Kanala göre borç', boyut: ['Kanal'], olcu: [['Borç', 'ana:mo1']] },
          { id: 'thBar6', tip: 'barchart', ad: 'Seçilen gösterge', boyut: ['SubeAd'], olcu: [['Seçilen gösterge', "If('$(vOlcu)'='Adet', Count(distinct DosyaNo),\n  If(vDonem='YTD', Sum({<Yil={2026}>} TahsilatTutari),\n    If(vDonem='AY', Sum({<Ay={12}>} TahsilatTutari),\n      Sum(TahsilatTutari))))"]] },
          { id: 'thBar4', tip: 'barchart', ad: 'Seçilen ölçü', boyut: ['SubeAd'], olcu: [['Seçilen ölçü', "Pick(Match('$(vOlcu)','Tutar','Masraf','Net'), Sum(TahsilatTutari), Sum(Masraf), Sum(Aggr(Sum(TahsilatTutari-Masraf), DosyaNo)))"]] },
        ],
      },
      {
        id: 'th-hukuk', ad: 'Hukuk takibi', grafikler: [
          { id: 'thKpi4', tip: 'kpi', ad: 'Tahsilat oranı', olcu: [['Tahsilat Oranı', "Sum({<DosyaTipi={'Hukuk'}>} TahsilatTutari)/Sum({<DosyaTipi={'Hukuk'}>} BorcTutari)"]] },
          { id: 'thBar5', tip: 'barchart', ad: 'Avukat sıralaması', boyut: ['Avukat'], olcu: [['Tahsilat', "Sum({<DosyaTipi={'Hukuk'}, DosyaDurum={'Açık','İcra'}, Kanal-={'Test'}>} TahsilatTutari)"], ['Genel toplam', '$(vToplam)']] },
          { id: 'thTab3', tip: 'pivot-table', ad: 'Avukat ve ay', boyut: ['Avukat', 'Ay'], olcu: [['Ortalama tahsilat', 'Avg(Aggr(Sum(TahsilatTutari), DosyaNo))'], ['Kredi dosyası', "/* eski: Sum(If(DosyaTipi='Kredi', $(vEskiTutar))) */\nSum({<DosyaTipi={'*Kredi*'}>} TahsilatTutari) // Sum(Max(TahsilatTutari))"], ['Durum oranı', '$(vOran)']] },
          { id: 'thLine2', tip: 'linechart', ad: 'Üç aylık tahsilat', boyut: ['Ay'], olcu: [['3 aylık', 'RangeSum(Above(Sum(TahsilatTutari),0,3))'], ['Önceki ay', 'Sum({<Ay={$(=Max(Ay)-1)}>} TahsilatTutari)'], ['Yıl payı', 'Max(Aggr(Sum(TahsilatTutari), Bolge))']] },
          { id: 'thKpi7', tip: 'kpi', ad: 'Son vade', olcu: [['Son vade', 'Sum({<VadeTarihi={$(=Max(VadeTarihi))}>} TahsilatTutari)'], ['Dolar', 'Sum(TahsilatTutari/DolarKuru)'], ['Bu yıl', 'Sum(TahsilatTutari*BuYilMi)'], ['Masraf oranı', 'Avg(MasrafOrani)'], ['Dosya', 'Count(DosyaNo)']] },
          { id: 'thKpi8', tip: 'kpi', ad: 'Yarım kalan', olcu: [['Yarım kalan', "Sum({<DosyaTipi={'Hukuk'}>} TahsilatTutari"], ['Açık ve icra oranı', "Sum({<DosyaDurum={'Açık','İcra'}, Kanal={'Web'}>} TahsilatTutari)/Sum({<Kanal={'Web'}, DosyaDurum={'İcra','Açık'}>} BorcTutari)"]] },
          { id: 'thKpi5', tip: 'kpi', ad: 'İcra tutarı', olcu: [['İcra tutarı', 'Sum(IcraTutari)']] },
        ],
      },
    ],
  },
  {
    id: '1c0a7f52-0002-4d3e-9a10-000000000002', ad: 'Olay Yönetimi', stream: 'Operasyon', sahip: 'Ekip B', degistiren: 'mehmet.k', dakikaOnce: 22, boyut: 265_000_000, model: OLAY,
    degiskenler: { vGosterge: '1', vHamTutar: 'Maliyet', vNetTutar: '$(vHamTutar)-KesintiDk', vYilFiltre: "TakvimYil={$(=Max(TakvimYil))}, Durum-={'$1'}", vNetOlcu: "Sum({<$(vYilFiltre(İptal))>} $(vNetTutar))", vSecim: "=If(vGosterge=1,'MALIYET','ADET')", vOlcu_MALIYET: "Sum(If(Durum='Kapalı',Maliyet))", vOlcu_ADET: 'Count(distinct OlayNo)', vSla: '240', vFark: 'Sum(Maliyet)-100', vKatsayi: '0,5', vDurumKanal: 'Sum({<Durum={$1}, Kanal={$2}>} Maliyet)', vDurumlu: 'Sum({<Durum={$1}>} Maliyet)', vTakim: 'TakimAdi', vTakimKisa: 'Left($(vTakim),$(vKisaBoy))', vKisaBoy: '12', vTakimBoyut: "$(vTakimKisa)&' / '&UygulamaAdi" },
    sayfalar: [
      {
        id: 'ol-1', ad: 'Olay özeti', grafikler: [
          { id: 'olKpi1', tip: 'kpi', ad: 'Açık olay', olcu: [['Açık olay', "Count({<Durum={'Açık'}>} distinct OlayNo)"]] },
          { id: 'olKpi2', tip: 'kpi', ad: 'Kapalı olay', olcu: [['Kapalı olay', "Count({<Durum={'Kapalı'}>} distinct OlayNo)"]] },
          { id: 'olBar1', tip: 'barchart', ad: 'Takıma göre olay', boyut: ['TakimAdi'], olcu: [['Olay', 'Count(distinct OlayNo)'], ['SLA aşan', 'Count(distinct If(CozumDk>SlaDk, OlayNo))']] },
          { id: 'olTab1', tip: 'table', ad: 'İptal olayları', boyut: ['UygulamaAdi'], olcu: [['İptal', 'Count({<Aciklama={"*iptal*"}>} OlayNo)'], ['Önceki aya fark', 'Count(OlayNo)-Above(Count(OlayNo))']], goster: 'GetSelectedCount(TakimAdi)=1' },
          { id: 'olBar2', tip: 'linechart', ad: 'Günlük olay', boyut: [['Gün', '=Date(Floor(AcilisZamani))']], olcu: [['Olay', 'Count(distinct OlayNo)'], ['Tüm zamanlar', "Count({1<Durum={'Kapalı'}>} distinct OlayNo)"]] },
          { id: 'olKpi3', tip: 'kpi', ad: 'Son açılış', olcu: [['Son açılış', 'Max(Floor(AcilisZamani))']] },
          { id: 'olTxt', tip: 'text-image', ad: "='Son güncelleme: ' & Now()" },
        ],
      },
      {
        id: 'ol-2', ad: 'Gizli hatalar', grafikler: [
          { id: 'gzKpi1', tip: 'kpi', ad: 'Önceki yıl maliyeti', olcu: [['Önceki yıl', 'Sum({<TakvimYil={$(=Max(TakvimYil)-1)}>} Maliyet)'], ['Seçili yıl', 'Sum({<TakvimYil={$(=Only(TakvimYil))}>} Maliyet)']] },
          { id: 'gzBar1', tip: 'barchart', ad: 'Yıllara göre maliyet', boyut: ['TakvimYil'], olcu: [['Önceki yıl', 'Sum({<TakvimYil={$(=Max(TakvimYil)-1)}, AcilisGunu=, TakvimYilAy=>} Maliyet)']] },
          { id: 'gzKpi2', tip: 'kpi', ad: 'Koşul hataları', olcu: [['Açık ya da bekleyen', "Sum(If(Durum='Açık' or 'Beklemede', Maliyet))"], ['Match', "Sum(If(Match(Durum,'Açık','Beklemede')=1, Maliyet))"], ['Pahalı olay', 'Sum(Maliyet>=1000)'], ['Nedensiz hariç', "Sum({<KokNeden-={'Test'}>} Maliyet)"]] },
          { id: 'gzKpi3', tip: 'kpi', ad: 'Değişken hataları', olcu: [['Kalan bütçe', '1000-$(vFark)'], ['Katsayılı', 'RangeSum(10,$(vKatsayi))'], ['Açık ve kapalı', "$(vDurumlu('Açık','Kapalı'))"]] },
          { id: 'dnKpi1', tip: 'kpi', ad: '$ ile açılan ifadeler', olcu: [['Üç katman', '$(vNetOlcu)/1000'], ['Metin seçen', '$(vOlcu_$(vSecim))'], ['Dinamik', "$(='Sum(' & vHamTutar & ')')"], ['İptal dışı', "Sum({<Durum=-{\"İptal\"}>} Maliyet)"]] },
          { id: 'onKpi1', tip: 'kpi', ad: 'Önerisi duruma bağlı ifadeler', olcu: [['Bin TL', 'Sum(Maliyet/1000)'], ['Son günün maliyeti', 'Sum(If(AcilisGunu=Max(AcilisGunu), Maliyet))'], ['Birimli', "Num(Sum(Maliyet),'#.##0') & ' TL'"], ['Son kanal', 'FirstSortedValue(Kanal,-AcilisGunu)'], ['Dakika başına', 'If(Sum(KesintiDk)>0, Sum(Maliyet)/Sum(KesintiDk))'], ['Seçilen gösterge', 'If(vGosterge=1, Sum(Maliyet), Count(distinct OlayNo))']] },
          { id: 'gzTab1', tip: 'table', ad: 'Takım özeti', bosGizli: true, boyut: ['TakimAdi'], olcu: [['Uygulama', 'Count(distinct UygulamaKod)', { toplam: 'Sum' }], ['Kesinti payı', 'Sum(KesintiDk)/Sum(CozumDk)*100', { bicim: '0,0%' }], ['Tekil maliyet', 'Sum(distinct Maliyet)']] },
          { id: 'gzTab2', tip: 'table', ad: 'Olay dökümü', boyut: ['OlayNo', 'TakimAdi', 'UygulamaAdi', 'OncelikKodu', 'IslemTarihi'], olcu: [['Son durum', 'FirstSortedValue(Durum,-IslemTarihi)'], ['İlk 10', 'If(Rank(Sum(Maliyet))<=10, Sum(Maliyet))']] },
          { id: 'prTab1', tip: 'table', ad: 'Yanlış parametreler', boyut: ['TakimAdi'], olcu: [['Açık olay', "Count(If(Durum='Açık',1,0))"], ['En az sıfır', 'Max(Maliyet,0)'], ['Yuvarlanmış', 'Round(Sum(Maliyet),2)'], ['Bugünkü', 'Sum(If(Date(IslemTarihi)=Today(), Maliyet))'], ['Yılbaşından beri', 'Sum(InYearToDate(AcilisGunu,Today(),0)*Maliyet)'], ['Önceki satır', 'Sum(Maliyet)-Above(Sum(Maliyet),0)'], ['Dokuzuncu ölçü', 'Column(9)'], ['Duruma göre', "$(vDurumKanal('Açık'))"]] },
          { id: 'icTab1', tip: 'table', ad: 'İç içe yapılar', boyut: ['TakimAdi'], olcu: [['En yoğun takımın en pahalı ayı', 'Max(Aggr(Sum(Aggr(Max(Maliyet), TakimAdi, TakvimYilAy)), TakimAdi))'], ['Son kapanan ayın maliyeti', "Sum({<TakvimYilAy={$(=Max({<Durum={'Kapalı'}, TakvimYil={$(=Max({1<Durum={'Kapalı'}>} TakvimYil))}>} TakvimYilAy))}>} Maliyet)"], ['Pahalı takımlar', 'Count({<TakimAdi={"=Sum({<Durum={\'Açık\'}>} Maliyet)>1000"}>} distinct OlayNo)'], ['Kademe', "If(Sum(Maliyet)>5000, 'A', If(Sum(Maliyet)>1000, 'B', If(Sum(Maliyet)>0, 'C', 'D')))"], ['Sıfır ya da üstü', 'If(Sum(Maliyet)>0, Sum(Maliyet), 0)']] },
          { id: 'gzBar2', tip: 'barchart', ad: 'Değişikliğe göre maliyet', boyut: ['DegisiklikNo'], olcu: [['Maliyet', 'Sum(Maliyet)']] },
          { id: 'gzBar3', tip: 'barchart', ad: 'Takım ve uygulama', boyut: [['Takım ve uygulama', '=$(vTakimBoyut)'], ['Takım', '[$(vTakim)]']], olcu: [['Olay', 'Count(distinct OlayNo)']] },
          { id: 'gzLine', tip: 'linechart', ad: 'Haftalık olay', boyut: [['Hafta', "=Year(AcilisGunu)&'-'&Week(AcilisGunu)"]], olcu: [['Olay', 'Count(distinct OlayNo)']] },
        ],
      },
    ],
  },
  {
    id: '1c0a7f52-0003-4d3e-9a10-000000000003', ad: 'Şube Karnesi', stream: 'Finans', sahip: 'Ekip C', degistiren: 'ayse.y', dakikaOnce: 640, boyut: 98_000_000,
    degiskenler: {},
    sayfalar: [
      {
        id: 'sk-1', ad: 'Karne', grafikler: [
          { id: 'skBar1', tip: 'barchart', ad: 'Şube kârı', boyut: ['SubeAd'], olcu: [['Kâr', 'Sum(Gelir)-Sum(Gider)']] },
          { id: 'skKpi1', tip: 'kpi', ad: 'Verimlilik', olcu: [['Verimlilik', 'If(Sum(Gider)>0, Sum(Gelir)/Sum(Gider))']] },
        ],
      },
    ],
  },
  {
    id: '1c0a7f52-0004-4d3e-9a10-000000000004', ad: 'Olay Yönetimi (taslak)', sahip: 'Ekip A', sahipKimlik: 'ekipa', degistiren: 'ekipa', dakikaOnce: 12, boyut: 2_000_000,
    degiskenler: { vBin: '1000' },
    sayfalar: [
      {
        id: 'ot-1', ad: 'Deneme', grafikler: [
          { id: 'otBar1', tip: 'barchart', ad: 'Takım bazında açık olay', boyut: ['TakimAdi'], olcu: [['Açık', "Sum(If(Durum='Açık', OlayAdet))"], ['Bin TL', 'Sum(Maliyet/1000)']] },
          { id: 'otKpi1', tip: 'kpi', ad: 'Ortalama süre', olcu: [['Süre', "Avg({<Durum={'Kapalı'}>} CozumDk)"]] },
        ],
      },
    ],
  },
];

export class MockKaynak implements Kaynak {
  readonly tur = 'mock' as const;
  private readonly baslangic = Date.now();

  async liste() {
    return {
      appler: APPLER.map((a): AppKaydi => {
        const t = new Date(this.baslangic - a.dakikaOnce * 60_000).toISOString();
        return { id: a.id, name: a.ad, stream: a.stream ? { name: a.stream } : null, owner: { userDirectory: 'SIRKET', userId: a.sahipKimlik, name: a.sahip }, degistiren: a.degistiren, published: !!a.stream, fileSize: a.boyut, lastReloadTime: t, modifiedDate: t, imza: `mock9|${a.id}` };
      }),
    };
  }
  /** ekipa yalnız Operasyon'u ve kendi taslağını, ötekiler bütün yayımlanmış app'leri; serhan hepsini görür */
  async kullaniciAppleri({ ad }: { dizin: string; ad: string }) {
    const k = ad.toLowerCase();
    return APPLER.filter((a) => k === 'serhan' || a.sahipKimlik === k || (!!a.stream && (k !== 'ekipa' || a.stream === 'Operasyon'))).map((a) => a.id);
  }
  async tam(app: AppKaydi): Promise<AppIcerik> {
    const a = APPLER.find((x) => x.id === app.id)!;
    const kut: Kutuphane = { olcu: new Map((a.anaOlculer ?? []).map((o) => [o.id, o])), boyut: new Map((a.anaBoyutlar ?? []).map((b) => [b.id, b])) };
    const gecen = new Set<string>();
    for (const s of a.sayfalar) gecenMetinler(agac(s.id, s.ad, s.grafikler), kut, gecen);
    return {
      nesneler: a.sayfalar.flatMap((s) => nesneleriCikar(agac(s.id, s.ad, s.grafikler), { sayfaId: s.id, sayfa: s.ad }, kut)),
      degiskenler: Object.entries(a.degiskenler).map(([ad, tanim]) => ({ ad, tanim })),
      gecenAlanlar: [...gecen],
      anaOlculer: a.anaOlculer ?? [], anaBoyutlar: a.anaBoyutlar ?? [], yerImleri: a.yerImleri ?? [], model: a.model, modelHata: a.model ? undefined : '/v1/apps/…/data/metadata: HTTP 404 (örnek hata)',
    };
  }
  hafif(app: AppKaydi) {
    return this.tam(app);
  }
}
