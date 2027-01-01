#!/usr/bin/env node
/**
 * Qlik sürüm geçişi testi: iki kural testini çalıştırır, sonucu saklanan önceki sonuçla (kural-referans.json)
 * karşılaştırır ve hangi kuralın dayanağının değiştiğini yazar.
 *
 *   node surum-testi.js test                 iki test, önceki koşuyla aynı satır sayısı (10.000.000)
 *   node surum-testi.js test 0               yalnız rakamlar; hız ölçülmez, birkaç dakikadan kısa sürer
 *   node surum-testi.js --karsilastir        yeniden çalıştırmaz, son sonuç dosyalarını karşılaştırır
 *   node surum-testi.js --onayla             son sonuçları yeni karşılaştırma tabanı yapar, kural-kanit.json'u yeniler
 *   node surum-testi.js --kanit              yalnız kural-kanit.json'u yeniden üretir
 *
 * Rakamlar birebir karşılaştırılır. Süreler sunucuya göre oynadığı için milisaniye değil, yavaş yazım ile hızlı
 * yazım arasındaki fark karşılaştırılır. Çıkış kodu: 0 aynı, 2 değişen var, 1 hata.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const yol = (f) => path.join(__dirname, f);
const oku = (f) => JSON.parse(fs.readFileSync(yol(f), 'utf8'));
const TESTLER = { 1: oku('testler.json'), 2: oku('testler2.json') };
const SONUC = { 1: 'kural-testi-sonuc.json', 2: 'kural-testi-2-sonuc.json' };
const bin = (n) => Number(n).toLocaleString('tr-TR');
const sayi = (x) => (x === null || x === undefined ? 'boş' : typeof x === 'number' ? x.toLocaleString('tr-TR', { maximumFractionDigits: 6 }) : String(x));
const sure = (x) => (x >= 1000 ? `${(x / 1000).toFixed(1).replace('.', ',')} sn` : `${x} ms`);
const boyut = (x) => (x === null ? 'bildirilmedi' : x >= 1024 ? `${bin(Math.round(x / 1024))} MB` : `${x} KB`);
const kurallar = (t) => t.kural.split(',').map((k) => k.trim().replace(/^yeni /, '')).filter((k) => /^[A-K]\d+$/.test(k));

/* ---------- Karşılaştırma ---------- */
const esit = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)) : a === b);
const listeEsit = (a = [], b = [], atla = new Set()) => a.length === b.length && a.every((v, i) => atla.has(i) || esit(v, b[i]));
const sirali = (l) => [...l].sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1));
const satirYaz = (l) => l.map((r) => r.map(sayi).join(' | ')).join('  //  ') || '(satır yok)';

const ileti = (x) => (x || '').trim().replace(/\s+/g, ' ') || 'hata yok';
function rakamFarki(t, e, y) {
  if (!y) return ['yeni sürümde hesaplanamadı'];
  const f = [];
  if (t.boyut) {
    const [a, b] = [sirali(e.satirlar), sirali(y.satirlar)];
    if (a.length !== b.length || !a.every((r, i) => listeEsit(r, b[i]))) f.push(`önceki: ${satirYaz(e.satirlar)}`, `yeni:   ${satirYaz(y.satirlar)}`);
  } else {
    const oynak = new Set(t.oynak || []);
    t.olcu.forEach((m, i) => {
      if (!oynak.has(i) && !esit(e.satirlar[0][i], y.satirlar[0]?.[i])) f.push(`${m}`, `   önceki ${sayi(e.satirlar[0][i])}, yeni ${sayi(y.satirlar[0]?.[i])}`);
    });
  }
  if (e.toplam && !listeEsit(e.toplam, y.toplam)) f.push(`toplam satırı: önceki ${e.toplam.map(sayi).join(' | ')}, yeni ${(y.toplam || []).map(sayi).join(' | ')}`);
  if (e.renk && !listeEsit(e.renk, y.renk)) f.push(`renk: önceki ${e.renk.map(sayi).join(' | ')}, yeni ${(y.renk || []).map(sayi).join(' | ')}`);
  // İletinin metni dile ve sürüme göre değişebilir; hata verip vermediği karşılaştırılır
  if (e.kontrol && (!!e.kontrol.hata !== !!y.kontrol?.hata || !!e.kontrol.bilinmeyen !== !!y.kontrol?.bilinmeyen)) f.push(`sözdizimi denetimi: önceki "${ileti(e.kontrol.hata)}", yeni "${ileti(y.kontrol?.hata)}"`);
  return f;
}

