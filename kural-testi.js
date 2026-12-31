#!/usr/bin/env node
/**
 * Kural testi: örnek veriyi GEÇİCİ bir app'e yükler, test ifadelerini çalıştırır, sonucu ekrana ve dosyaya yazar.
 * Geçici app (session app) yalnız bu bağlantı boyunca bellekte yaşar; QMC'de ve hub'da görünmez.
 * Var olan app'leri açmaz, değiştirmez.
 *
 * test-veri.qvs, testler.json ve bu dosya qlik-ifade-denetim klasöründe (baglanti-test.js'in yanında) olmalı.
 *
 *   npm run build
 *   node kural-testi.js test                 ortam id'si; satır sayısı 5.000.000
 *   node kural-testi.js test 1000000         daha az satır
 *   node kural-testi.js test 0               yalnız doğruluk testleri (hız testi yok)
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
const yaz = (x = '') => (console.log(x), satirlar.push(x));
const TEKRAR = 5;
const sayi = (x) => (x === null ? 'boş' : typeof x === 'number' ? String(Math.round(x * 1e6) / 1e6).replace('.', ',') : String(x));
const esit = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-4 : a === b);
const ortanca = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const ms = () => Number(process.hrtime.bigint()) / 1e6;
const sureli = (p, dk, ad) => {
  let t;
  return Promise.race([p, new Promise((_, r) => (t = setTimeout(() => r(new Error(`${ad} ${dk} dakikada bitmedi`)), dk * 60000)))]).finally(() => clearTimeout(t));
};

/** Hücre: sayı, metin ya da null */
const hucre = (c) => (!c || c.qIsNull ? null : typeof c.qNum === 'number' && Number.isFinite(c.qNum) ? c.qNum : c.qText === undefined || c.qText === '' || c.qText === '-' ? null : c.qText);

