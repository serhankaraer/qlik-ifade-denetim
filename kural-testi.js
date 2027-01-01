#!/usr/bin/env node
/**
 * Kural testi: örnek veriyi GEÇİCİ bir app'e yükler, test ifadelerini çalıştırır, sonucu ekrana ve dosyaya yazar.
 * Geçici app (session app) yalnız bu bağlantı boyunca bellekte yaşar; QMC'de ve hub'da görünmez.
 * Var olan app'leri değiştirmez; yalnız --app ile verdiğiniz app'i açar.
 *
 * test-veri.qvs, testler.json ve bu dosya qlik-ifade-denetim klasöründe (baglanti-test.js'in yanında) olmalı.
 *
 *   npm run build
 *   node kural-testi.js test 0               yalnız doğruluk testleri (hız testi yok)
 *   node kural-testi.js test 1000000         1 milyon satırla hız testi de
 *   node kural-testi.js test                 satır sayısı 5.000.000
 *   node kural-testi.js test --app <app id>  script'i Qlik'te ELLE yüklediğiniz app'te ölçer; app'e bir şey yazmaz
 *   node kural-testi.js test 5000000 --test 2   ikinci test: ilkinde ölçülmeyen kurallar (testler2.json, test-veri2.qvs)
 *
 * İki testi birden koşup önceki Qlik sürümüyle karşılaştırmak için: surum-testi.js
 *
 * Yüklemeden sonra her tablonun satır sayısı denetlenir. Eksik tablo varsa test başlamaz.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const kok = process.env.IFADE_DENETIM || __dirname;
const dist = path.join(kok, 'server', 'dist');
if (!fs.existsSync(path.join(dist, 'config.js'))) {
  console.error('Bu dosyayı qlik-ifade-denetim klasörüne koyun ve önce derleyin: npm run build');
  process.exit(1);
}
const iste = (m) => require(require.resolve(m, { paths: [path.join(kok, 'server'), kok] }));
const { loadConfig } = require(path.join(dist, 'config.js'));
const { sertifikaOku, kullaniciBasligi } = require(path.join(dist, 'qlik', 'istek.js'));
const enigma = iste('enigma.js');
const WebSocket = iste('ws');

const satirlar = [];
/** Aynı sonuçlar, programların okuyacağı biçimde (surum-testi.js karşılaştırır) */
const yapi = { dogruluk: {}, hiz: {} };
const yuvarla = (x) => (typeof x === 'number' ? Math.round(x * 1e6) / 1e6 : x);
const yaz = (x = '') => (console.log(x), satirlar.push(x));
const TEKRAR = 5;
const sayi = (x) => (x === null ? 'boş' : typeof x === 'number' ? String(Math.round(x * 1e6) / 1e6).replace('.', ',') : String(x));
const esit = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-4 : a === b);
const ortanca = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const bekle = (n) => new Promise((r) => setTimeout(r, n));
const bin = (n) => Number(n).toLocaleString('tr-TR');
const ms = () => Number(process.hrtime.bigint()) / 1e6;
const sureli = (p, dk, ad) => {
  let t;
  return Promise.race([p, new Promise((_, r) => (t = setTimeout(() => r(new Error(`${ad} ${dk} dakikada bitmedi`)), dk * 60000)))]).finally(() => clearTimeout(t));
};

/** Hücre: sayı, metin ya da null */
const hucre = (c) => (!c || c.qIsNull ? null : typeof c.qNum === 'number' && Number.isFinite(c.qNum) ? c.qNum : c.qText === undefined || c.qText === '' || c.qText === '-' ? null : c.qText);

/** testler.json anaOlcu: geçici app'te oluşturulan master measure'lar, ad -> kimlik. Ölçüde 'ana:Ad' yazılınca nesne ona bağlanır */
const anaKimlik = {};
async function anaOlcuKur(doc, l) {
  for (const [ad, qDef] of Object.entries(l || {})) {
    const o = await doc.createMeasure({ qInfo: { qType: 'measure' }, qMeasure: { qLabel: ad, qDef, qGrouping: 'N', qExpressions: [], qActiveExpression: 0 }, qMetaDef: { title: ad, description: '', tags: [] } });
    anaKimlik[ad] = o.id;
  }
}