/** En hızlı yazıma göre belirgin yavaş mı: 3 kat ve 20 ms */
const KAT = 3;
const FARK_MS = 20;
function hizFarki(t, e, y) {
  if (!y) return ['yeni sürümde ölçülemedi'];
  const f = [];
  const al = (v) => Math.max(1, t.olcut === 'enCok' ? v.enCok : v.ms);
  const adlar = Object.keys(e).filter((a) => y[a]);
  const taban = (o) => Math.min(...adlar.map((a) => al(o[a])));
  const [te, ty] = [taban(e), taban(y)];
  for (const a of adlar) {
    const [ve, vy] = [al(e[a]), al(y[a])];
    const [ke, ky] = [ve / te, vy / ty];
    const yavas = (v, k, m) => k >= KAT && v - m >= FARK_MS;
    const [se, sy] = [yavas(ve, ke, te), yavas(vy, ky, ty)];
    // Sınırın iki yanında gidip gelen küçük oynamalar sayılmasın: oran da en az 2 kat değişmeli
    if (se !== sy && Math.max(ke / ky, ky / ke) >= 2) f.push(`${a}: ${se ? 'artık belirgin yavaş değil' : 'artık belirgin yavaş'} (önceki ${sure(ve)}, en hızlının ${ke.toFixed(0)} katı; yeni ${sure(vy)}, ${ky.toFixed(0)} katı)`);
    if (!t.oynak && !esit(Math.round(e[a].sonuc * 100) / 100, Math.round(y[a].sonuc * 100) / 100)) f.push(`${a}: rakam değişti, önceki ${sayi(e[a].sonuc)}, yeni ${sayi(y[a].sonuc)}`);
  }
  return f;
}
function onbellekFarki(e, y) {
  if (!y) return ['yeni sürümde ölçülemedi'];
  const [ilk, ...oburleri] = Object.keys(e);
  return oburleri.flatMap((a) => {
    const [se, sy] = [e[a] < e[ilk] * 0.2, y[a] < y[ilk] * 0.2];
    return se === sy ? [] : [`${a}: ${sy ? 'artık önbellekten geliyor' : 'artık baştan hesaplanıyor'} (önceki ${sure(e[a])}, yeni ${sure(y[a])}; ilk hesaplama ${sure(y[ilk])})`];
  });
}
const bellekFarki = (e, y) =>
  Object.keys(e).flatMap((a) => {
    const [x, z] = [e[a], y?.[a] ?? null];
    return x === z || (x && z && Math.abs(z / x - 1) <= 0.2) ? [] : [`${a}: önceki ${boyut(x)}, yeni ${boyut(z)}`];
  });