async function kup(doc, { boyut = [], olcu, bosGizle, toplamTuru, renk }, satir = 200) {
  const o = await doc.createSessionObject({
    qInfo: { qType: 'kural-testi' },
    qHyperCubeDef: {
      qDimensions: boyut.map((b) => ({ qDef: { qFieldDefs: [b], qSortCriterias: [{ qSortByNumeric: 1, qSortByAscii: 1 }] }, qNullSuppression: !!bosGizle })),
      qMeasures: olcu.map((m, i) => ({ qDef: { qDef: m, ...(toplamTuru ? { qAggrFunc: toplamTuru } : {}) }, ...(renk && !i ? { qAttributeExpressions: [{ qExpression: renk }] } : {}) })),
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
async function olc(doc, v, boyutlu) {
  const l = Array.isArray(v) ? v : [v];
  const t = ms();
  const h = await kup(doc, { boyut: boyutlu ? l.slice(0, -1) : [], olcu: [l[l.length - 1]] }, 50);
  const sure = ms() - t;
  if (h.qError) throw new Error(`Qlik hata kodu ${h.qError.qErrorCode}`);
  const son = hucre((h.qDataPages?.[0]?.qMatrix?.[0] || []).slice(-1)[0]);
  return { sure, sonuc: boyutlu ? hucre(h.qGrandTotalRow?.[0]) : son, satir: h.qSize?.qcy };
}
async function hiz(doc, t) {
  const adlar = Object.keys(t.v);
  const sure = Object.fromEntries(adlar.map((a) => [a, []]));
  const son = {};
  for (let i = 0; i < TEKRAR; i++) {
    // sıra her turda döner: hep ilk ölçülenin dezavantajlı olmaması için
    for (let k = 0; k < adlar.length; k++) {
      const a = adlar[(k + i) % adlar.length];
      await yeniDurum(doc);
      const r = await olc(doc, t.v[a], t.boyutlu);
      sure[a].push(r.sure);
      son[a] = r;
    }
  }
  yaz(`${t.id}  [${t.kural}] ${t.ad}`);
  const enAz = Math.max(0.01, Math.min(...adlar.map((a) => ortanca(sure[a]))));
  for (const a of adlar) {
    const o = ortanca(sure[a]);
    yaz(`     ${a.padEnd(24)} ${o.toFixed(0).padStart(7)} ms  (${(o / enAz).toFixed(1).replace('.', ',')} kat)   en az ${Math.min(...sure[a]).toFixed(0)}, en çok ${Math.max(...sure[a]).toFixed(0)}   sonuç ${sayi(son[a].sonuc)}${t.boyutlu ? `, ${son[a].satir} satır` : ''}`);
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
    yaz(`     ${ad.padEnd(42)} ${ortanca(l).toFixed(0).padStart(7)} ms`);
  };
  await satir('ilk hesap (yeni seçim durumu)', false, t.ifade);
  await satir('aynı ifade, birebir', true, t.ifade);
  await satir('aynı ifade, farklı boşlukla', true, t.bosluklu);
  await satir('aynı ifade, sonunda açıklama satırı', true, t.aciklamali);
}

async function main() {
  const [ortamId, satirArg] = process.argv.slice(2);
  const cfg = loadConfig();
  const ortam = ortamId ? cfg.ortamlar.find((o) => o.id === ortamId) : undefined;
  if (!ortam) throw new Error(`Ortam id'si verin. Olanlar: ${cfg.ortamlar.map((o) => o.id).join(', ')}. Örnek: node kural-testi.js ${cfg.ortamlar[0]?.id ?? 'test'}`);
  const q = ortam.qlik;
  if (q.mode !== 'qlik') throw new Error('Bu ortam örnek veri kipinde (qlik.mode=mock).');
  const satir = satirArg === undefined ? 5000000 : Number(satirArg);
  if (!Number.isInteger(satir) || satir < 0) throw new Error(`Satır sayısı geçersiz: ${satirArg}`);
  const testler = JSON.parse(fs.readFileSync(path.join(__dirname, 'testler.json'), 'utf8'));
  let script = fs.readFileSync(path.join(__dirname, 'test-veri.qvs'), 'utf8').replace(/^\uFEFF/, '');
  if (!/LET vSatir = \d+;/.test(script)) throw new Error('test-veri.qvs içinde "LET vSatir = ...;" satırı bulunamadı');
  script = script.replace(/LET vSatir = \d+;/, `LET vSatir = ${satir};`);

  const s = enigma.create({
    schema: iste(`enigma.js/schemas/${q.schemaVersion}.json`),
    url: `${q.engineUrl.replace(/\/+$/, '')}/app/engineData/identity/kural-testi-${Date.now()}`,
    suspendOnClose: false,
    createSocket: (u) => new WebSocket(u, { ...(/^wss:/.test(q.engineUrl) ? sertifikaOku(q) : {}), headers: kullaniciBasligi(q), rejectUnauthorized: q.rejectUnauthorized, handshakeTimeout: q.timeoutMs }),
  });
  try {
    const g = await sureli(s.open(), 1, 'Engine bağlantısı');
    yaz(`Kural testi, ${new Date().toLocaleString('tr-TR')}`);
    yaz(`Engine sürümü: ${(await g.engineVersion())?.qComponentVersion ?? 'okunamadı'}`);
    yaz(`Satır sayısı: ${satir.toLocaleString('tr-TR')}\n`);
    const doc = await sureli(g.createSessionApp(), 1, 'Geçici app açma');
    await doc.setScript(script);
    const t = ms();
    const r = await sureli(doc.doReloadEx({}), 30, 'Yükleme');
    if (!r?.qSuccess) throw new Error(`Örnek veri yüklenemedi. Script günlüğü: ${r?.qScriptLogFile || 'yok'}. test-veri.qvs dosyasını boş bir app'te elle yükleyip hatayı görebilirsiniz.`);
    yaz(`Örnek veri yüklendi (${((ms() - t) / 1000).toFixed(0)} sn)\n`);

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
      for (const f of [() => onbellek(doc, testler.onbellek), ...testler.hiz.map((x) => () => hiz(doc, x))]) {
        try {
          await sureli(f(), 20, 'Hız testi');
        } catch (e) {
          yaz(`     HATA: ${e.message}`);
        }
      }
      yaz('\n=== BELLEK === (Qlik\'in alan için bildirdiği bayt)\n');
      for (const x of testler.bellek) {
        try {
          const l = [];
          for (const [ad, alanlar] of Object.entries(x.v)) {
            let b = 0;
            for (const a of alanlar) b += Number((await doc.getFieldDescription(a)).qByteSize) || 0;
            l.push(`${ad} ${Math.round(b / 1024).toLocaleString('tr-TR')} KB`);
          }
          yaz(`${x.id}  [${x.kural}] ${x.ad}: ${l.join(' / ')}`);
        } catch (e) {
          yaz(`${x.id}  HATA: ${e.message}`);
        }
      }
    }
  } finally {
    await s.close().catch(() => undefined);
    if (satirlar.length) {
      const f = path.join(__dirname, 'kural-testi-sonuc.txt');
      fs.writeFileSync(f, satirlar.join('\r\n'), 'utf8');
      console.log(`\nSonuç dosyası: ${f}\nİçinde sunucu, app ya da kullanıcı adı yoktur.`);
    }
  }
}

main().then(() => process.exit(0), (e) => {
  console.error(`HATA   ${e.message}`);
  process.exit(1);
});
