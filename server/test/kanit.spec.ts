import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { kanitOku } from '../src/kural/kanit';

it('kanıt dosyası yoksa ya da bozuksa boş döner, nedeni yazar', () => {
  const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kanit-')), 'k.json');
  expect(kanitOku(d)).toEqual({ kosular: [], kurallar: {}, hata: 'kural-kanit.json bulunamadı' });
  fs.writeFileSync(d, '{"kosular":');
  expect(kanitOku(d).hata).toContain('okunamadı');
  fs.writeFileSync(d, '{"kosular":[],"kurallar":{"A1":{"kanit":[]}}}');
  expect(kanitOku(d)).toEqual({ kosular: [], kurallar: { A1: { kanit: [] } } });
});