async function kup(doc, { boyut = [], olcu, bosGizle, toplamTuru, renk }, satir = 200) {
  // 'bicim:' ile başlayan ölçü aynı hesaplamayı başka sayı biçimiyle ister
  const bicimli = olcu.map((m) => m.startsWith('bicim:'));
  olcu = olcu.map((m) => m.replace(/^bicim:/, ''));
  const o = await doc.createSessionObject({
    qInfo: { qType: 'kural-testi' },
    qHyperCubeDef: {
      qDimensions: boyut.map((b) => ({ qDef: { qFieldDefs: [b], qSortCriterias: [{ qSortByNumeric: 1, qSortByAscii: 1 }] }, qNullSuppression: !!bosGizle })),
      qMeasures: olcu.map((m, i) => ({ ...(m.startsWith('ana:') ? { qLibraryId: anaKimlik[m.slice(4)] } : {}), qDef: { ...(m.startsWith('ana:') ? {} : { qDef: m }), ...(bicimli[i] ? { qNumFormat: { qType: 'F', qnDec: 2, qUseThou: 1, qFmt: '#.##0,00', qDec: ',', qThou: '.' } } : {}), ...(toplamTuru ? { qAggrFunc: toplamTuru } : {}) }, ...(renk && !i ? { qAttributeExpressions: [{ qExpression: renk }] } : {}) })),
      qInitialDataFetch: [{ qTop: 0, qLeft: 0, qWidth: boyut.length + olcu.length, qHeight: satir }],
      qSuppressZero: false,
      qSuppressMissing: false,
    },
  });
  try {
    return (await o.getLayout()).qHyperCube;
  } finally {
    await doc.destroySessionObject(o.id).catch(() => undefined);
  }
}

/** Script'in oluşturması gereken tablolar ve satır sayıları */
const KUCUK = { Satis: 6, SonDurum: 4, Kod: 3, KodMetin: 3, UzunNo: 2, Saatli: 2, Hafta: 4, Kart: 3, Hareket: 3, MusteriG: 3, SiparisG: 4, Izin: 3, Siralama: 4, Sehir: 4, Kur: 1, Kurus: 999999 };
const buyuk = (n) => ({ Sayac: 5000, UrunB: 5000, Kategori: 2500, Bolum: 1250, SiparisB: Math.ceil(n / 4), Detay: n, Karisik: n, Sirali: n });
/** testler2.json tabloları kendisi tarif eder; ilk testinki yukarıdadır. 'N' satır sayısı, '>0' dolu olsun yeter */
const satirCoz = (o, n) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { N: n, 'N/4': Math.ceil(n / 4), 'N*2': 2 * n }[v] ?? v]));
const beklenenTablolar = (t, n, hizVar) => ({ ...(t.tablolar ? t.tablolar.dogruluk : KUCUK), ...(hizVar ? (t.tablolar ? satirCoz(t.tablolar.hiz, n) : buyuk(n)) : {}) });
const HIZ_SEKMESI = '///$tab Hiz';

async function tablolar(doc) {
  const r = await doc.getTablesAndKeys({ qcx: 1000, qcy: 1000 }, { qcx: 0, qcy: 0 }, 30, true, false);
  return Object.fromEntries((r.qtr || []).map((t) => [t.qName, t.qNoOfRows]));
}
/** Tabloları yazar; eksik ya da satır sayısı tutmayan tabloların listesini döndürür */
function tabloDenetle(var_, olmali) {
  const kotu = [];
  yaz('=== YÜKLENEN TABLOLAR ===');
  for (const [ad, n] of Object.entries(olmali)) {
    const g = var_[ad];
    const ok = n === '>0' ? g > 0 : g === n;
    if (!ok) kotu.push(ad);
    yaz(`${ok ? 'TAMAM ' : 'EKSİK '} ${ad.padEnd(10)} ${(g === undefined ? 'tablo yok' : `${bin(g)} satır`).padStart(18)}${ok ? '' : `   (olması gereken ${n === '>0' ? 'dolu tablo' : bin(n)})`}`);
  }
  yaz();
  return kotu;
}

