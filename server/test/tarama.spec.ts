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
  degiskenler: [], anaOlculer: [], anaBoyutlar: [], modelHata: 'yok',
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

it('bilinçli işareti sayıdan düşer, yeniden okumada kalır, kaldırılabilir', async () => {
  await kur();
  const s: Sonuc = await get('/api/denetim?ortam=prod&app=a1');
  const b = s.bulgular[0];
  const post = (x: object) => request(app.getHttpServer()).post('/api/karar').send({ ortam: 'prod', app: 'a1', bulgu: b.id, ...x });
  expect((await post({ kapsam: 'nesne', not: 'böyle istendi' })).status).toBe(201);
  const sayi = async () => (await get('/api/appler')).appler.find((a: { id: string }) => a.id === 'a1').sayilar;
  expect(await sayi()).toMatchObject({ kritik: 0, bilincli: 1 });
  k.appler[0].imza = 'i2';
  await oku();
  expect(await sayi()).toMatchObject({ kritik: 0, bilincli: 1 });
  expect((await get('/api/denetim?ortam=prod&app=a1')).bulgular[0].bilincli.not).toBe('böyle istendi');
  await post({ kaldir: true });
  expect(await sayi()).toMatchObject({ kritik: 1, bilincli: 0 });
  expect((await post({ bulgu: 'yok' })).status).toBe(404);
});

it('ayar değişince Qlik okunmadan yeniden denetlenir', async () => {
  await kur();
  k.cagri = [];
  const r = await request(app.getHttpServer()).post('/api/ayar').send({ kapali: ['A1', 'ZZ'], onem: { A2: 'yanlis' }, limit: { tabloKolon: -1, sabitAlan: 5 } });
  expect(r.body.ayar).toMatchObject({ kapali: ['A1'], onem: {}, limit: { tabloKolon: 10, sabitAlan: 5 } });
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
  expect((await al('/api/csv?app=a2')).status).toBe(404);
  expect((await request(app.getHttpServer()).post('/api/ayar').set('Cookie', c).send({})).status).toBe(403);
});

it('csv: ifade Excel formülü olarak açılmaz', async () => {
  await kur();
  const r = await request(app.getHttpServer()).get('/api/csv?app=a1');
  expect(r.text).toContain('"A1"');
  const { hucre } = await import('../src/api/csv');
  expect(hucre('=Sum(X)')).toBe(`"'=Sum(X)"`);
});

it('kapsam ve zaman', () => {
  const t = { dakika: 5, paralel: 1, streamler: [], haricStreamler: ['ETL'], yayimlanmamis: false, appler: ['taslak'] };
  const a = (name: string, stream?: string) => kapsamda({ id: 'x', name, imza: '', stream: stream ? { name: stream } : null }, t);
  expect([a('A', 'Ops'), a('A', 'etl'), a('A'), a('Taslak')]).toEqual([true, false, false, true]);
  expect(new Date(sonrakiOkuma(Date.UTC(2026, 0, 1, 10, 3), 5)).toISOString()).toContain('10:05:00');
});
