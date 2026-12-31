import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { AccessPolicy, appGorur, appRolu, ortamGorur, type YetkiKurali } from '../src/auth/access';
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
