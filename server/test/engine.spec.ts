import * as http from 'http';
import type { AddressInfo } from 'net';
import { WebSocketServer } from 'ws';
import { QlikReddi } from '../src/auth/qlik-gorus';
import { loadConfig } from '../src/config';
import { QlikKaynagi } from '../src/qlik/engine';

/** Yerel sahte sunucu: Engine JSON-RPC + QRS + metadata aynı kapıda. Gerçek Qlik'in yerine geçmez; çağrı biçimini sınar. */
const cagri: { method: string; params: any }[] = [];
const istek: string[] = [];
/** Engine bağlantılarının X-Qlik-User başlığı */
const kimlik: string[] = [];
let srv: http.Server;
let taban = '';

const LISTE: Record<string, any> = {
  sheet: { qAppObjectList: { qItems: [{ qInfo: { qId: 's1', qType: 'sheet' }, qMeta: { title: 'Özet', published: true, approved: true } }, { qInfo: { qId: 'bozuk', qType: 'sheet' }, qMeta: { title: 'Bozuk', published: true, approved: true } }, { qInfo: { qId: 'ozel', qType: 'sheet' }, qMeta: { title: 'Kişisel', published: false, approved: false } }, { qInfo: { qId: 'top', qType: 'sheet' }, qMeta: { title: 'Topluluk', published: true, approved: false } }] } },
  measure: { qMeasureList: { qItems: [{ qInfo: { qId: 'm1' }, qMeta: { title: 'Tahsilat' } }] } },
  bookmark: { qBookmarkList: { qItems: [{ qInfo: { qId: 'b1' }, qMeta: { title: 'Açıklar', published: true, approved: true } }, { qInfo: { qId: 'b2' }, qMeta: { title: 'Benim', published: false } }] } },
  variable: { qVariableList: { qItems: [{ qName: 'vYil', qDefinition: '2026' }] } },
};
const AGAC = {
  qProperty: { qInfo: { qId: 's1', qType: 'sheet' }, qMetaDef: { title: 'Özet' }, cells: [{ name: 'k1' }] },
  qChildren: [{ qProperty: { qInfo: { qId: 'k1', qType: 'kpi' }, title: 'Kutu', qHyperCubeDef: { qDimensions: [], qMeasures: [{ qLibraryId: 'm1' }, { qDef: { qDef: 'Sum(If(' } }] } }, qChildren: [] }],
};
const nesne: Record<number, string> = {};
function yanit(m: { method: string; handle: number; params: any }): any {
  const p = m.params;
  const h = (t: string, id = t) => {
    const n = Object.keys(nesne).length + 2;
    nesne[n] = t;
    return { qReturn: { qType: t, qHandle: n, qGenericId: id, qGenericType: t } };
  };
  switch (m.method) {
    case 'OpenDoc': return h('Doc');
    case 'CreateSessionObject': {
      const d = (Array.isArray(p) ? p[0] : p.qProp) as any;
      const tur = d.qAppObjectListDef?.qType ?? (d.qMeasureListDef ? 'measure' : d.qVariableListDef ? 'variable' : d.qBookmarkListDef ? 'bookmark' : 'dimension');
      return h('GenericObject', `liste:${tur}`);
    }
    case 'GetBookmark': return h('GenericBookmark');
    case 'GetLayout': return !sonListe[m.handle] ? { qLayout: { qBookmark: { qStateData: [{ qStateName: '$', qFieldItems: [{ qDef: { qName: 'Musteri' }, qValues: [{ qText: 'Gizli Kişi' }], qValuesCount: 1 }] }] } } } : { qLayout: LISTE[sonListe[m.handle]] ?? {} };
    case 'GetMeasure': return h('GenericMeasure');
    case 'GetProperties': return { qProp: { qMeasure: { qDef: 'Sum(Tutar)' }, qMetaDef: { title: 'Tahsilat' } } };
    case 'GetObject': return h('GenericObject', Array.isArray(p) ? p[0] : p.qId);
    case 'GetFullPropertyTree': return { qPropEntry: AGAC };
    case 'CheckExpression': return { qErrorMsg: String(Array.isArray(p) ? p[0] : p.qExpr) === 'Sum(If(' ? 'Error in expression: ) expected' : '', qBadFieldNames: [], qDangerousFieldNames: [] };
    default: return { qSuccess: true };
  }
}
const sonListe: Record<number, string> = {};