function karsilastir(referans) {
  const satirlar = [];
  const yaz = (x = '') => (console.log(x), satirlar.push(x));
  const degisen = new Map(); // test -> { t, tur, fark }
  const bakilan = new Set();
  yaz(`Qlik sürüm geçişi testi, ${new Date().toLocaleString('tr-TR')}`);
  for (const no of [1, 2]) {
    if (!fs.existsSync(yol(SONUC[no]))) throw new Error(`${SONUC[no]} yok. Önce testi çalıştırın: node surum-testi.js <ortam id>`);
    const y = oku(SONUC[no]);
    if (!y.bitti) throw new Error(`${no}. test sonuna kadar çalışmamış; karşılaştırılmadı.`);
    const gecmis = referans.kosular.filter((k) => k.test === no);
    // Son tam koşu esastır. Yalnız bazı testlerin çalıştırıldığı koşular, aynı Engine ve satır sayısındaysa ona eklenir
    const e = gecmis.filter((k) => Object.keys(k.dogruluk).length).at(-1);
    const tam = gecmis.filter((k) => Object.keys(k.dogruluk).length && Object.keys(k.hiz || {}).length).at(-1);
    const eh = tam && { ...tam, hiz: Object.assign({}, ...gecmis.filter((k) => k === tam || (!Object.keys(k.dogruluk).length && k.engine === tam.engine && k.satir === tam.satir)).map((k) => k.hiz)) };
    yaz(`${no}. test: önceki Engine ${e.engine} (${e.tarih}), yeni Engine ${y.engine} (${y.tarih})`);
    if (e.engine === y.engine) yaz('   Engine sürümü aynı: fark çıkarsa nedeni sürüm değil, ayar ya da sunucudur.');
    const ekle = (t, tur, fark) => {
      for (const k of kurallar(t)) bakilan.add(k);
      if (fark.length) degisen.set(`${t.id}/${tur}`, { t, tur, fark });
    };
    for (const t of TESTLER[no].dogruluk) if (e.dogruluk[t.id]) ekle(t, 'rakam', rakamFarki(t, e.dogruluk[t.id], y.dogruluk[t.id]));
    const hizVar = Object.keys(y.hiz || {}).length > 0;
    if (!hizVar) yaz('   Hız ölçülmemiş; yalnız rakamlar karşılaştırıldı.');
    else if (!eh || eh.satir !== y.satir) yaz(`   Satır sayısı farklı (önceki ${bin(eh?.satir ?? 0)}, yeni ${bin(y.satir)}); süreler karşılaştırılmadı.`);
    else {
      for (const t of TESTLER[no].hiz) if (eh.hiz[t.id]) ekle(t, 'hız', hizFarki(t, eh.hiz[t.id], y.hiz[t.id]));
      if (eh.onbellek) ekle({ id: 'P00', kural: 'G1', ad: 'Önbellek: aynı ifade ikinci kez' }, 'hız', onbellekFarki(eh.onbellek, y.onbellek));
      for (const t of TESTLER[no].bellek) if (eh.bellek?.[t.id]) ekle(t, 'bellek', bellekFarki(eh.bellek[t.id], y.bellek?.[t.id]));
      const oran = Object.entries(eh.hiz).flatMap(([id, v]) => Object.entries(v).flatMap(([a, o]) => (o.ms >= 100 && y.hiz[id]?.[a] ? [y.hiz[id][a].ms / o.ms] : []))).sort((a, b) => a - b);
      if (oran.length) yaz(`   Ağır hesaplamalar bu koşuda öncekinin ${oran[Math.floor(oran.length / 2)].toFixed(1).replace('.', ',')} katı sürdü (bilgi; sunucu yükü de etkiler).`);
    }
  }
  yaz();
  const kuralDegisen = new Map();
  const kuralsiz = [];
  for (const d of degisen.values()) {
    const ks = kurallar(d.t);
    if (!ks.length) kuralsiz.push(d);
    for (const k of ks) kuralDegisen.set(k, [...(kuralDegisen.get(k) || []), d]);
  }
  const yazTest = (d) => {
    yaz(`   ${d.t.id} (${d.tur}) ${d.t.ad}`);
    for (const f of d.fark) yaz(`      ${f}`);
    if (d.t.okuma) yaz(`      Nasıl okunur: ${d.t.okuma}`);
  };
  if (!degisen.size) yaz('SONUÇ: Değişen yok. Ölçülen kuralların dayanağı yeni sürümde de geçerli.');
  else {
    yaz(`SONUÇ: ${kuralDegisen.size} kuralın dayanağı değişti. Bu kuralların önemi ve önerisi gözden geçirilmeli.\n`);
    for (const [k, l] of [...kuralDegisen].sort((a, b) => a[0].localeCompare(b[0], 'tr', { numeric: true }))) {
      yaz(`KURAL ${k}`);
      l.forEach(yazTest);
      yaz();
    }
    if (kuralsiz.length) {
      yaz('Kurala bağlı olmayan testler');
      kuralsiz.forEach(yazTest);
    }
  }
  const ac = oku('kural-aciklamalari.json');
  const olculen = Object.keys(ac).filter((k) => bakilan.has(k));
  yaz(`\nDeğişmeyen kural: ${olculen.length - olculen.filter((k) => kuralDegisen.has(k)).length}. Bu koşuda bakılmayan kural: ${Object.keys(ac).filter((k) => !bakilan.has(k)).join(', ')}.`);
  fs.writeFileSync(yol('surum-testi-sonuc.txt'), satirlar.join('\r\n'), 'utf8');
  console.log(`\nRapor: ${yol('surum-testi-sonuc.txt')}`);
  console.log('Sonucu yeni karşılaştırma tabanı yapmak için: node surum-testi.js --onayla');
  return degisen.size;
}