/** Script'i geçici app'e yükler. Yükleme sürerken Qlik'in ilerleme ve hata iletilerini toplar. */
async function yukle(g, doc, script, eski = false) {
  await doc.setScript(script);
  const yazilan = await doc.getScript();
  if (yazilan.replace(/\r/g, '').trim() !== script.replace(/\r/g, '').trim()) throw new Error(`Script app'e yazılamadı: gönderilen ${script.length}, app'te duran ${yazilan.length} karakter.`);
  yaz(`Script app'e yazıldı (${bin(script.length)} karakter)`);
  const ileti = [];
  let bitti = false;
  const topla = async () => {
    const p = await g.getProgress(0);
    for (const m of p?.qPersistentProgressMessages || []) if (m.qMessageParameters?.length) ileti.push(m.qMessageParameters.join(' '));
    for (const e of p?.qErrorData || []) ileti.push(`HATA: ${e.qErrorString || ''} ${e.qLine || ''}`.trim());
  };
  const izle = (async () => {
    while (!bitti) {
      await topla().catch(() => undefined);
      await bekle(500);
    }
  })();
  const t = ms();
  let r;
  try {
    // qMode 1: script'te hata olursa yükleme durur ve başarısız sayılır
    r = await sureli(eski ? doc.doReload(1, false, false).then((qSuccess) => ({ qSuccess })) : doc.doReloadEx({ qMode: 1 }), 60, 'Yükleme');
  } finally {
    bitti = true;
    await izle;
  }
  await topla().catch(() => undefined);
  yaz(`Yükleme ${((ms() - t) / 1000).toFixed(1).replace('.', ',')} sn sürdü. Qlik'in yanıtı: ${r?.qSuccess ? 'başarılı' : 'BAŞARISIZ'}${r?.qNbrOfLoadedRows ? `, ${bin(r.qNbrOfLoadedRows)} satır` : ''}${r?.qEndedWithMemoryConstraint ? ', BELLEK SINIRINA TAKILDI' : ''}`);
  return { basarili: !!r?.qSuccess, bellek: !!r?.qEndedWithMemoryConstraint, ileti };
}
async function yuklemeAyrintisi(doc, y) {
  yaz('--- Yükleme ayrıntısı ---');
  for (const v of ['ScriptErrorCount', 'ScriptErrorList', 'vSatir']) yaz(`${v}: ${await doc.evaluate(`=$(=Chr(39)&${v}&Chr(39))`).catch((e) => `okunamadı (${e.message})`)}`);
  for (const m of y.ileti.slice(-60)) yaz(`  ${m}`);
  if (!y.ileti.length) yaz('  (Qlik ilerleme iletisi vermedi)');
  yaz();
}

