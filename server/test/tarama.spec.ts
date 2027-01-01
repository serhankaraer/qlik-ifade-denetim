import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { loadConfig } from '../src/config';
import type { AppKaydi, Kaynak } from '../src/qlik/kaynak';
import { kapsamda, sonrakiOkuma, TaramaService } from '../src/tarama/tarama.service';
import type { AppIcerik, Sonuc } from '../src/tipler';

const icerik = (olcu: string): AppIcerik => ({
  nesneler: [{ id: 'n1', tip: 'barchart', baslik: 'Grafik', sayfa: 'S', hiperkup: true, hesaplamaKosulu: true, kolon: 1, boyutlar: [], ifadeler: [{ yer: 'Ölçü', etiket: 'Ö', metin: olcu }] }],
  degiskenler: [], anaOlculer: [], anaBoyutlar: [], yerImleri: [], modelHata: 'yok',
});
class Sahte implements Kaynak {
  readonly tur = 'mock' as const;
  cagri: string[] = [];
  hata?: string;
  ifade = "Sum(If(Durum='a', X))";
  /** Qlik'te kendi yetkisiyle görülenler; hata: yanıt alınamadı */
  gorulen: Record<string, string[] | Error> = {};
  sorulan: string[] = [];
  async kullaniciAppleri({ dizin, ad }: { dizin: string; ad: string }) {
    this.sorulan.push(`${dizin}\\${ad}`);
    const x = this.gorulen[ad] ?? [];
    if (x instanceof Error) throw x;
    return x;
  }
  appler: AppKaydi[] = [
    { id: 'a1', name: 'Bir', imza: 'i1', lastReloadTime: 't1', stream: { name: 'Operasyon' } },
    { id: 'a2', name: 'İki', imza: 'i1', lastReloadTime: 't1', stream: { name: 'Finans' } },
    { id: 'a3', name: 'Taslak', imza: 'i1', lastReloadTime: 't1' },
  ];
  async liste() {
    return { appler: this.appler.map((a) => ({ ...a })) };
  }
  async tam(a: AppKaydi) {
    this.cagri.push(`tam ${a.id}`);
    if (this.hata) throw new Error(this.hata);
    return icerik(this.ifade);
  }
  async hafif(a: AppKaydi, eski: AppIcerik) {
    this.cagri.push(`hafif ${a.id}`);
    return eski;
  }
}