function onayla(referans) {
  for (const no of [1, 2]) {
    const y = oku(SONUC[no]);
    if (!y.bitti) throw new Error(`${no}. test sonuna kadar çalışmamış; kaydedilmedi.`);
    if (!Object.keys(y.hiz || {}).length) throw new Error('Hız ölçülmemiş sonuç taban yapılamaz. Testi satır sayısıyla çalıştırın.');
    const { bitti, ...kosu } = y;
    // Aynı sürümde yeniden koşulduysa eskisinin yerine geçer; her sürümden bir koşu kalır
    referans.kosular = referans.kosular.filter((k) => !(k.test === no && k.engine === y.engine));
    const id = `k${Math.max(0, ...referans.kosular.map((k) => Number(k.id.slice(1)))) + 1}`;
    referans.kosular.push({ ...kosu, id, ad: no === 1 ? 'Birinci test' : 'İkinci test' });
  }
  kanitUret(referans); // önce bu: hata çıkarsa taban değişmesin
  fs.copyFileSync(yol('kural-referans.json'), yol('kural-referans.onceki.json'));
  fs.writeFileSync(yol('kural-referans.json'), `${JSON.stringify(referans, null, 1)}\n`, 'utf8');
  console.log('Yeni karşılaştırma tabanı kaydedildi. Eskisi: kural-referans.onceki.json');
}

/* ---------- Kanıt dosyası (uygulamanın bilgi ekranı okur) ---------- */
/** Ölçülerin rolü, sırayla: h hatalı ya da yavaş yazım, d doğru yazım, r karşılaştırma için, - bu kuralda gösterme */
const ROL = {
  P35: 'rrr', P36: 'rr', P37: 'rrrr', P38: 'rr', P39: 'rrrr', P40: 'rrrrr', P41: 'hr', P43: 'rrr', P44: 'rdddh', P45: 'rrrrrrr', P46: 'rrrrrrr', P47: 'rr', P48: 'rrrrrr', P49: 'rrrrr', P50: 'rrrrrr', // davranış ölçümü, hatalı/doğru yazım yok
 
  T01: 'hd', T02: 'rh', T04: 'rhd', T05: 'dh', T06: 'hh', T10: 'hhhh', T11: 'dh', T13: 'hdr', T14: 'hdrr', T15b: 'd', T20: 'hr', T22: 'dhrr', T24: 'hdr', T26: 'hdr', T27: 'hdd', T29: 'rh', T31: 'd',
  T34: 'dh', T36: 'rhr', 'T37/A8': 'hd-', 'T37/A9': '--h', T40: 'rhd', T45: 'hrd', T47: 'd', T48: 'hr', T49: 'hdd', T51: 'hdr', T53: 'hdr', T59: 'hhhd', 'T11/G3': 'd-', 'T16/I6': 'r',
  P00: 'rdhr', P01: 'hdd', P03: 'hhd', P04: 'rrhhd', P09: 'hr', P13: 'dh', P28: 'hdd', P29: 'hrd', P30: 'hdr',
};
const ROL_AD = { h: 'hatali', d: 'dogru', r: 'referans' };
const rol = (id, k, i, n) => (ROL[`${id}/${k}`] || ROL[id] || '')[i] || (i === 0 ? 'h' : i === n - 1 ? 'd' : 'r');
/** Başka kuralın testi bu kuralı da dolaylı gösteriyor */
const EK = { P04: ['A14'], P00: ['C3', 'G2'], T11: ['G3'], P13: ['I1'], T16: ['I6'], T33: ['H10'], P45: ['D7'], P48: ['D7'] };