async function dogruluk(doc, t) {
  await doc.clearAll(true);
  for (const [alan, deger] of Object.entries(t.sec || {})) {
    if (!(await (await doc.getField(alan)).select(deger))) throw new Error(`${alan} = ${deger} seçilemedi`);
  }
  const h = await kup(doc, t);
  if (h.qError) throw new Error(`Qlik hata kodu ${h.qError.qErrorCode}`);
  const b = (t.boyut || []).length;
  const ham = h.qDataPages?.[0]?.qMatrix || [];
  const gelen = ham.map((r) => [...r.slice(0, b).map((c) => (c.qIsNull ? '-' : c.qText)), ...r.slice(b).map(hucre)]);
  const toplam = t.toplam ? (h.qGrandTotalRow || []).map(hucre) : undefined;
  const renk = t.renk ? ham.map((r) => { const v = r[b]?.qAttrExps?.qValues?.[0]; return v && Number.isFinite(v.qNum) ? v.qNum : null; }) : undefined;
  const kontrol = t.kontrol ? await doc.checkExpression(t.kontrol, []) : undefined;

  let durum = 'KAYIT';
  if (t.beklenen) {
    const atla = new Set((t.kaydet || []).map((i) => i + b));
    const satirEsit = (x, y) => x.length === y.length && x.every((v, i) => atla.has(i) || esit(v, y[i]));
    const ok = b ? t.beklenen.length === gelen.length && t.beklenen.every((x) => gelen.some((y) => satirEsit(x, y))) : satirEsit(t.beklenen[0], gelen[0] || t.olcu.map(() => null));
    const okT = !t.beklenenToplam || t.beklenenToplam.every((v, i) => esit(v, toplam[i]));
    const okR = !t.beklenenRenk || t.beklenenRenk.every((v, i) => esit(v, renk[i]));
    durum = ok && okT && okR ? 'TUTTU' : 'FARKLI';
  }
  yapi.dogruluk[t.id] = {
    durum,
    satirlar: b ? gelen.map((r) => r.map(yuvarla)) : [t.olcu.map((_, i) => yuvarla((gelen[0] || [])[i] ?? null))],
    ...(toplam ? { toplam: toplam.map(yuvarla) } : {}),
    ...(renk ? { renk } : {}),
    ...(kontrol ? { kontrol: { hata: kontrol.qErrorMsg ?? '', bilinmeyen: (kontrol.qBadFieldNames || []).length } } : {}),
  };
  yaz(`${durum.padEnd(7)}${t.id.padEnd(5)}[${t.kural}] ${t.ad}`);
  if (t.sec) yaz(`         seçim: ${Object.entries(t.sec).map((x) => x.join(' = ')).join(', ')}`);
  if (b) {
    yaz(`         gelen:    ${gelen.map((r) => r.map(sayi).join(' | ')).join('  //  ') || '(satır yok)'}`);
    if (toplam) yaz(`         toplam:   ${toplam.map(sayi).join(' | ')}`);
    if (renk) yaz(`         renk:     ${renk.map(sayi).join(' | ')}`);
    if (durum === 'FARKLI') yaz(`         beklenen: ${t.beklenen.map((r) => r.map(sayi).join(' | ')).join('  //  ')}${t.beklenenToplam ? `, toplam ${t.beklenenToplam.map(sayi).join(' | ')}` : ''}${t.beklenenRenk ? `, renk ${t.beklenenRenk.map(sayi).join(' | ')}` : ''}`);
  } else {
    t.olcu.forEach((m, i) => yaz(`         ${m}  =>  ${sayi((gelen[0] || [])[i] ?? null)}${t.beklenen && !(t.kaydet || []).includes(i) && !esit(t.beklenen[0][i], (gelen[0] || [])[i] ?? null) ? `   (beklenen ${sayi(t.beklenen[0][i])})` : ''}`));
  }
  if (kontrol) yaz(`         sözdizimi denetimi: hata "${kontrol.qErrorMsg ?? ''}", bilinmeyen alan ${(kontrol.qBadFieldNames || []).length}`);
  return durum;
}

