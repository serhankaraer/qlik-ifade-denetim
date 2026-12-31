#!/usr/bin/env node
/**
 * Bağlantı denemesi: uygulamanın Qlik'ten okuduğu her şeyi TEK app üzerinde sırayla dener ve sonucu yazar.
 * Yalnız okur; Qlik'te hiçbir şeyi değiştirmez, app'i yüklemez.
 *
 *   npm run build
 *   node baglanti-test.js                      ilk ortam, son yüklenen yayımlanmış app
 *   node baglanti-test.js prod "App adı"       ortam id'si ve app adı ya da id'si
 *   node baglanti-test.js prod "App adı" --kullanici "SIRKET\ali"   ayrıca bu kişinin Qlik'te gördüğü app'ler (şifre istemez)
 *
 * Ayarlar uygulamanınkidir: server/config/local.json (ya da CONFIG_FILE).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const dist = path.join(__dirname, 'server', 'dist');
if (!fs.existsSync(path.join(dist, 'config.js'))) {
  console.error('Önce derleyin: npm run build');
  process.exit(1);
}
const { loadConfig } = require(path.join(dist, 'config.js'));
const { getirici, sertifikaOku } = require(path.join(dist, 'qlik', 'istek.js'));
const { QlikKaynagi } = require(path.join(dist, 'qlik', 'engine.js'));
const { qlikKimligi } = require(path.join(dist, 'auth', 'qlik-gorus.js'));
const { denetle } = require(path.join(dist, 'kural', 'denetle.js'));

let hata = 0;
async function adim(ad, f) {
  const t = Date.now();
  try {
    const s = await f();
    console.log(`TAMAM  ${ad} (${Date.now() - t} ms)${s.yazi ? `\n       ${s.yazi}` : ''}`);
    return s.deger;
  } catch (e) {
    hata++;
    console.log(`HATA   ${ad} (${Date.now() - t} ms)\n       ${e.message}`);
    return undefined;
  }
}

(async () => {
  const arg = process.argv.slice(2);
  const ki = arg.indexOf('--kullanici');
  const kullanici = ki < 0 ? undefined : arg.splice(ki, 2)[1];
  if (ki >= 0 && !kullanici) throw new Error('--kullanici "SIRKET\\ali" biçiminde yazın');
  const [ortamId, aranan] = arg;
  const cfg = loadConfig();
  const ortam = ortamId ? cfg.ortamlar.find((o) => o.id === ortamId) : cfg.ortamlar[0];
  if (!ortam) throw new Error(`Ortam yok: ${ortamId}. Olanlar: ${cfg.ortamlar.map((o) => o.id).join(', ')}`);
  const q = ortam.qlik;
  if (q.mode !== 'qlik') throw new Error('Bu ortam örnek veri kipinde (qlik.mode=mock); denenecek bağlantı yok.');
  console.log(`Ortam: ${ortam.ad}\nQRS: ${q.qrsUrl}\nEngine: ${q.engineUrl}\nKullanıcı: ${q.userDirectory}\\${q.userId}\n`);

  const kaynak = await adim('Ayar ve sertifika', async () => ({ deger: new QlikKaynagi(q) }));
  if (!kaynak) return;
  const liste = await adim('QRS: app listesi ve değişiklik zamanları', async () => {
    const r = await kaynak.liste();
    return { deger: r, yazi: `${r.appler.length} app, ${r.appler.filter((a) => a.published).length} yayımlanmış, son değiştireni bilinen ${r.appler.filter((a) => a.degistiren).length}${r.uyari ? `\n       UYARI: ${r.uyari}` : ''}` };
  });
  if (!liste) return;
  if (kullanici)
    await adim(`Engine: ${kullanici} kimliğiyle app listesi`, async () => {
      const l = new Set((await kaynak.kullaniciAppleri(qlikKimligi(kullanici, cfg.auth.qlikDizini))).map((x) => x.toLowerCase()));
      const n = liste.appler.filter((a) => l.has(a.id.toLowerCase())).length;
      return { yazi: `Qlik'te ${l.size} app görüyor, servis kullanıcısının listesinde olan ${n}${!l.size ? "\n       UYARI: liste boş. User directory adı (auth.qlikDizini), QMC'deki kullanıcı kaydı ve lisansına bakın" : n === liste.appler.length ? "\n       UYARI: servis kullanıcısıyla aynı sayıda. Kişi yönetici değilse kimliğin Qlik'e ulaşmadığından şüphelenin" : ''}` };
    });
  const k = (x) => String(x).toLocaleLowerCase('tr');
  const app = aranan
    ? liste.appler.find((a) => a.id === aranan) || liste.appler.find((a) => k(a.name) === k(aranan))
    : liste.appler.filter((a) => a.published).sort((a, b) => String(b.lastReloadTime || '').localeCompare(String(a.lastReloadTime || '')))[0];
  if (!app) {
    hata++;
    return console.log(`HATA   App bulunamadı: ${aranan || 'yayımlanmış app yok'}`);
  }
  console.log(`\nDenenen app: ${app.name} (${app.id})\n`);

  const get = getirici(q, q.engineUrl.replace(/^ws/, 'http'), /^wss:/.test(q.engineUrl) ? sertifikaOku(q) : undefined);
  let modelVar = false;
  for (const taban of ['/v1/apps/', '/api/v1/apps/']) {
    // iki yoldan birinin çalışması yeterli
    const r = await get(`${taban}${encodeURIComponent(app.id)}/data/metadata`).catch((e) => ({ status: 0, text: e.message }));
    let ozet = r.text.slice(0, 160).replace(/\s+/g, ' ');
    if (r.status === 200) {
      try {
        const d = JSON.parse(r.text);
        const sa = d.has_section_access;
        const dolu = (a) => d.fields.filter((f) => f[a] !== undefined).length;
        ozet = `${d.fields.length} alan, ${d.tables.length} tablo, section access: ${sa === true ? 'var' : sa === false ? 'yok' : 'bilgisi gelmiyor (var sayılır)'}, bellek boyutu gelen ${dolu('byte_size')} alan, türü gelen ${dolu('is_numeric')} alan, etiketi gelen ${dolu('tags')} alan`;
        const satir = new Map(d.tables.map((t) => [t.name, Number(t.no_of_rows)]));
        const tek = d.fields.filter((f) => !f.is_system && !f.distinct_only && f.total_count > 0 && (f.src_tables || []).length === 1);
        const bos = tek.filter((f) => f.total_count < satir.get(f.src_tables[0]));
        ozet += `\n       Kayıt sayısı gelen ${tek.length} alan, bunların satır sayısından az olanı ${bos.length} (0 ise boş değer bilgisi yok sayılır), döngüsel bağı kesilmiş tablo ${d.tables.filter((t) => t.is_loose).length}`;
        modelVar = true;
      } catch {
        ozet = `beklenmeyen yanıt: ${ozet}`;
      }
    }
    console.log(`       ${taban}…/data/metadata: HTTP ${r.status}, ${ozet}`);
  }
  if (!modelVar) hata++;
  console.log(modelVar ? 'TAMAM  Veri modeli, app açılmadan okundu' : 'HATA   Veri modeli okunamadı. Modele bakan kurallar çalışmaz; qlik.modelOkuma ayarı "veriyle" yapılabilir (app veriyle açılır, ağırdır).');

  const ic = await adim('Engine: app verisiz (noData) açıldı, nesneler okundu', async () => {
    const r = await kaynak.tam(app);
    const ifade = r.nesneler.reduce((n, x) => n + x.ifadeler.length, 0);
    return {
      deger: r,
      yazi: `${r.nesneler.length} nesne, ${ifade} ifade, ${r.degiskenler.length} değişken, ana ölçü ${r.anaOlculer.length}, ana boyut ${r.anaBoyutlar.length}, yer imi ${r.yerImleri.length}, denetlenen sayfa ${new Set(r.nesneler.map((x) => x.sayfaId).filter(Boolean)).size}, denetlenmeyen kişisel ya da topluluk sayfası ${r.disSayfa || 0}${r.okunamayan ? `\n       UYARI: ${r.okunamayan.sayi} nesne okunamadı (${r.okunamayan.ilk})` : ''}`,
    };
  });
  if (!ic) return;
  await adim('Denetim', async () => {
    const r = denetle(ic);
    const s = (o) => r.bulgular.filter((b) => b.onem === o).length;
    const tip = {};
    for (const n of ic.nesneler) tip[n.tip] = (tip[n.tip] || 0) + 1;
    return { yazi: `kritik ${s('kritik')}, uyarı ${s('uyari')}, bilgi ${s('bilgi')}, ayrıştırılamayan ifade ${r.ifadeler.filter((i) => i.cozulemedi).length}\n       Nesne tipleri: ${Object.entries(tip).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', ')}` };
  });
})()
  .catch((e) => {
    hata++;
    console.log(`HATA   ${e.message}`);
  })
  .finally(() => {
    console.log(hata ? `\n${hata} adım hata verdi. Bu çıktıyı olduğu gibi paylaşabilirsiniz (şifre ya da sertifika içermez, sunucu ve app adı içerir).` : '\nHepsi tamam.');
    process.exit(hata ? 1 : 0);
  });