/** Örnek tablolar: ifadelerdeki ön ekten bulunur */
const TABLO = {
  1: { S: ['Satis'], F: ['SonDurum'], K: ['Kod'], KM: ['KodMetin'], L: ['UzunNo'], Z: ['Saatli'], W: ['Hafta'], M: ['Kart', 'Hareket'], G: ['MusteriG', 'SiparisG'], O: ['Izin'], R: ['Siralama'], I: ['Sehir'] },
  2: { U: ['Urunler'], C: ['Siparis'], G: ['Bolge'], A: ['AySira'], Y: ['IkiYil'], T: ['Gunler'], N: ['MetinTutar'], P: ['BosAlan'], E: ['IkiAlan'], M: ['Musteriler'], S: ['Subeler'], H: ['Tipler'] },
};
const VERI = {
  '1/P': '999.999 kayıt; tutarlar 0,1, 0,2 ve 0,3, aynı tutar kuruş (tam sayı) olarak da var.',
  '1/KR': 'Tek kayıtlı kur tablosu, kur 32,5.',
  '1/Z': 'İki kayıt da 31.12.2026 gününe ait, saatleri farklı.',
  '1/S': '5 numaralı kaydın durumu boş.',
  '2/A': 'Aylar 3, 1, 2 sırasıyla yüklendi.',
  '2/C': '4 numaralı kaydın sipariş numarası boş.',
};
/** Script'te INLINE olmayan küçük tablolar */
const URETILEN = {
  Musteriler: { kolonlar: ['M_No', 'M_Ad', 'M_X'], satirlar: [['1', "O'Neil", '10'], ['2', 'Ali', '20'], ['3', '', '5']] },
  Subeler: { kolonlar: ['S_Sube', 'S_X'], satirlar: Array.from({ length: 8 }, (_, i) => [String(i + 1), '10']) },
};
const HAM = { C_Ham: 'C_Siparis', O_Ham: 'O_Izin', P_Ham: 'P_B', T_Ham: 'T_Tarih', N_Ham: 'N_Metin' };
function tabloOku(script, ad) {
  if (URETILEN[ad]) return { ad, ...URETILEN[ad] };
  const m = new RegExp(`(?:^|\\n)${ad}:\\r?\\n[\\s\\S]*?INLINE \\[\\r?\\n([\\s\\S]*?)\\r?\\n\\];`).exec(script);
  if (!m) throw new Error(`${ad} tablosu script'te bulunamadı`);
  const [bas, ...s] = m[1].split(/\r?\n/).map((l) => l.split(','));
  return { ad, kolonlar: bas.map((k) => HAM[k] || k.replace(/Ham$/, '')), satirlar: s };
}

