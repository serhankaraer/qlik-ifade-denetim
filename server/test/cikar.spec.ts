import { modelCevir } from '../src/qlik/engine';
import { gecenMetinler, nesneleriCikar } from '../src/qlik/cikar';

const kut = { olcu: new Map([['m1', { ad: 'Ciro', ifade: 'Sum(Tutar)' }]]), boyut: new Map([['d1', { ad: 'Bölge', alanlar: ['Bolge', '=Upper(Sube)'] }]]) };
const cikar = (p: object, cocuk: object[] = []) => nesneleriCikar({ qProperty: { qInfo: { qId: 's', qType: 'sheet' } }, qChildren: [{ qProperty: p, qChildren: cocuk.map((c) => ({ qProperty: c })) }] }, { sayfaId: 's', sayfa: 'S' }, kut);

it('hiperküpün bütün ifade yerlerini okur, eski kopyaları atlar', () => {
  const [n] = cikar({
    qInfo: { qId: 'x', qType: 'table' }, title: { qStringExpression: { qExpr: "='Son: '&Max(Yil)" } },
    showCondition: '=GetSelectedCount(Sube)=1',
    color: { colorExpression: '=If(1,Red())' },
    qHyperCubeDef: {
      qDimensions: [{ qLibraryId: 'd1' }, { qDef: { qFieldDefs: ['=Year(T)'], qFieldLabels: ['Yıl'], qSortCriterias: [{ qExpression: { qv: 'Sum(X)' } }] }, qCalcCondition: { qCond: { qv: 'vGoster=1' } } }],
      qMeasures: [{ qLibraryId: 'm1' }, { qDef: { qDef: 'Sum(X)', qLabel: 'X' }, qSortBy: { qExpression: { qv: 'Rank(Sum(X))' } }, qAttributeExpressions: [{ qExpression: 'Green()' }] }],
      qCalcCondition: { qCond: { qv: 'GetSelectedCount(A)=1' } },
      qLayoutExclude: { qHyperCubeDef: { qDimensions: [], qMeasures: [{ qDef: { qDef: 'Sum(Eski)' } }] } },
    },
  });
  expect(n).toMatchObject({ id: 'x', tip: 'table', hiperkup: true, hesaplamaKosulu: true, kolon: 4, boyutlar: [{ etiket: 'Bölge', kutuphane: 'Bölge' }, { etiket: 'Yıl', alanlar: ['=Year(T)'] }] });
  expect(n.ifadeler.map((i) => [i.yer, i.metin]).sort()).toEqual([
    ['Başlık/metin', "='Son: '&Max(Yil)"], ['Boyut', '=Upper(Sube)'], ['Boyut', '=Year(T)'], ['Gösterme koşulu', '=GetSelectedCount(Sube)=1'], ['Gösterme koşulu', 'vGoster=1'],
    ['Hesaplama koşulu', 'GetSelectedCount(A)=1'], ['Renk/öznitelik', '=If(1,Red())'], ['Renk/öznitelik', 'Green()'], ['Sıralama', 'Rank(Sum(X))'], ['Sıralama', 'Sum(X)'], ['Ölçü', 'Sum(Tutar)'], ['Ölçü', 'Sum(X)'],
  ].sort());
});
it('kapsayıcının içindeki nesneleri de çıkarır', () => {
  const l = cikar({ qInfo: { qId: 'k', qType: 'container' } }, [{ qInfo: { qId: 'c', qType: 'kpi' }, qHyperCubeDef: { qMeasures: [{ qDef: { qDef: 'Sum(X)' } }] } }]);
  expect(l.map((n) => n.id)).toEqual(['c']);
});
it('metadata yanıtını modele çevirir', () => {
  expect(modelCevir({ fields: [{ name: 'A', src_tables: ['T', '$Syn 1 Table'], cardinal: 3 }], tables: [{ name: 'T', no_of_rows: 9 }, { name: '$Syn 1 Table', no_of_rows: 1 }] })).toEqual({ tablolar: [{ ad: 'T', satir: 9 }], alanlar: [{ ad: 'A', tablolar: ['T'], farkli: 3, sistem: undefined }] });
  expect(modelCevir({ has_section_access: true, fields: [{ name: 'A', src_tables: ['T'], cardinal: 3, byte_size: 40, is_numeric: false }], tables: [{ name: 'T', no_of_rows: 9 }] })).toMatchObject({ sectionAccess: true, alanlar: [{ bayt: 40, sayisal: false }] });
  expect(() => modelCevir({})).toThrow();
  const dolu = (...n: number[]) => modelCevir({ fields: n.map((x, i) => ({ name: `f${i}`, src_tables: ['T'], cardinal: 3, total_count: x })), tables: [{ name: 'T', no_of_rows: 9 }] }).alanlar.map((x) => x.dolu);
  expect(dolu(9, 5, 0)).toEqual([9, 5, undefined]);
  expect(dolu(9, 9)).toEqual([undefined, undefined]); // boşların sayılmadığına dair kanıt yok
});

it('ifadenin nesnedeki yeri', () => {
  const n = cikar({
    qInfo: { qId: 'k', qType: 'table' }, title: { qStringExpression: { qExpr: "='x'" } }, color: { colorExpression: '=Red()' },
    qHyperCubeDef: { qDimensions: [{ qDef: { qFieldDefs: ['=Year(T)'], qFieldLabels: ['Yıl'] } }], qMeasures: [{ qDef: { qDef: 'Sum(A)', qLabel: 'A' } }, { qDef: { qDef: 'Sum(B)', qLabel: 'B' }, qAttributeExpressions: [{ qExpression: 'Sum(C)' }] }], qCalcCondition: { qCond: { qv: '1=1' } } },
  })[0];
  expect(n.ifadeler.map((i) => [i.metin, i.yer, i.konum])).toEqual([
    ["='x'", 'Başlık/metin', 'title'], ['=Red()', 'Renk/öznitelik', 'color.colorExpression'], ['=Year(T)', 'Boyut', 'Boyut 1: Yıl'],
    ['Sum(A)', 'Ölçü', 'Ölçü 1: A'], ['Sum(B)', 'Ölçü', 'Ölçü 2: B'], ['Sum(C)', 'Renk/öznitelik', 'Ölçü 2: B'], ['1=1', 'Hesaplama koşulu', undefined],
  ]);
});

it('liste kutusu ve eklenti ayarındaki alan adları; başlıktakiler alınmaz', () => {
  const out = new Set<string>();
  gecenMetinler({ qProperty: { title: 'Tarih', qListObjectDef: { qDef: { qFieldDefs: ['[Sube Adi]'], qFieldLabels: ['Kanal'] } }, ayar: { alan: 'Durum' }, qLayoutExclude: { alan: 'Eski' } }, qChildren: [{ qProperty: { qListObjectDef: { qLibraryId: 'd1' } } }] }, kut, out);
  expect([...out].sort()).toEqual(['Bolge', 'Durum', 'Sube Adi', 'd1']);
});
