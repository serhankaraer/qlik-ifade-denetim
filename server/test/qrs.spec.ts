import { loadConfig } from '../src/config';
import { QrsListesi } from '../src/qlik/qrs';

const APP = { id: 'a1', name: 'Pano', modifiedDate: '2026-12-30T08:00:00.000Z' };
const nesne = (t: string) => ({ id: 'o1', objectType: 'sheet', modifiedDate: t, app: { id: 'a1' } });
/** nesne: isteğe göre dizi ya da hata */
function kur(cevap: (filtre: string | null) => unknown[]) {
  const istek: string[] = [];
  const l = new QrsListesi(loadConfig().ortamlar[0].qlik, async (yol) => {
    istek.push(yol);
    const u = new URL(yol, 'http://x');
    const json = (x: unknown) => ({ status: 200, text: JSON.stringify(x) });
    if (u.pathname === '/qrs/app/full') return json([APP]);
    if (u.pathname === '/qrs/app/count') return json({ value: 1 });
    if (u.pathname === '/qrs/app/object/count') return json({ value: -1 });
    return json(cevap(u.searchParams.get('filter')));
  });
  return { l, istek, nesneIstegi: () => istek.filter((x) => x.startsWith('/qrs/app/object/full')).length };
}
const zaman = () => {
  throw new Error('Zaman aşımı');
};

it('tek istek olmuyorsa türlere bölünür; uyarı çıkmaz', async () => {
  const { l } = kur((f) => (!f ? zaman() : /'sheet'/.test(f) ? [nesne('t1')] : []));
  const a = await l.oku();
  expect(a.uyari).toBeUndefined();
  expect(a.appler[0].imza).not.toMatch(/^m/);
});
it('sonradan hata: son bilinen değişiklik zamanları kullanılır, app yeniden okunmaz', async () => {
  let bozuk = false;
  const { l } = kur(() => (bozuk ? zaman() : [nesne('t1')]));
  const a = await l.oku();
  bozuk = true;
  const b = await l.oku();
  expect(b.uyari).toBeUndefined();
  expect(b.appler[0].imza).toBe(a.appler[0].imza);
});
it('hiç okunamıyorsa app kaydının değişiklik zamanı kullanılır ve nesne listesi her turda istenmez', async () => {
  const { l, nesneIstegi } = kur(zaman);
  const a = await l.oku();
  expect(a.uyari).toContain('Zaman aşımı');
  expect(a.appler[0].imza).toBe(`m${APP.modifiedDate}`);
  const n = nesneIstegi();
  expect((await l.oku()).uyari).toContain('Zaman aşımı');
  expect(nesneIstegi()).toBe(n);
});
it('denetlenmeyen sayfadaki değişiklik app’i yeniden okutmaz; yayımlanmamış app’te okutur', async () => {
  let t = 't1';
  const imza = async (stream: object | null) => {
    const l = new QrsListesi(loadConfig().ortamlar[0].qlik, async (yol) => {
      const u = new URL(yol, 'http://x').pathname;
      return { status: 200, text: JSON.stringify(u === '/qrs/app/full' ? [{ ...APP, stream }] : u.endsWith('/count') ? { value: 1 } : [{ ...nesne(t), approved: false }]) };
    });
    return (await l.oku()).appler[0].imza;
  };
  const [a, b] = [await imza({ name: 'S' }), await imza(null)];
  t = 't2';
  expect([(await imza({ name: 'S' })) === a, (await imza(null)) === b]).toEqual([true, false]);
});