function kanitUret(referans) {
  const ac = oku('kural-aciklamalari.json');
  const script = { 1: fs.readFileSync(yol('test-veri.qvs'), 'utf8'), 2: fs.readFileSync(yol('test-veri2.qvs'), 'utf8') };
  const kosuOf = (id) => referans.kosular.filter((k) => k.dogruluk[id] || k.hiz[id] || (id === 'P00' && k.onbellek) || k.bellek?.[id]).at(-1);
  // Kaç kat: küçük farklar ölçüm oynaması olduğu için oran yazılmaz (null)
  const kat = (a, b) => (Math.abs(a - b) < 10 || Math.abs(a - b) < b * 0.1 ? null : a / Math.max(b, 1));
  const katYaz = (x) => `${x.toLocaleString('tr-TR', { maximumFractionDigits: x < 10 ? 1 : 0 })} kat`;
  // {P01|If/Set}: If'in süresi Set'inkinin kaç katı. Açıklamadaki {P01|If}, {T04|0}, {T16|toplam} yerlerine son koşunun ölçümü yazılır
  const doldur = (m) =>
    m.replace(/\{([TPM]\d+b?)\|([^{}|]+)(?:\|(\w+))?\}/g, (_, id, ad, alan) => {
      const k = kosuOf(id);
      if (ad.includes('/')) {
        const sureOf = (x) => { const v = id === 'P00' ? k.onbellek[x] : k.hiz[id][x]?.[alan || 'ms']; if (v == null) throw new Error(`${id} testinde "${x}" yok`); return v; };
        const [a, b] = ad.split('/').map(sureOf);
        const o = kat(a, b);
        if (o === null) throw new Error(`${id}: ${ad} farkı ölçülemeyecek kadar küçük, metni düzeltin`);
        return katYaz(o);
      }
      if (id === 'P00') return sure(k.onbellek[ad]);
      if (id[0] === 'M') return boyut(k.bellek[id][ad]);
      if (id[0] === 'T') return sayi(ad === 'toplam' ? k.dogruluk[id].toplam[0] : k.dogruluk[id].satirlar[0][Number(ad)]);
      const v = k.hiz[id][ad];
      if (!v) throw new Error(`${id} testinde "${ad}" yok`);
      return alan === 'sonuc' ? sayi(v.sonuc) : sure(v[alan || 'ms']);
    });
  const cikti = { kosular: referans.kosular.map(({ id, test, ad, tarih, engine, satir, not }) => ({ id, test, ad, tarih, engine, satir, ...(not ? { not } : {}) })), kurallar: {} };
  for (const [k, a] of Object.entries(ac)) {
    const kanit = [];
    const onEk = new Set();
    let buyuk = 0;
    for (const kosu of referans.kosular) {
      const T = TESTLER[kosu.test];
      const ilgili = (t) => kurallar(t).includes(k) || (EK[t.id] || []).includes(k);
      const tara = (metin) => {
        for (const m of metin.matchAll(/\b([A-Z]{1,2})_[A-Za-z]/g)) onEk.add(`${kosu.test}/${m[1]}`);
        if (/vEsitli|vFark|vDurumlu/.test(metin)) onEk.add('1/S');
      };
      for (const t of T.dogruluk.filter(ilgili)) {
        const r = kosu.dogruluk[t.id];
        if (!r) continue;
        tara([...t.olcu, ...(t.boyut || [])].join(' '));
        const b = (t.boyut || []).length;
        const satirlar = t.olcu.flatMap((ifade, i) => {
          const x = rol(t.id, k, i, t.olcu.length);
          if (x === '-') return [];
          const deger = b ? r.satirlar.map((s) => `${s.slice(0, b).map((v) => (v === '-' ? '(boş)' : v)).join(' / ')}: ${sayi(s[b + i])}`).join('; ') + (r.toplam ? `; toplam: ${sayi(r.toplam[i])}` : '') : sayi(r.satirlar[0][i]);
          return [{ rol: ROL_AD[x], ifade, sonuc: deger, ms: null, ...(b ? { boyutlar: t.boyut } : {}) }];
        });
        if (r.renk) satirlar.push({ rol: 'dogru', ad: 'Renk ifadesi', ifade: t.renk, sonuc: r.renk.map(sayi).join('; '), ms: null });
        const ileti = r.kontrol ? (r.kontrol.hata.trim() ? `Sözdizimi denetimi: ${r.kontrol.hata.trim().split(/\r?\n/).pop()}` : 'Sözdizimi denetimi hata bildirmedi.') : '';
        kanit.push({ kosu: kosu.id, test: t.id, ad: t.ad, tur: 'dogruluk', kosul: Object.entries(t.sec || {}).map(([f, v]) => `${f} = ${v} seçili`).join(', '), satirlar, yorum: ileti });
      }
      if (T.onbellek && kosu.onbellek && ilgili({ id: 'P00', kural: 'G1' })) {
        buyuk = kosu.satir;
        const ifade = [T.onbellek.ifade, T.onbellek.ifade, T.onbellek.bosluklu, T.onbellek.aciklamali];
        kanit.push({ kosu: kosu.id, test: 'P00', ad: 'Önbellek: aynı ifade ikinci kez', tur: 'onbellek', kosul: '', satirlar: Object.entries(kosu.onbellek).map(([ad, ms], i) => ({ rol: ROL_AD[rol('P00', k, i, 4)], ad, ifade: ifade[i], sonuc: '', ms })), yorum: '' });
      }
      for (const t of T.hiz.filter(ilgili)) {
        const r = kosu.hiz?.[t.id];
        if (!r) continue;
        buyuk = kosu.satir;
        const adlar = Object.keys(t.v);
        kanit.push({
          kosu: kosu.id, test: t.id, ad: t.ad, tur: 'hiz', kosul: '',
          satirlar: adlar.map((ad, i) => {
            const v = Array.isArray(t.v[ad]) ? t.v[ad] : [t.v[ad]];
            const temiz = (x) => x.replace("&Left('x',0*@n)", '').replace('+0*@n', '');
            const o = r[ad];
            return { rol: ROL_AD[rol(t.id, k, i, adlar.length)], ad, ifade: temiz(v.at(-1)), ...(v.length > 1 ? { boyutlar: v.slice(0, -1).map(temiz) } : {}), sonuc: sayi(o.sonuc) + (o.satir ? ` (${bin(o.satir)} satır)` : ''), ms: o.ms, ...(o.ilk !== undefined ? { ilkMs: o.ilk } : {}), enAzMs: o.enAz, enCokMs: o.enCok };
          }),
          yorum: t.olcut === 'enCok' ? 'Boyut ilk turdan sonra önbellekten geldi; oran ilk hesaplamadan alındı.' : t.id === 'P16' ? 'Sonuçlar farklı görünür, çünkü Pick’li tablonun toplam satırı boştur ve son satır yazılmıştır.' : t.id === 'P25' ? 'Sonuç sütunu toplam satırıdır; oranın toplamı 1 olmalıdır.' : '',
        });
      }
      for (const t of T.bellek.filter(ilgili)) {
        const r = kosu.bellek?.[t.id];
        if (!r) continue;
        buyuk = kosu.satir;
        kanit.push({ kosu: kosu.id, test: t.id, ad: t.ad, tur: 'bellek', kosul: '', satirlar: Object.entries(r).map(([ad, kb], i, l) => ({ rol: ROL_AD[rol(t.id, k, i, l.length)], ad, ifade: t.v[ad].join(' + '), sonuc: boyut(kb), ms: null, kb })), yorum: '' });
      }
    }
    const tablolar = [...new Set([...onEk].flatMap((x) => { const [no, p] = x.split('/'); return (TABLO[no][p] || []).map((ad) => `${no}/${ad}`); }))].map((x) => { const [no, ad] = x.split('/'); return tabloOku(script[no], ad); });
    const veri = [...[...onEk].map((x) => VERI[x]).filter(Boolean), ...(buyuk ? [`Hız ve bellek, ${bin(buyuk)} satırlık örnek hareket tablosunda ölçüldü.`] : [])].join(' ');
    if ((a.olcum === 'olculmedi') !== !kanit.length) throw new Error(`${k}: "${a.olcum}" yazıyor ama ${kanit.length} kanıt var`);
    cikti.kurallar[k] = { olcum: a.olcum, aciklama: a.aciklama, ornek: { yanlis: a.yanlis, dogru: a.dogru }, sonuc: doldur(a.sonuc), veri, tablolar, kanit };
  }
  // Ekranda süre yerine hatalı yazıma göre kaç kat olduğu gösterilir
  for (const r of Object.values(cikti.kurallar))
    for (const t of r.kanit) {
      const olcut = /ilk hesaplamadan/.test(t.yorum) ? 'enCokMs' : 'ms';
      // hatalı yazımı olmayan davranış ölçümünde ilk satır esas alınır
      const temel = t.satirlar.find((s) => s.rol === 'hatali' && s[olcut] != null) ?? (t.tur === 'hiz' && t.satirlar.every((s) => s.rol === 'referans') ? t.satirlar[0] : undefined);
      if (temel) for (const s of t.satirlar) if (s !== temel && s[olcut] != null) s.kat = kat(temel[olcut], s[olcut]) === null ? 1 : Number((temel[olcut] / Math.max(s[olcut], 1)).toPrecision(4));
    }
  fs.writeFileSync(yol('kural-kanit.json'), `${JSON.stringify(cikti, null, 1)}\n`, 'utf8');
  console.log(`kural-kanit.json yazıldı: ${Object.keys(cikti.kurallar).length} kural, ${cikti.kosular.length} koşu`);
}

function main() {
  const arg = process.argv.slice(2);
  const referans = oku('kural-referans.json');
  if (arg.includes('--kanit')) return kanitUret(referans), 0;
  if (arg.includes('--onayla')) {
    onayla(referans);
    console.log('Değişen kural varsa kural-aciklamalari.json içindeki metinleri de gözden geçirin; rakamlar kendiliğinden yenilenir, yorumlar yenilenmez.');
    return 0;
  }
  if (!arg.includes('--karsilastir')) {
    const [ortam, satir = String(referans.kosular.at(-1).satir)] = arg;
    if (!ortam) throw new Error('Ortam id\'si verin. Örnek: node surum-testi.js test');
    for (const no of [1, 2]) {
      fs.rmSync(yol(SONUC[no]), { force: true }); // eski sonuç yanlışlıkla karşılaştırılmasın
      const r = spawnSync(process.execPath, [yol('kural-testi.js'), ortam, satir, '--test', String(no)], { stdio: 'inherit' });
      if (r.status !== 0) throw new Error(`${no}. test tamamlanamadı; karşılaştırma yapılmadı.`);
      console.log();
    }
  }
  return karsilastir(referans) ? 2 : 0;
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(`HATA   ${e.message}`);
  process.exitCode = 1;
}
