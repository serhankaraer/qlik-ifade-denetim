import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ARAMA_ALANLARI } from '../src/ifade/arama-alanlari';
import { VARSAYILAN_AYAR } from '../src/kural/denetle';
import { AramaDizini } from '../src/tarama/arama-dizini';
import { calistir } from '../src/tarama/denetim-isi';
import { appYolu, jsonYaz, KAYIT_SURUMU, kullanimYolu } from '../src/tarama/depo';
import type { AppIcerik, IfadeAramaIstegi } from '../src/tipler';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qid-'));
afterAll(() => fs.rmSync(dir, { recursive: true }));
const icerik = (olculer: string[], v: Record<string, string> = {}): AppIcerik => ({
  nesneler: olculer.map((metin, i) => ({ id: `n${i + 1}`, tip: i ? 'kpi' : 'barchart', baslik: `G${i + 1}`, sayfa: 'S', hiperkup: true, hesaplamaKosulu: true, kolon: 1, boyutlar: [], ifadeler: [{ yer: 'Ölçü', konum: 'Ölçü 1', metin }] })),
  degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [],
});
const yaz = (id: string, ic: AppIcerik, okundu = '1') => {
  jsonYaz(appYolu(dir, id), { surum: KAYIT_SURUMU, imza: 'i', okundu, icerik: ic });
  calistir({ dir, id, okundu, ayar: VARSAYILAN_AYAR });
};
const a = { id: 'a1', ad: 'Satış', stream: 'Şube', sahip: 'Ali', okundu: '1' };
const b = { id: 'b1', ad: 'Risk', stream: 'Genel', sahip: 'Ayşe', okundu: '1' };
yaz('a1', icerik(["Sum({<Yil={2025}, Durum={'A'}>} If(Match(Durum,'A','B'), Tutar))", "Max({<Yil=, Durum={'B'}>} Tutar, 2)", 'Max(Tutar) + Sum({<$(vF)>} Tutar)', 'Sum(Tutar'], { vF: "Kanal={'W*'}" }));
yaz('b1', icerik(['Max(Gizli)', 'Max(Gizli)']));
const d = new AramaDizini();
const ara = (x: Partial<IfadeAramaIstegi> = {}, appler = [a, b]) => d.sorgula({ dir, ayar: VARSAYILAN_AYAR, appler, istek: { gorunum: 'fn', secim: {}, ...x } });
const degerler = (x: Partial<IfadeAramaIstegi>, alan: string) => Object.fromEntries(ara({ alanlar: [alan], ...x }).alanlar[alan].l.map((y) => [y.ad ?? y.deger, y.sayi]));