/** Her ölçümden önce hiçbir tabloya bağlı olmayan Sayac alanında yeni bir değer seçilir: seçim durumu değişir, önbellek kullanılamaz */
let sayac = 0;
async function yeniDurum(doc) {
  if (!(await (await doc.getField('Sayac')).select(String(++sayac)))) throw new Error('Sayac seçilemedi');
}
async function olc(doc, v, boyutlu, ek = '') {
  const l = Array.isArray(v) ? [...v] : [v];
  l[l.length - 1] += ek; // yalnız ölçünün metnine eklenir
  // @n her ölçümde değişir: seçime bağlı olmayan hesaplamalı boyut da önbellekten gelmesin
  for (let i = 0; i < l.length; i++) l[i] = l[i].replace(/@n\b/g, String(sayac));
  const t = ms();
  const h = await kup(doc, { boyut: boyutlu ? l.slice(0, -1) : [], olcu: l[l.length - 1].split(' || ') }, 50) /* ' || ' aynı nesnedeki ölçüleri ayırır */;
  const sure = ms() - t;
  if (h.qError) throw new Error(`Qlik hata kodu ${h.qError.qErrorCode}`);
  const son = hucre((h.qDataPages?.[0]?.qMatrix?.[0] || []).slice(-1)[0]);
  return { sure, sonuc: boyutlu ? (hucre(h.qGrandTotalRow?.[0]) ?? son) : son, satir: h.qSize?.qcy };
}
async function hiz(doc, t) {
  const adlar = Object.keys(t.v);
  const sure = Object.fromEntries(adlar.map((a) => [a, []]));
  const son = {};
  let secimNo = 0;
  for (let i = 0; i < TEKRAR; i++) {
    // sıra her turda döner: hep ilk ölçülenin dezavantajlı olmaması için
    for (let k = 0; k < adlar.length; k++) {
      const a = adlar[(k + i) % adlar.length];
      await yeniDurum(doc);
      // seçim: kayıtları gerçekten daraltan, her seferinde bir değer farklı bir seçim. dahil: seçimin süresi de sayılır
      const z = t.secim?.[a];
      const alan = z && (await doc.getField(z.alan));
      let secimSuresi = 0;
      if (z) {
        const t0 = ms();
        // pencere: her seferinde yan yana, aynı genişlikte başka bir aralık (dar seçim)
        const bas = (z.sinir === 'N/8' ? Math.floor(yapi.satir / 8) : z.sinir) + ++secimNo * (z.pencere || 1);
        if (!(await alan.select(z.pencere ? `>=${bas}<=${bas + z.pencere - 1}` : `<=${bas}`))) throw new Error(`${z.alan} alanında seçim yapılamadı`);
        if (z.dahil) secimSuresi = ms() - t0;
      }
      // tekrar: ifade aynı seçimde ikinci kez hesaplanır, ikincisi ölçülür (önbellek kullanılabiliyor mu)
      if (t.tekrar) await olc(doc, t.v[a], t.boyutlu);
      // önce: ölçülecek ifadeden önce aynı seçimde başka nesnelerde hesaplanacak ifadeler (hangisi önbelleği dolduruyor)
      for (const x of t.once?.[a] || []) await olc(doc, x, Array.isArray(x));
      const r = await olc(doc, t.v[a], t.boyutlu, t.tekrar || t.once ? '' : ` /*${sayac}*/`);
      sure[a].push(r.sure + secimSuresi);
      if (z) await alan.clear();
      son[a] = r;
    }
  }
  yaz(`${t.id}  [${t.kural}] ${t.ad}`);
  const bos = adlar.filter((a) => son[a].sonuc === null);
  if (bos.length) {
    yaz(`     GEÇERSİZ: sonuç boş geldi (${bos.join(', ')}). Süre yazılmadı.`);
    return;
  }
  const tam = (x) => Math.round(x);
  yapi.hiz[t.id] = Object.fromEntries(adlar.map((a) => [a, { ms: tam(ortanca(sure[a])), ilk: tam(sure[a][0]), enAz: tam(Math.min(...sure[a])), enCok: tam(Math.max(...sure[a])), sonuc: yuvarla(son[a].sonuc), ...(t.boyutlu ? { satir: son[a].satir } : {}) }]));
  const enAz = Math.max(0.01, Math.min(...adlar.map((a) => ortanca(sure[a]))));
  for (const a of adlar) {
    const o = ortanca(sure[a]);
    yaz(`     ${a.padEnd(24)} ${o.toFixed(0).padStart(7)} ms  (${(o / enAz).toFixed(1).replace('.', ',')} kat)   ilk ${sure[a][0].toFixed(0)}, en az ${Math.min(...sure[a]).toFixed(0)}, en çok ${Math.max(...sure[a]).toFixed(0)}   sonuç ${sayi(son[a].sonuc)}${t.boyutlu ? `, ${son[a].satir} satır` : ''}`);
  }
  if (t.ayni && !adlar.every((a) => esit(Math.round((son[a].sonuc ?? NaN) * 100) / 100, Math.round((son[adlar[0]].sonuc ?? NaN) * 100) / 100))) yaz('     DİKKAT: yazımların sonucu aynı değil; süre karşılaştırması geçersiz.');
}