beforeAll(async () => {
  srv = http.createServer((q, r) => {
    istek.push(`${q.method} ${q.url!.split('?')[0]}`);
    const gonder = (d: unknown, s = 200) => (r.writeHead(s, { 'content-type': 'application/json' }), r.end(JSON.stringify(d)));
    if (q.url!.startsWith('/qrs/app/full')) return gonder([{ id: 'a1', name: 'Pano', published: true, stream: { name: 'Operasyon' }, modifiedDate: '2026-12-30T08:00:00.000Z', lastReloadTime: '2026-12-30T07:00:00.000Z' }]);
    if (q.url!.startsWith('/qrs/app/object/full')) return gonder([{ id: 'o1', objectType: 'sheet', modifiedDate: '2026-12-29T08:00:00.000Z', modifiedByUserName: 'SIRKET\\ayse', app: { id: 'a1', name: 'Pano' } }, { id: 'o2', objectType: 'measure', modifiedDate: '2026-12-30T08:00:00.000Z', modifiedByUserName: 'INTERNAL\\sa_scheduler', app: { id: 'a1' } }]);
    if (q.url!.includes('/count')) return gonder({ value: q.url!.includes('/object/') ? 2 : 1 });
    // ilk yol yok, ikincisi var
    if (q.url!.startsWith('/api/v1/apps/a1/data/metadata')) return gonder({ fields: [{ name: 'Tutar', src_tables: ['Tahsilat', '$Syn 1'], cardinal: 10 }], tables: [{ name: 'Tahsilat', no_of_rows: 100 }, { name: '$Syn 1', no_of_rows: 5 }] });
    return gonder({}, 404);
  });
  const wss = new WebSocketServer({ server: srv });
  wss.on('connection', (s, q) => {
    const kim = String(q.headers['x-qlik-user']);
    kimlik.push(kim);
    if (kim.endsWith('lisanssiz')) s.send(JSON.stringify({ jsonrpc: '2.0', method: 'OnLicenseAccessDenied', params: {} }));
    s.on('message', (raw) => {
      const m = JSON.parse(String(raw));
      cagri.push({ method: m.method, params: m.params });
      if (m.method === 'GetObject' && (Array.isArray(m.params) ? m.params[0] : m.params.qId) === 'bozuk') return s.send(JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code: 2, message: 'Object not found' } }));
      if (m.method === 'GetDocList') {
        if (kim.endsWith('lisanssiz')) return;
        if (kim.endsWith('yasak')) return s.send(JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code: 5, message: 'Access denied' } }));
        return s.send(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { qDocList: [{ qDocId: 'a1' }] } }));
      }
      const result = yanit(m);
      if (m.method === 'CreateSessionObject') sonListe[result.qReturn.qHandle] = String(result.qReturn.qGenericId).slice(6);
      s.send(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
    });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  taban = `127.0.0.1:${(srv.address() as AddressInfo).port}`;
});
afterAll(() => {
  srv.closeAllConnections();
  srv.close();
});

it('app verisiz açılır; sayfa, ana ölçü, değişken, sözdizimi ve model okunur; Qlik\'te değişiklik yapan çağrı yoktur', async () => {
  const cfg = { ...loadConfig().ortamlar[0].qlik, qrsUrl: `http://${taban}`, engineUrl: `ws://${taban}`, timeoutMs: 5000 };
  const k = new QlikKaynagi(cfg);
  const { appler, uyari } = await k.liste();
  expect(uyari).toBeUndefined();
  expect(appler.map((a) => a.id)).toEqual(['a1']);
  // servis hesabı kişi sayılmaz
  expect(appler[0].degistiren).toBe('ayse');
  const ic = await k.tam(appler[0]);
  const ac = cagri.find((c) => c.method === 'OpenDoc')!.params;
  expect(Array.isArray(ac) ? ac[4] : ac.qNoData).toBe(true);
  expect(ic.degiskenler).toEqual([{ ad: 'vYil', tanim: '2026', sistem: undefined }]);
  // kişisel ve topluluk sayfaları hiç açılmaz; yayımlanmamış app'te bütün sayfalar okunur
  const acilan = () => cagri.splice(0).filter((c) => c.method === 'GetObject').map((c) => (Array.isArray(c.params) ? c.params[0] : c.params.qId));
  expect([ic.nesneler.map((n) => n.id), ic.disSayfa]).toEqual([['k1'], 2]);
  const cagrilar = [...cagri];
  expect(acilan()).toEqual(['s1', 'bozuk']);
  const taslak = await k.tam({ ...appler[0], stream: null });
  expect([acilan(), taslak.disSayfa, taslak.yerImleri.length]).toEqual([['s1', 'bozuk', 'ozel', 'top'], undefined, 2]);
  cagri.push(...cagrilar);
  expect(ic.nesneler.flatMap((n) => n.ifadeler.map((i) => i.metin))).toEqual(expect.arrayContaining(['Sum(Tutar)', 'Sum(If(']));
  expect(Object.keys(ic.sozdizimi!)).toEqual(['Sum(If(']);
  expect(ic.okunamayan?.sayi).toBe(1);
  expect(ic.model).toEqual({ tablolar: [{ ad: 'Tahsilat', satir: 100 }], alanlar: [{ ad: 'Tutar', tablolar: ['Tahsilat'], farkli: 10, sistem: undefined }] });
  // seçili değerin kendisi saklanmaz
  expect(ic.yerImleri).toEqual([{ id: 'b1', ad: 'Açıklar', aciklama: undefined, secimler: [{ durum: undefined, alan: 'Musteri', sayi: 1, arama: undefined }] }]);
  expect(JSON.stringify(ic)).not.toContain('Gizli');
  const izinli = /^(OpenDoc|Get\w+|CheckExpression|CreateSessionObject|DestroySessionObject)$/;
  expect(cagri.filter((c) => !izinli.test(c.method))).toEqual([]);
  expect(istek.every((x) => x.startsWith('GET '))).toBe(true);
});

it('kullanıcının app listesi kendi kimliğiyle sorulur; reddedilen kullanıcı servis kullanıcısına düşmez', async () => {
  const cfg = { ...loadConfig().ortamlar[0].qlik, headers: { 'x-qlik-user': 'UserDirectory=INTERNAL; UserId=sa_repository' }, qrsUrl: `http://${taban}`, engineUrl: `ws://${taban}`, timeoutMs: 3000 };
  const k = new QlikKaynagi(cfg);
  kimlik.length = 0;
  expect(await k.kullaniciAppleri({ dizin: 'SIRKET', ad: 'ali' })).toEqual(['a1']);
  await expect(k.kullaniciAppleri({ dizin: 'SIRKET', ad: 'lisanssiz' })).rejects.toThrow(QlikReddi);
  await expect(k.kullaniciAppleri({ dizin: 'SIRKET', ad: 'yasak' })).rejects.toThrow(QlikReddi);
  expect(kimlik).toEqual(['ali', 'lisanssiz', 'yasak'].map((x) => `UserDirectory=SIRKET; UserId=${x}`));
});