describe('ifadelerde arama', () => {
  it('sayılar: kullanım, ifade, nesne, app, yazım', () => {
    const r = ara({ secim: { fn: ['Max'] } });
    expect(r.sayilar).toEqual({ kullanim: 4, ifade: 4, nesne: 4, app: 2, yazim: 3 });
    expect(r.satirlar.map((s) => s.metin.slice(s.bas, s.son))).toEqual(["Max({<Yil=, Durum={'B'}>} Tutar, 2)", 'Max(Tutar)', 'Max(Gizli)', 'Max(Gizli)']);
  });
  it('her alan kendi dışındaki seçimlere göre sayılır', () => {
    expect(degerler({ secim: { fn: ['Max'] } }, 'psay')).toEqual({ 1: 3, 2: 1, 3: 0 });
    expect(degerler({ secim: { fn: ['Max'], psay: ['2'] } }, 'psay')).toEqual({ 1: 3, 2: 1, 3: 0 });
    expect(degerler({ secim: { psay: ['2'] } }, 'fn')).toMatchObject({ Max: 1, If: 1, Sum: 0, Match: 0 });
    expect(degerler({ secim: { psay: ['2'] } }, 'app')).toEqual({ Satış: 2, Risk: 0 });
  });
  it('görülemeyen app değer listesinde bile görünmez', () => {
    const r = ara({ alanlar: ARAMA_ALANLARI.map((x) => x.id) }, [a]);
    expect(JSON.stringify(r)).not.toMatch(/Gizli|Risk|Ayşe|Genel/);
  });
  it('fonksiyon aranırken bütün koşul seçimlerine aynı koşul uymalı', () => {
    expect(ara({ secim: { kalan: ['Durum'] } }).sayilar.kullanim).toBe(2);
    expect(ara({ secim: { kalan: ['Durum'], kdeger: ["'B'"] } }).satirlar.map((s) => s.fn)).toEqual(['Max']);
    expect(ara({ secim: { kalan: ['Yil'], kdeger: ["'B'"] } }).sayilar.kullanim).toBe(0);
    expect(degerler({ secim: { kalan: ['Yil'] } }, 'ktur')).toEqual({ Statik: 1, 'Seçim kaldırma': 1 });
    expect(degerler({ secim: { kalan: ['Kanal'] } }, 'fn')).toMatchObject({ Sum: 1, '(fonksiyon dışı set)': 1, Max: 0 });
  });
  it('koşul görünümünde değişkendeki koşul tanımında bir kez sayılır', () => {
    const r = ara({ gorunum: 'kosul', alanlar: ['kalan'] });
    expect(r.alanlar.kalan.l.map((x) => [x.deger, x.sayi])).toEqual([['Durum', 2], ['Yil', 2], ['Kanal', 1]]);
    expect(r.satirlar.at(-1)).toMatchObject({ yer: 'Değişken tanımı', cagiran: 1, cagiranNesne: 1, kosul: { alan: 'Kanal', tur: 'Statik', deger: ["'W*'"] } });
    expect(r.satirlar.map((s) => s.metin.slice(s.bas, s.son))).toEqual(['Yil={2025}', "Durum={'A'}", 'Yil=', "Durum={'B'}", "Kanal={'W*'}"]);
  });
  it('aynı ifadede geçsin ve geçmesin', () => {
    expect(ara({ secim: { birlikte: ['Max', 'Sum'] } }).satirlar.map((s) => s.fn)).toEqual(['Max', 'Sum']);
    expect(ara({ secim: { fn: ['Sum'], haric: ['Max'] } }).sayilar.kullanim).toBe(1);
    expect(degerler({ secim: { birlikte: ['Sum'] } }, 'birlikte')).toEqual({ Sum: 5, If: 3, Match: 3, Max: 2 });
    expect(degerler({ secim: { haric: ['Sum'] } }, 'haric')).toEqual({ Sum: 0, Max: 3, If: 0, Match: 0 });
  });
  it('dışlanan değer seçilince yalnız çelişen seçim kalkar', () => {
    const r = ara({ secim: { app: ['b1'], tip: ['kpi'], ealan: ['Tutar'] }, son: { alan: 'ealan', deger: 'Tutar' } });
    expect(r.secim).toEqual({ tip: ['kpi'], ealan: ['Tutar'] });
    expect(r.sayilar.kullanim).toBe(3);
  });
  it('metin araması, listede arama, sayfalama, eksikler', () => {
    expect(ara({ q: 'match(durum' }).sayilar.ifade).toBe(1);
    expect(degerler({ ara: { fn: 'ma' } }, 'fn')).toEqual({ Max: 4, Match: 1 });
    expect(ara({ bas: 1, enCok: 2 }).satirlar).toHaveLength(2);
    expect(ara().eksik).toEqual([{ deger: 'Ayrıştırılamadı', sayi: 1 }]);
    expect(ara({ secim: { app: ['b1'] } }).eksik).toEqual([]);
  });
  it('yeniden okunan app yenilenir; dosyası hazır olmayan eski halini korur, hiç yoksa sayılır', () => {
    expect(ara({}, [{ ...b, okundu: '2' }]).sayilar.kullanim).toBe(2);
    yaz('b1', icerik(['Min(X)']), '2');
    expect(ara({}, [{ ...b, okundu: '2' }]).satirlar.map((s) => s.fn)).toEqual(['Min']);
    expect(fs.existsSync(kullanimYolu(dir, 'b1'))).toBe(true);
    expect(ara({}, [{ ...b, id: 'yok' }]).hazirlanan).toBe(1);
  });
});
