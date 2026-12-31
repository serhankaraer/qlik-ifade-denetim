import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { AccessPolicy, appGorur, appRolu, ortamGorur, type YetkiKurali } from '../src/auth/access';
import { QlikGorusu, qlikKimligi, QlikReddi } from '../src/auth/qlik-gorus';
import { loadConfig } from '../src/config';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yetki-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
function kur(d: { gruplar?: Record<string, YetkiKurali>; kullanicilar?: Record<string, YetkiKurali> } | string) {
  const f = path.join(dir, `${n++}.json`);
  fs.writeFileSync(f, typeof d === 'string' ? d : JSON.stringify(d));
  const p = new AccessPolicy({ ...loadConfig().auth, mode: 'ldap', yetkiFile: f });
  return { f, gorur: (u: string, g: string[], ortam: string, ad: string, stream?: string) => appGorur(p.forUser(u, g), ortam, { id: `id-${ad}`, ad, stream }), p };
}

it('stream ve app bazında; harici olanlar düşer', () => {
  const { gorur } = kur({ gruplar: { G: { ortamlar: ['prod'], streamler: ['Ops', 'Risk'], appler: ['Karne', 'Gizli', 'id-Tek'], haricStreamler: ['Risk'], haricAppler: ['Gizli'] } } });
  const g = (ad: string, s?: string) => gorur('SIRKET\\ali', ['g'], 'prod', ad, s);
  expect(g('Pano', 'OPS')).toBe(true);
  expect(g('Gizli', 'Ops')).toBe(false);
  expect(g('Karne', 'Risk')).toBe(true);
  expect(g('Baska', 'Risk')).toBe(false);
  expect(g('Tek')).toBe(true);
  expect(g('Taslak')).toBe(false);
});
it('kurallar birleşir ama ortam ile stream karışmaz', () => {
  const { gorur, p } = kur({ gruplar: { A: { ortamlar: ['prod'], streamler: ['Ops'] }, B: { ortamlar: ['test'], streamler: ['*'] } } });
  expect(gorur('x', ['A', 'B'], 'test', 'Pano', 'Finans')).toBe(true);
  expect(gorur('x', ['A', 'B'], 'prod', 'Pano', 'Finans')).toBe(false);
  expect(ortamGorur(p.forUser('x', ['A']), 'test')).toBe(false);
});
it('kullanıcıya özel satır; etki alanı yazıldıysa tutmalı', () => {
  const { gorur } = kur({ kullanicilar: { Ali: { ortamlar: ['*'], appler: ['Pano'] }, 'DIGER\\veli': { ortamlar: ['*'], streamler: ['*'] } } });
  expect(gorur('SIRKET\\ali', [], 'prod', 'Pano', 'Ops')).toBe(true);
  expect(gorur('SIRKET\\ali', [], 'prod', 'Karne', 'Ops')).toBe(false);
  expect(gorur('SIRKET\\veli', [], 'prod', 'Pano', 'Ops')).toBe(false);
});
it('grubu olmayan ya da bozuk dosya: hiçbir şey görünmez; dosya değişince yeniden okunur', () => {
  const { gorur, f } = kur('{ bozuk');
  expect(gorur('ali', ['G'], 'prod', 'Pano', 'Ops')).toBe(false);
  fs.writeFileSync(f, JSON.stringify({ gruplar: { G: { ortamlar: ['*'], streamler: ['*'] } } }));
  fs.utimesSync(f, new Date(), new Date(Date.now() + 5000));
  expect(gorur('ali', ['G'], 'prod', 'Pano', 'Ops')).toBe(true);
  expect(gorur('ali', ['H'], 'prod', 'Pano', 'Ops')).toBe(false);
});
it('rol yalnız onu veren satırın app’lerinde geçer; yönetici ikisini de taşır', () => {
  const { p } = kur({ gruplar: { G: { ortamlar: ['*'], streamler: ['Ops'], gelistirici: true }, O: { ortamlar: ['*'], streamler: ['*'], onaylayan: true }, Y: { ortamlar: ['*'], streamler: ['*'], yonetici: true } } });
  const rol = (g: string[], stream: string) => appRolu(p.forUser('x', g), 'prod', { id: '1', ad: 'P', stream });
  expect(rol(['G', 'O'], 'Finans')).toEqual({ isaretler: false, onaylar: true });
  expect(rol(['G'], 'Ops')).toEqual({ isaretler: true, onaylar: false });
  expect(rol(['G'], 'Finans')).toEqual({ isaretler: false, onaylar: false });
  expect(rol(['Y'], 'Finans')).toEqual({ isaretler: true, onaylar: true });
});
it('Qlik’te görülen app’ler: hariç tutulan düşer, rol satırı hepsinde geçer, bozuk dosyada hiçbiri görünmez', () => {
  const q = { prod: new Set(['1', '2']) };
  const app = (id: string, stream?: string, ek = {}) => ({ id, ad: `Ad${id}`, stream, ...ek });
  const { p } = kur({ gruplar: { H: { ortamlar: ['prod'], haricAppler: ['Ad1'] }, E: { ortamlar: ['prod'], appler: ['Ad1'] }, R: { ortamlar: ['prod'], gelistirici: true }, U: { ortamlar: ['uat'], haricAppler: ['*'], onaylayan: true } } });
  const a = (...g: string[]) => p.forUser('x', g, q);
  expect([appGorur(a(), 'prod', app('1', 'S')), appGorur(a(), 'uat', app('1', 'S')), appGorur(a(), 'prod', app('3', 'S'))]).toEqual([true, false, false]);
  expect([appGorur(a('H'), 'prod', app('1')), appGorur(a('H'), 'prod', app('2')), appGorur(a('H', 'E'), 'prod', app('1')), appGorur(a('U'), 'prod', app('1'))]).toEqual([false, true, true, true]);
  expect(appGorur(a(), 'prod', app('2', undefined, { yayimsiz: true, istek: true }))).toBe(true);
  expect(appRolu(a('R', 'U'), 'prod', app('1', 'S'))).toEqual({ isaretler: true, onaylar: false });
  expect(appRolu(a('R'), 'prod', app('3', 'S'))).toEqual({ isaretler: false, onaylar: false });
  expect([ortamGorur(a(), 'prod'), ortamGorur(a('R', 'U'), 'uat')]).toEqual([true, false]);
  expect(appGorur(kur('{ bozuk').p.forUser('x', [], q), 'prod', app('1', 'S'))).toBe(false);
});
it('Qlik listesi: aralıkla sorulur, kesintide eskisi kalır, reddedilince ya da bir gün sonra düşer', async () => {
  let yanit: string[] | Error = ['A'];
  let n = 0;
  const g = new QlikGorusu(async () => {
    n++;
    if (yanit instanceof Error) throw yanit;
    return yanit;
  });
  const dk = 60_000;
  const t = 1e12;
  await Promise.all([g.al('x', t), g.al('X', t)]);
  expect([(await g.al('x', t + 4 * dk)).idler, n]).toEqual([new Set(['a']), 1]);
  yanit = new Error('kesinti');
  // eldeki liste yeni: beklenmez, yenisi arkada sorulur
  expect(await g.al('x', t + 6 * dk)).toEqual({ idler: new Set(['a']), hata: undefined });
  await new Promise((r) => setImmediate(r));
  expect(await g.al('x', t + 6 * dk + 1000)).toEqual({ idler: new Set(['a']), hata: 'kesinti' });
  expect(n).toBe(2);
  expect((await g.al('x', t + 25 * 60 * dk)).idler).toBeUndefined();
  yanit = ['b'];
  expect(await g.al('x', t + 26 * 60 * dk)).toEqual({ idler: new Set(['b']), hata: undefined });
  yanit = new QlikReddi('lisans yok');
  expect((await g.al('x', t + 27 * 60 * dk)).idler).toBeUndefined();
});
it('Qlik listesi: Qlik yanıt vermiyorken bilinen liste beklemeden döner; hiç liste yoksa ve liste eskidiyse beklenir', async () => {
  let ver: (x: string[]) => void = () => undefined;
  let boz: (e: Error) => void = () => undefined;
  const g = new QlikGorusu(() => new Promise((a, b) => ([ver, boz] = [a, b])));
  const bekler = async (p: Promise<unknown>) => (await Promise.race([p.then(() => 'geldi'), new Promise((r) => setTimeout(() => r('bekliyor'), 5))])) === 'bekliyor';
  const dk = 60_000;
  const t = 1e12;
  const ilk = g.al('x', t);
  expect(await bekler(ilk)).toBe(true);
  ver(['a']);
  await ilk;
  expect(await bekler(g.al('x', t + 6 * dk))).toBe(false);
  ver(['a']);
  await new Promise((r) => setImmediate(r));
  const eski = g.al('x', t + 60 * dk);
  expect(await bekler(eski)).toBe(true);
  boz(new Error('kesinti'));
  await eski;
  expect(await bekler(g.al('x', t + 62 * dk))).toBe(false);
});
it('kimlik ve giriş kipi', () => {
  expect(qlikKimligi('SIRKET\\ali')).toEqual({ dizin: 'SIRKET', ad: 'ali' });
  expect(qlikKimligi('SIRKET\\ali', 'AD').dizin).toBe('AD');
  for (const x of ['', 'ali', 'S\\a; UserId=b', 'S\\a\r\nX: y']) expect(() => qlikKimligi(x)).toThrow(QlikReddi);
  const kip = (mode: string, q: string) => loadConfig({ qlik: { mode: q }, auth: { mode } }).auth;
  expect([kip('none', 'qlik').mode, kip('mock', 'qlik').mode, kip('none', 'mock').mode, kip('mock', 'mock').mode]).toEqual(['ldap', 'ldap', 'none', 'mock']);
  expect(kip('none', 'qlik').reddedilen).toBe('none');
});