async function onbellek(doc, t) {
  yaz('P00  [G1] Önbellek: aynı ifade ikinci kez');
  const satir = async (ad, hazirla, ifade) => {
    const l = [];
    for (let i = 0; i < TEKRAR; i++) {
      await yeniDurum(doc);
      if (hazirla) await olc(doc, t.ifade);
      l.push((await olc(doc, ifade)).sure);
    }
    (yapi.onbellek ??= {})[ad] = Math.round(ortanca(l));
    yaz(`     ${ad.padEnd(42)} ${ortanca(l).toFixed(0).padStart(7)} ms`);
  };
  await satir('ilk hesaplama (yeni seçim durumu)', false, t.ifade);
  await satir('aynı ifade, birebir', true, t.ifade);
  await satir('aynı ifade, farklı boşlukla', true, t.bosluklu);
  await satir('aynı ifade, sonunda açıklama satırı', true, t.aciklamali);
}

let sonucDosyasi = 'kural-testi-sonuc.txt';
async function main() {
  const arg = process.argv.slice(2);
  const ai = arg.indexOf('--app');
  const appId = ai >= 0 ? arg.splice(ai, 2)[1] : undefined;
  if (ai >= 0 && !appId) throw new Error("--app'ten sonra app id'sini yazın.");
  const ti = arg.indexOf('--test');
  const testNo = ti >= 0 ? arg.splice(ti, 2)[1] : '1';
  if (!['1', '2'].includes(testNo)) throw new Error("--test'ten sonra 1 ya da 2 yazın.");
  const ek = testNo === '2' ? '2' : '';
  const veriDosyasi = `test-veri${ek}.qvs`;
  sonucDosyasi = ek ? 'kural-testi-2-sonuc.txt' : 'kural-testi-sonuc.txt';
  // --yalniz P33,P40-P44: yalnız bu hız testleri; sonuç ayrı dosyaya yazılır, tam koşunun sonucu bozulmaz
  const yi = arg.indexOf('--yalniz');
  const yalniz = yi >= 0 ? arg.splice(yi, 2)[1] : undefined;
  if (yi >= 0 && !/^P\d+(-P\d+)?(,P\d+(-P\d+)?)*$/.test(yalniz || '')) throw new Error("--yalniz'dan sonra test numaralarını yazın. Örnek: --yalniz P40-P44");
  const secili = (id) => !yalniz || yalniz.split(',').some((x) => { const [a, b = a] = x.split('-').map((y) => Number(y.slice(1))); const n = Number(/^P(\d+)/.exec(id)?.[1]); return n >= a && n <= b; });
  if (yalniz) sonucDosyasi = `kural-testi-secili${ek ? '-2' : ''}-sonuc.txt`;
  const [ortamId, satirArg] = arg;
  const cfg = loadConfig();
  const ortam = ortamId ? cfg.ortamlar.find((o) => o.id === ortamId) : undefined;
  if (!ortam) throw new Error(`Ortam id'si verin. Olanlar: ${cfg.ortamlar.map((o) => o.id).join(', ')}. Örnek: node kural-testi.js ${cfg.ortamlar[0]?.id ?? 'test'}`);
  const q = ortam.qlik;
  if (q.mode !== 'qlik') throw new Error('Bu ortam örnek veri kipinde (qlik.mode=mock).');
  let satir = satirArg === undefined ? 5000000 : Number(satirArg);
  if (!Number.isInteger(satir) || satir < 0) throw new Error(`Satır sayısı geçersiz: ${satirArg}`);
  const testler = JSON.parse(fs.readFileSync(path.join(__dirname, `testler${ek}.json`), 'utf8'));
  if (yalniz) {
    testler.hiz = testler.hiz.filter((x) => secili(x.id));
    if (!testler.hiz.length) throw new Error(`${yalniz} için hız testi yok.`);
    Object.assign(testler, { dogruluk: [], bellek: [], onbellek: undefined });
  }
  if (yalniz && !satir) throw new Error('--yalniz hız testleri içindir, satır sayısı 0 olamaz.');
  if (satir > 0 && satir < (testler.enAzSatir || 0)) throw new Error(`Bu test için satır sayısı en az ${bin(testler.enAzSatir)} olmalı (ya da 0).`);
  let script = '';
  if (!appId) {
    script = fs.readFileSync(path.join(__dirname, veriDosyasi), 'utf8').replace(/^\uFEFF/, '');
    if (!/LET vSatir = \d+;/.test(script) || !script.includes(HIZ_SEKMESI)) throw new Error(`${veriDosyasi} beklenen biçimde değil; dosyayı yeniden kopyalayın.`);
    script = satir ? script.replace(/LET vSatir = \d+;/, `LET vSatir = ${satir};`) : script.slice(0, script.indexOf(HIZ_SEKMESI));
    if (satir > 10000000) console.log(`UYARI: ${bin(satir)} satır çok bellek ister. 5.000.000 ölçüm için yeterlidir.`);
  }

  const s = enigma.create({
    schema: iste(`enigma.js/schemas/${q.schemaVersion}.json`),
    url: `${q.engineUrl.replace(/\/+$/, '')}/app/${appId ? encodeURIComponent(appId) : 'engineData'}/identity/kural-testi-${Date.now()}`,
    suspendOnClose: false,
    createSocket: (u) => new WebSocket(u, { ...(/^wss:/.test(q.engineUrl) ? sertifikaOku(q) : {}), headers: kullaniciBasligi(q), rejectUnauthorized: q.rejectUnauthorized, handshakeTimeout: q.timeoutMs }),
  });
  try {
    const g = await sureli(s.open(), 1, 'Engine bağlantısı');
    yaz(`Kural testi ${testNo}, ${new Date().toLocaleString('tr-TR')}`);
    const surum = (await g.engineVersion())?.qComponentVersion ?? 'okunamadı';
    yaz(`Engine sürümü: ${surum}`);
    Object.assign(yapi, { test: Number(testNo), tarih: new Date().toLocaleDateString('sv-SE'), engine: surum });
    let doc;
    if (appId) {
      yaz('Yol: elle yüklenmiş app (script yazılmaz, yükleme yapılmaz)\n');
      doc = await sureli(g.openDoc(appId), 5, 'App açma');
      const v = await tablolar(doc);
      satir = v.Detay || 0;
      if (tabloDenetle(v, beklenenTablolar(testler, satir, v.Detay !== undefined)).length) throw new Error(`App'teki tablolar eksik. ${veriDosyasi} dosyasının tamamını yapıştırıp yeniden yükleyin.`);
      if (!satir) yaz('Hız tabloları yok; yalnız doğruluk testleri çalışacak.\n');
    } else {
      yaz(`Yol: geçici app, istenen satır sayısı ${bin(satir)}`);
      doc = await sureli(g.createSessionApp(), 1, 'Geçici app açma');
      let y = await yukle(g, doc, script);
      if (!Object.keys(await tablolar(doc)).length) {
        // Gerçek sunucuda görüldü: DoReloadEx "başarılı" dönüp hiçbir tablo oluşturmayabiliyor
        yaz('App boş kaldı. İkinci yükleme yöntemi (DoReload) deneniyor.');
        await yuklemeAyrintisi(doc, y);
        y = await yukle(g, doc, script, true);
      }
      const kotu = tabloDenetle(await tablolar(doc), beklenenTablolar(testler, satir, satir > 0));
      if (!y.basarili || kotu.length) {
        await yuklemeAyrintisi(doc, y);
        throw new Error(`Örnek veri tam yüklenmedi, test başlatılmadı.${kotu.length ? ` İlk eksik tablo: ${kotu[0]}.` : ''}${y.bellek ? ' Bellek yetmedi, satır sayısını azaltın.' : ''} Bu dosyayı gönderin ve planın "Yol B" bölümüyle devam edin (--app).`);
      }
    }

    yapi.satir = satir;
    yaz('=== DOĞRULUK ===');
    yaz('TUTTU: beklediğim gibi. FARKLI: beklentim yanlış. KAYIT: önceden beklenti yazmadım, sonuç kaydedildi.\n');
    const say = { TUTTU: 0, FARKLI: 0, KAYIT: 0, HATA: 0 };
    for (const x of testler.dogruluk) {
      try {
        say[await sureli(dogruluk(doc, x), 2, x.id)]++;
      } catch (e) {
        say.HATA++;
        yaz(`HATA   ${x.id.padEnd(5)}[${x.kural}] ${x.ad}: ${e.message}`);
      }
    }
    yaz(`\nÖzet: ${Object.entries(say).map(([k, v]) => `${k} ${v}`).join(', ')}\n`);

    if (satir > 0) {
      yaz(`=== HIZ === (${TEKRAR} ölçümün ortancası; süreye ağ gecikmesi de girer)\n`);
      await doc.clearAll(true);
      await anaOlcuKur(doc, testler.anaOlcu).catch((e) => yaz(`     Master measure oluşturulamadı, P37 ve P38 eksik kalır: ${e.message}`));
      for (const f of [...(testler.onbellek ? [() => onbellek(doc, testler.onbellek)] : []), ...testler.hiz.map((x) => () => hiz(doc, x))]) {
        try {
          await sureli(f(), 20, 'Hız testi');
        } catch (e) {
          yaz(`     HATA: ${e.message}`);
        }
      }
      if (testler.bellek.length) yaz('\n=== BELLEK === (Qlik\'in alan için bildirdiği bayt)\n');
      for (const x of testler.bellek) {
        try {
          const l = [];
          for (const [ad, alanlar] of Object.entries(x.v)) {
            let b = 0;
            for (const a of alanlar) b += Number((await doc.getFieldDescription(a)).qByteSize) || NaN;
            ((yapi.bellek ??= {})[x.id] ??= {})[ad] = Number.isNaN(b) ? null : Math.round(b / 1024);
            l.push(`${ad} ${Number.isNaN(b) ? 'Qlik bayt bildirmedi' : `${bin(Math.round(b / 1024))} KB`}`);
          }
          yaz(`${x.id}  [${x.kural}] ${x.ad}: ${l.join(' / ')}`);
        } catch (e) {
          yaz(`${x.id}  HATA: ${e.message}`);
        }
      }
    }
    if (Object.keys(yapi.hiz || {}).length) {
      yaz('\n=== KISA ÖZET === (ortanca süre, ms)\n');
      for (const [id, v] of Object.entries(yapi.hiz)) for (const [a, o] of Object.entries(v)) yaz(`${id}  ${String(o.ms).padStart(6)}  ${a}`);
    }
    yapi.bitti = true;
  } catch (e) {
    if (satirlar.length) satirlar.push(`HATA   ${e.message}`);
    throw e;
  } finally {
    await s.close().catch(() => undefined);
    if (satirlar.length) {
      const f = path.join(__dirname, sonucDosyasi);
      fs.writeFileSync(f, satirlar.join('\r\n'), 'utf8');
      fs.writeFileSync(f.replace(/\.txt$/, '.json'), JSON.stringify(yapi, null, 1), 'utf8');
      console.log(`\nSonuç dosyası: ${f}\nİçinde sunucu, app ya da kullanıcı adı yoktur.`);
    }
  }
}

main().then(() => process.exit(0), (e) => {
  console.error(`HATA   ${e.message}`);
  process.exit(1);
});