let dir: string;
let app: INestApplication;
let k: Sahte;
const kur = async (auth: 'none' | 'mock' = 'none') => {
  const cfg = loadConfig({ qlik: { mode: 'mock' }, server: { dataDir: dir }, ortamlar: [{ id: 'prod', ad: 'Prod' }], tarama: { dakika: 0 }, auth: { mode: auth, session: { secretFile: path.join(dir, 'k') } } });
  const m = await Test.createTestingModule({ imports: [AppModule.forConfig(cfg, () => k)] }).compile();
  app = m.createNestApplication({ logger: false });
  await app.init();
  await bekle();
};
const servis = () => app.get(TaramaService);
const bekle = async () => {
  for (let i = 0; i < 100; i++) {
    await new Promise((r) => setTimeout(r, 5));
    const l = servis().appler('prod', () => true);
    if (l.tarama.sonOkuma && !l.tarama.kalan) return;
  }
};
const oku = async () => {
  k.cagri = [];
  await servis().listele('prod');
  await bekle();
  return k.cagri;
};
const get = async (u: string) => (await request(app.getHttpServer()).get(u)).body;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qid-'));
  k = new Sahte();
});
afterEach(async () => {
  await app?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

it('yalnız değişen app okunur; yalnız yüklenen app hafif okunur', async () => {
  await kur();
  expect(k.cagri.sort()).toEqual(['tam a1', 'tam a2']); // yayımlanmamış app kapsam dışı
  expect(await oku()).toEqual([]);
  k.appler[0].lastReloadTime = 't2';
  expect(await oku()).toEqual(['hafif a1']);
  k.appler[1].imza = 'i2';
  expect(await oku()).toEqual(['tam a2']);
  expect(await oku()).toEqual([]);
});

it('yeniden başlayınca diskteki kayıt kullanılır, silinen app temizlenir', async () => {
  await kur();
  await app.close();
  k.cagri = [];
  k.appler = k.appler.filter((a) => a.id !== 'a2');
  await kur();
  expect(k.cagri).toEqual([]);
  const l = await get('/api/appler?ortam=prod');
  expect(l.appler).toMatchObject([{ id: 'a1', durum: 'tamam', sayilar: { kritik: 1 } }]);
  expect(fs.readdirSync(path.join(dir, 'prod/app'))).toEqual(['a1.json']);
});

it('hata veren app her turda yeniden denenmez, değişince denenir', async () => {
  k.hata = 'Access denied';
  await kur();
  expect((await get('/api/appler')).appler[0]).toMatchObject({ durum: 'hata', hata: 'Access denied' });
  expect(await oku()).toEqual([]);
  k.hata = undefined;
  k.appler[0].imza = 'i2';
  expect(await oku()).toEqual(['tam a1']);
});

it('bilinçli işareti: onaya kadar hata sayılır, onaylanınca düşer, yeniden okumada kalır; ret ve kaldırma geri getirir', async () => {
  await kur();
  const s: Sonuc = await get('/api/denetim?ortam=prod&app=a1');
  const b = s.bulgular[0];
  const post = (islem: string, x: object = {}) => request(app.getHttpServer()).post('/api/karar').send({ ortam: 'prod', app: 'a1', bulgu: b.id, islem, ...x });
  const sayi = async () => (await get('/api/appler')).appler.find((a: { id: string }) => a.id === 'a1').sayilar;
  const dizin = async () => (await get('/api/arama?ortam=prod')).appler.a1;
  expect((await post('isaretle')).status).toBe(400);
  expect((await post('isaretle', { kapsam: 'nesne', not: 'böyle istendi' })).status).toBe(201);
  expect(await sayi()).toMatchObject({ kritik: 1, bilincli: 0, bekleyen: 1 });
  expect(await dizin()).toMatchObject([{ id: 'n1', tip: 'barchart', b: [['A1', 'kritik', 1, 1, 1, 'yuksek', 'kolay']] }]);
  await post('reddet', { not: 'olmaz' });
  expect(await sayi()).toMatchObject({ kritik: 1, bekleyen: 0 });
  expect((await post('onayla')).status).toBe(404);
  await post('isaretle', { kapsam: 'app', not: 'böyle istendi' });
  expect((await post('onayla')).status).toBe(201);
  expect(await sayi()).toMatchObject({ kritik: 0, bilincli: 1, bekleyen: 0 });
  expect(await dizin()).toBeUndefined();
  k.appler[0].imza = 'i2';
  await oku();
  expect(await sayi()).toMatchObject({ kritik: 0, bilincli: 1 });
  expect((await get('/api/denetim?ortam=prod&app=a1')).bulgular[0].bilincli).toMatchObject({ not: 'böyle istendi', durum: 'onayli' });
  await post('kaldir');
  expect(await sayi()).toMatchObject({ kritik: 1, bilincli: 0 });
  expect((await post('kaldir', { bulgu: 'yok' })).status).toBe(404);
});

it('roller: geliştirici işaretler, başka bir onaylayan onaylar', async () => {
  const yetki = path.join(dir, 'yetki.json');
  const satir = { ortamlar: ['*'], streamler: ['*'] };
  fs.writeFileSync(yetki, JSON.stringify({ kullanicilar: { gel: { ...satir, gelistirici: true }, onay: { ...satir, gelistirici: true, onaylayan: true }, onay2: { ...satir, onaylayan: true }, bakan: satir } }));
  const cfg = loadConfig({ qlik: { mode: 'mock' }, server: { dataDir: dir }, ortamlar: [{ id: 'prod', ad: 'Prod' }], tarama: { dakika: 0 }, auth: { mode: 'mock', yetkiFile: yetki, mockUsers: Object.fromEntries(['gel', 'onay', 'onay2', 'bakan'].map((u) => [`SIRKET\\${u}`, { sifre: 'x' }])), session: { secretFile: path.join(dir, 'k') } } });
  const m = await Test.createTestingModule({ imports: [AppModule.forConfig(cfg, () => k)] }).compile();
  app = m.createNestApplication({ logger: false });
  await app.init();
  await bekle();
  const bulgu = (await servis().sonuc('prod', 'a1'))!.bulgular[0].id;
  const yap = async (u: string, islem: string) => {
    const g = await request(app.getHttpServer()).post('/api/login').send({ kullanici: u, sifre: 'x' });
    return (await request(app.getHttpServer()).post('/api/karar').set('Cookie', g.headers['set-cookie']).send({ ortam: 'prod', app: 'a1', bulgu, islem, not: 'neden' })).status;
  };
  expect(await yap('bakan', 'isaretle')).toBe(403);
  expect(await yap('onay2', 'isaretle')).toBe(403);
  expect(await yap('onay', 'isaretle')).toBe(201);
  expect(await yap('gel', 'onayla')).toBe(403);
  expect(await yap('onay', 'onayla')).toBe(403);
  expect(await yap('onay2', 'onayla')).toBe(201);
  expect(await yap('bakan', 'kaldir')).toBe(403);
});

it('ayar değişince Qlik okunmadan yeniden denetlenir', async () => {
  await kur();
  k.cagri = [];
  const r = await request(app.getHttpServer()).post('/api/ayar').send({ kapali: ['A1', 'ZZ'], onem: { A2: 'yanlis' }, limit: { tabloKolon: -1, sabitAlan: 5 } });
  expect(r.body.ayar).toMatchObject({ kapali: ['A1', 'D11'], onem: {}, limit: { tabloKolon: 10, sabitAlan: 5 } });
  expect((await get('/api/denetim?app=a1')).bulgular).toEqual([]);
  expect(k.cagri).toEqual([]);
});

it('kullanıcı yalnız Qlik’te gördüğünü görür, ayarı değiştiremez', async () => {
  k.gorulen = { ekipa: ['A1', 'silinmis'] };
  await kur('mock');
  expect((await request(app.getHttpServer()).get('/api/appler')).status).toBe(401);
  const g = await request(app.getHttpServer()).post('/api/login').send({ kullanici: 'ekipa', sifre: 'deneme' });
  const c = g.headers['set-cookie'];
  const al = (u: string) => request(app.getHttpServer()).get(u).set('Cookie', c);
  expect((await al('/api/appler')).body.appler.map((a: { id: string }) => a.id)).toEqual(['a1']);
  expect((await al('/api/denetim?app=a2')).status).toBe(404);
  expect((await request(app.getHttpServer()).post('/api/ayar').set('Cookie', c).send({})).status).toBe(403);
});

it('kapsam ve zaman', () => {
  const t = { dakika: 5, paralel: 1, streamler: [], haricStreamler: ['ETL'], yayimlanmamis: false, appler: ['taslak'] };
  const a = (name: string, stream?: string) => kapsamda({ id: 'x', name, imza: '', stream: stream ? { name: stream } : null }, t);
  expect([a('A', 'Ops'), a('A', 'etl'), a('A'), a('Taslak')]).toEqual([true, false, false, true]);
  expect(new Date(sonrakiOkuma(Date.UTC(2026, 0, 1, 10, 3), 5)).toISOString()).toContain('10:05:00');
});

describe('yayımlanmamış app, yeniden okuma, ifade deneme', () => {
  const girisli = async (yetki: object, uyeler: string[], qlikDizini = '', ortam = 1) => {
    const f = path.join(dir, 'yetki.json');
    fs.writeFileSync(f, JSON.stringify({ kullanicilar: yetki }));
    const cfg = loadConfig({ qlik: { mode: 'mock' }, server: { dataDir: dir }, ortamlar: [{ id: 'prod', ad: 'Prod' }, { id: 'uat', ad: 'Uat' }].slice(0, ortam), tarama: { dakika: 0 }, auth: { mode: 'mock', qlikDizini, yetkiFile: f, mockUsers: Object.fromEntries(uyeler.map((u) => [`SIRKET\\${u}`, { sifre: 'x' }])), session: { secretFile: path.join(dir, 'k') } } });
    const m = await Test.createTestingModule({ imports: [AppModule.forConfig(cfg, () => k)] }).compile();
    app = m.createNestApplication({ logger: false });
    await app.init();
    await bekle();
    return async (u: string) => {
      const c = (await request(app.getHttpServer()).post('/api/login').send({ kullanici: u, sifre: 'x' })).headers['set-cookie'];
      return {
        al: (y: string) => request(app.getHttpServer()).get(y).set('Cookie', c),
        ver: (y: string, b: object) => request(app.getHttpServer()).post(y).set('Cookie', c).send({ ortam: 'prod', ...b }),
      };
    };
  };
  const satir = { ortamlar: ['prod'], streamler: ['*'], onaylayan: true };
  const idler = (r: { body: { appler: { id: string }[] } }) => r.body.appler.map((a) => a.id);

  it('Qlik’te gören, yönetici ve app id yazılan satır görür; stream yetkisi ve aynı ad yetmez', async () => {
    k.gorulen = { ali: ['a3'] };
    const gir = await girisli({ veli: { ...satir, appler: ['Taslak'] }, idli: { ortamlar: ['prod'], appler: ['a3'] }, yon: { ...satir, yonetici: true }, uzak: { ortamlar: ['test'] } }, ['ali', 'veli', 'idli', 'yon', 'uzak']);
    const [ali, veli, idli, yon] = [await gir('ali'), await gir('veli'), await gir('idli'), await gir('yon')];
    expect(k.cagri).not.toContain('tam a3');
    expect([idler(await ali.al('/api/yayimsiz')), idler(await veli.al('/api/yayimsiz')), idler(await idli.al('/api/yayimsiz')), idler(await yon.al('/api/yayimsiz'))]).toEqual([['a3'], [], ['a3'], ['a3']]);
    expect((await veli.ver('/api/oku', { app: 'a3' })).status).toBe(404);
    expect((await (await gir('uzak')).al('/api/yayimsiz?ortam=prod')).status).toBe(403);
    expect((await ali.ver('/api/oku', { app: 'a3' })).status).toBe(201);
    await bekle();
    expect(k.cagri).toContain('tam a3');
    const l = await ali.al('/api/appler');
    expect(l.body.appler).toMatchObject([{ id: 'a3', durum: 'tamam', yayimsiz: true, istek: true, sayilar: { kritik: 1 } }]);
    expect(idler(await veli.al('/api/appler')).sort()).toEqual(['a1', 'a2']);
    expect((await veli.al('/api/denetim?app=a3')).status).toBe(404);
    expect((await veli.ver('/api/dene', { app: 'a3', ifade: 'Sum(X)' })).status).toBe(404);
    expect((await veli.al('/api/arama')).body.appler.a3).toBeUndefined();
    const s = (await yon.al('/api/denetim?app=a3')).body;
    expect(s.yetki).toEqual({ isaretler: false, onaylar: false });
    expect((await yon.ver('/api/karar', { app: 'a3', bulgu: s.bulgular[0].id, islem: 'isaretle', not: 'x' })).status).toBe(403);
  });

  it('Qlik’teki yetki: satırsız kullanıcı da görür, satır app ve rol ekler, hariç tutar', async () => {
    k.gorulen = { ali: ['a1', 'a2'], veli: ['a1'], can: ['a1'] };
    const gir = await girisli({ veli: { ortamlar: ['prod'], appler: ['İki'], onaylayan: true }, can: { ortamlar: ['prod'], gelistirici: true, haricStreamler: ['Operasyon'] }, cem: { ortamlar: ['prod'], gelistirici: true } }, ['ali', 'veli', 'can', 'cem']);
    const [ali, veli] = [await gir('ali'), await gir('veli')];
    expect(idler(await ali.al('/api/appler')).sort()).toEqual(['a1', 'a2']);
    expect((await ali.al('/api/denetim?app=a1')).body.yetki).toEqual({ isaretler: false, onaylar: false });
    expect(idler(await veli.al('/api/appler')).sort()).toEqual(['a1', 'a2']);
    expect((await veli.al('/api/denetim?app=a1')).body.yetki.onaylar).toBe(false);
    expect((await veli.al('/api/denetim?app=a2')).body.yetki.onaylar).toBe(true);
    expect(idler(await (await gir('can')).al('/api/appler'))).toEqual([]);
    // Qlik'te hiçbir app görmeyen, satırı da app göstermeyen kullanıcı
    const cem = await gir('cem');
    expect((await cem.al('/api/me')).body.ortamlar).toEqual([]);
    expect((await cem.al('/api/appler')).status).toBe(403);
    expect(new Set(k.sorulan)).toEqual(new Set(['SIRKET\\ali', 'SIRKET\\veli', 'SIRKET\\can', 'SIRKET\\cem']));
    expect(k.sorulan).toHaveLength(4);
  });

  it('Qlik yetkisi alınamazsa yalnız yetki.json’daki app’ler ve nedeni görünür; dizin adı ayardan gelir', async () => {
    k.gorulen = { ali: new Error('ulaşılamadı'), veli: new Error('ulaşılamadı') };
    const gir = await girisli({ veli: { ortamlar: ['prod'], appler: ['a2'] } }, ['ali', 'veli'], 'BASKA');
    const r = await (await gir('ali')).al('/api/appler');
    expect(r.body).toMatchObject({ appler: [], yetkiHata: 'ulaşılamadı' });
    expect(idler(await (await gir('veli')).al('/api/appler'))).toEqual(['a2']);
    expect(k.sorulan).toEqual(['BASKA\\ali', 'BASKA\\veli']);
  });

  it('istenen app kendiliğinden yenilenmez, yeniden başlayınca kalır, yayımlanınca taranır, 7 gün sonra düşer', async () => {
    await kur();
    const iste = (id: string) => request(app.getHttpServer()).post('/api/oku').send({ ortam: 'prod', app: id });
    const a3 = async () => (await get('/api/appler')).appler.find((a: { id: string }) => a.id === 'a3');
    expect((await iste('a3')).status).toBe(201);
    await bekle();
    k.appler[2].imza = 'i2';
    expect(await oku()).toEqual([]);
    expect(await a3()).toMatchObject({ eski: true, durum: 'tamam' });
    await app.close();
    k.cagri = [];
    await kur();
    expect(k.cagri).toEqual([]);
    expect(await a3()).toMatchObject({ eski: true, istek: true });
    k.appler[2].stream = { name: 'Finans' };
    expect(await oku()).toEqual(['tam a3']);
    expect(await a3()).not.toHaveProperty('istek');
    k.appler[2].stream = undefined;
    await oku();
    expect(await a3()).toBeUndefined();
    await iste('a3');
    await bekle();
    expect(await a3()).toBeDefined();
    await app.close();
    fs.writeFileSync(path.join(dir, 'prod/istekler.json'), JSON.stringify({ a3: new Date(Date.now() - 8 * 86400_000).toISOString() }));
    await kur();
    expect(await a3()).toBeUndefined();
    expect(fs.existsSync(path.join(dir, 'prod/app/a3.json'))).toBe(false);
  });

  it('yeniden oku: değişmemiş app baştan okunur, üst üste istek bir kez okutur, hatadan sonra hemen dener', async () => {
    await kur();
    k.cagri = [];
    const iste = (id: string) => request(app.getHttpServer()).post('/api/oku').send({ ortam: 'prod', app: id });
    servis().okut('prod', 'a1', () => true);
    servis().okut('prod', 'a1', () => true);
    await bekle();
    expect(k.cagri).toEqual(['tam a1']);
    k.hata = 'kapalı';
    await iste('a1');
    await bekle();
    expect((await get('/api/appler')).appler[0]).toMatchObject({ durum: 'hata', hata: 'kapalı' });
    expect((await get('/api/denetim?app=a1')).bulgular).toHaveLength(1); // eski sonuç kalır
    k.hata = undefined;
    await iste('a1');
    await bekle();
    expect((await get('/api/appler')).appler[0]).toMatchObject({ durum: 'tamam' });
    expect((await iste('yok')).status).toBe(404);
  });

  it('ifade denemesi: app’in öteki ifadeleriyle karşılaştırır, sonucu ve sayıları değiştirmez, Qlik’e gitmez', async () => {
    await kur();
    const once = await get('/api/appler');
    k.cagri = [];
    const dene = (b: object) => request(app.getHttpServer()).post('/api/dene').send({ ortam: 'prod', app: 'a1', ...b });
    const s: Sonuc = (await dene({ ifade: "=Sum(If(Durum='a',  X))/Sum(Y/100)" })).body;
    expect(s.bulgular.map((b) => b.kural)).toEqual(expect.arrayContaining(['A1', 'D16']));
    expect(s.bulgular.every((b) => s.ifadeler[b.ifade!].nesneId === b.nesneId)).toBe(true);
    const c = (await dene({ ifade: "sum( If(Durum='a',X) )" })).body as Sonuc;
    expect(c.bulgular.find((b) => b.kural === 'G1')).toMatchObject({ ilgili: ['n1'] });
    expect(c.nesneler.map((n) => n.id)).toContain('n1');
    expect((await dene({ ifade: "Year(Tarih)&'-'&Week(Tarih)", yer: 'Boyut' })).body.bulgular.map((b: { kural: string }) => b.kural)).toContain('D13');
    expect((await dene({ ifade: 'Sum(X' })).body.bulgular[0]).toMatchObject({ onem: 'cozulemedi' });
    expect((await dene({ ifade: '  ' })).status).toBe(400);
    expect(await get('/api/appler')).toEqual(once);
    expect(k.cagri).toEqual([]);
  });
});

it('onaylı işaret ifade değişince sayılara döner; onaylayanın gördüğü yazım eskiyse karar alınmaz', async () => {
  await kur();
  const al = async () => (await get('/api/denetim?app=a1')).bulgular.find((b: { kural: string }) => b.kural === 'A1');
  const post = (islem: string, x: object = {}) => al().then((b) => request(app.getHttpServer()).post('/api/karar').send({ ortam: 'prod', app: 'a1', bulgu: b.id, islem, not: 'n', ...x }));
  const degis = async (ifade: string) => ((k.ifade = ifade), (k.appler[0].imza += 'x'), oku());
  await post('isaretle');
  await post('onayla', { ozet: (await al()).bilincli.ozet });
  const sayi = async () => (await get('/api/appler')).appler[0].sayilar;
  expect(await sayi()).toMatchObject({ kritik: 0, bilincli: 1 });
  const eski = (await al()).bilincli.ozet;
  await degis("Sum(If(Durum='a', X))*2");
  expect(await sayi()).toMatchObject({ kritik: 1, bilincli: 0, bekleyen: 1 });
  expect((await post('onayla', { ozet: eski })).status).toBe(409);
  expect((await post('onayla', { ozet: (await al()).bilincli.ozet })).status).toBe(201);
  expect(await sayi()).toMatchObject({ kritik: 0, bilincli: 1, bekleyen: 0 });
  await app.close();
  await kur();
  expect(await sayi()).toMatchObject({ kritik: 0, bilincli: 1 });
});

it('denetim sonucu diskte saklanır; ayar değişince, app yeniden okununca ya da dosya bozulunca yeniden hesaplanır', async () => {
  const f = path.join(dir, 'prod/sonuc/a1.json');
  const kural = async () => (await get('/api/denetim?app=a1')).bulgular.map((b: { kural: string }) => b.kural);
  await kur();
  await app.close();
  // diskteki sonucun okunduğu, içindeki değişiklikten anlaşılır
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll('"kural":"A1"', '"kural":"A2"'));
  await kur();
  expect(await kural()).toEqual(['A2']);
  await request(app.getHttpServer()).post('/api/ayar').send({ kapali: ['D16'] });
  expect(await kural()).toEqual(['A1']);
  k.ifade = 'Sum(X)';
  k.appler[0].imza = 'i2';
  await oku();
  expect(await kural()).toEqual([]);
  await app.close();
  fs.writeFileSync(f, 'bozuk');
  k.appler = k.appler.filter((a) => a.id !== 'a2');
  await kur();
  expect(await kural()).toEqual([]);
  expect(fs.readdirSync(path.join(dir, 'prod/sonuc'))).toEqual(['a1.json']);
});
