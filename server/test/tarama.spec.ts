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
    return icerik("Sum(If(Durum='a', X))");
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
  const cfg = loadConfig({ server: { dataDir: dir }, ortamlar: [{ id: 'prod', ad: 'Prod' }], tarama: { dakika: 0 }, auth: { mode: auth, session: { secretFile: path.join(dir, 'k') } } });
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
  expect(await dizin()).toMatchObject([{ id: 'n1', tip: 'barchart', b: [['A1', 'kritik', 1, 1]] }]);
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
  const cfg = loadConfig({ server: { dataDir: dir }, ortamlar: [{ id: 'prod', ad: 'Prod' }], tarama: { dakika: 0 }, auth: { mode: 'mock', yetkiFile: yetki, mockUsers: Object.fromEntries(['gel', 'onay', 'onay2', 'bakan'].map((u) => [`SIRKET\\${u}`, { sifre: 'x' }])), session: { secretFile: path.join(dir, 'k') } } });
  const m = await Test.createTestingModule({ imports: [AppModule.forConfig(cfg, () => k)] }).compile();
  app = m.createNestApplication({ logger: false });
  await app.init();
  await bekle();
  const bulgu = servis().sonuc('prod', 'a1')!.bulgular[0].id;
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

it('AD grubu yalnız kendi stream’ini görür, ayarı değiştiremez', async () => {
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
