import { useEffect, useMemo, useState } from 'react';
import { katmanlar } from '../../../server/src/ifade/ac';
import { kararVer } from '../api';
import { baytYaz, bekliyor, degisimSatirlari, ISARET_AD, nesneAdresi, onayli, say, sayiYaz, sinifMi, SINIF_AD, zaman } from '../suz';
import type { Bulgu, IfadeOzet, Isaret, Kural, Oneri, Sonuc } from '../tipler';
import { kisaAd } from './AppGorunum';
import { AcilanYazi, Katmanli, KatmanDugmeleri } from './Katmanli';
import { Kopyala, Onemli, Renkli, Sayilar, Siniflar } from './Parcalar';
import { Ikon } from './Ikon';

export function BulguDetay({ s, b, kural, kim, hubUrl, onNesne, onGit, onDegisti, onKural, deneme }: { /** yapıştırılan ifade: nesnesi ve bilinçli işareti yok */ deneme?: boolean; /** kural rehberini açar */ onKural: (id: string) => void; s: Sonuc; b?: Bulgu; kural: Map<string, Kural>; kim: string; hubUrl?: string; /** orta panelde bulguya gider */ onGit: (b: Bulgu) => void; onNesne: (id: string) => void; onDegisti: () => void }) {
  if (!b) return <div className="details muted">Ayrıntısını görmek için listeden bir bulgu seçin.</div>;
  const k = kural.get(b.kural);
  const n = s.nesneler.find((x) => x.id === b.nesneId);
  const i = b.ifade === undefined ? undefined : s.ifadeler[b.ifade];
  const ad = new Map(s.nesneler.map((x) => [x.id, x]));
  const is = s.modelIsleri.find((x) => x.bulgular.includes(b.id));
  // alan bulgusunda düzelen nesneler, alanı kullananlardır
  const birlikte = new Set((b.duzeltme ? s.bulgular.filter((x) => x.duzeltme === b.duzeltme && x.oncelik === b.oncelik && !onayli(x)) : [b]).flatMap((x) => (n?.alan ? (x.ilgili ?? []) : [x.nesneId]))).size;
  return (
    <div className="details">
      {!deneme && <><h3>{n?.baslik}</h3>
      <dl className="nerede">
        <dt>{n?.alan ? 'Tür' : 'Nesne'}</dt>
        <dd>
          {n?.alan ? `veri modeli ${n.tip === 'tablo' ? 'tablosu' : 'alanı'}` : n?.tip} {n && (!n.grup || n.grup === 'anaNesne') && <code className="muted">{n.id}</code>}
          {hubUrl && n && (!n.grup || n.grup === 'anaNesne') && n.id !== n.sayfaId && (
            <> <a href={nesneAdresi(hubUrl, s.app.id, n.id)} target="_blank" rel="noreferrer" title="Yalnız bu nesneyi Qlik'te açar"><Ikon ad="disari" boy={12} />Nesneyi aç</a></>
          )}
        </dd>
        {n?.alan && n.tip === 'tablo' ? null : n?.alan ? (
          <>
            <dt>{n.alan.tablolar.length > 1 ? 'Tablolar' : 'Tablo'}</dt>
            <dd>{n.alan.tablolar.join(', ')}</dd>
            <dt>Farklı değer</dt>
            <dd>{sayiYaz(n.alan.farkli)}</dd>
            {n.alan.bayt !== undefined && <><dt>Bellekte</dt><dd>{baytYaz(n.alan.bayt)}</dd></>}
          </>
        ) : (
          <>
            <dt>{n?.grup ? 'Yeri' : 'Sayfa'}</dt>
            <dd>{n?.sayfa}</dd>
            <dt>Bölüm</dt>
            <dd>{i ? <BolumYazi i={i} /> : 'Nesne ayarı'}</dd>
          </>
        )}
        {!!n?.boyutlar.length && n.grup !== 'yerImi' && <><dt>Boyutlar</dt><dd>{n.boyutlar.join(', ')}</dd></>}
      </dl>
      {n?.boyutTanim?.filter((x) => x.tanim !== i?.metin).map((x) => (
        <details key={`${n.id}|${x.ad}|${x.tanim}`} className="olasi">
          <summary>Boyuttaki değişkenler: {x.ad}</summary>
          <Katmanli metin={x.tanim} tanim={s.degiskenTanimlari} />
        </details>
      ))}</>}

      {i && (
        <>
          <Ifade key={`${s.app.id}|${b.ifade}`} i={i} b={b} tanim={s.degiskenTanimlari} />
        </>
      )}

      {i && !deneme && <Otekiler s={s} b={b} kural={kural} onGit={onGit} />}

      <section className={`kart t-${b.onem}`}>
      <h4><Ikon ad={b.onem} sinif={`onem-ikon ${b.onem}`} />Bulgu</h4>
      <p><Onemli o={b.onem} /> <b>{kisaAd(k)}</b> <span className="kod">{b.kural}</span></p>
      <Siniflar b={b} k={k} />
      {birlikte > 1 && <p className="muted">Tek düzeltmeyle {sayiYaz(birlikte)} nesne düzelir.</p>}
      {k && !sinifMi(k.onem) && <p><button className="kucuk" onClick={() => onKural(b.kural)}><Ikon ad="kitap" boy={13} />Kural bilgisi ve test sonucu</button></p>}
      <p>{b.aciklama}</p>
      <h4>{SINIF_AD.tur}</h4>
      <p>{k?.etki}.</p>
      </section>
      <section className="kart aksiyon">
      <h4><Ikon ad="aksiyon" />Aksiyon</h4>
      {b.tasinmaz && (
        <p className="not">
          {b.tasinmaz === 'secim' ? 'Bu parça seçime bağlı, modele taşınamaz.' : 'Hesaplama seçimden bağımsız ama app’te section access var ya da olup olmadığı bilinmiyor; modele taşınırsa kısıtlı kullanıcı bütün verinin toplamını görür.'} Script’e taşıma önerisi burada geçerli değil.
        </p>
      )}
      <p>{k?.aksiyon}.</p>
      </section>
      {is?.script && n?.alan && (
        <>
          <h4>Script taslağı</h4>
          <pre className="ifade oneri">{is.script}</pre>
          <Kopyala metin={is.script} /> <span className="muted small">{is.not}</span>
        </>
      )}
      {b.oneri && (
        <>
          <h4><Ikon ad="oneri" />Bu ifade için öneri</h4>
          <pre className="ifade oneri"><Renkli metin={b.oneri} /></pre>
          <Kopyala metin={b.oneri} /> <span className="muted small">Uygulamadan önce eski ve yeni rakamı karşılaştırın.</span>
        </>
      )}
      {!!b.oneriler?.length && (
        <>
          <h4><Ikon ad="oneri" />{b.oneriler.length > 1 ? 'Amacına göre öneriler' : 'Bu bulgu için öneri'}</h4>
          {b.oneriler.length > 1 && <p className="muted small">Doğru yazım ifadenin amacına bağlı; duruma uyanı seçin.</p>}
          {b.oneriler.map((o, n) => <OneriKutusu key={n} o={o} />)}
          <p className="muted small">Uygulamadan önce eski ve yeni rakamı karşılaştırın.</p>
        </>
      )}
      {b.oneriYok && (
        <>
          <h4>Hazır öneri neden yok</h4>
          <p>{b.oneriYok}</p>
        </>
      )}
      {!!b.ilgili?.length && (
        <>
          <h4>{n?.alan ? (n.tip === 'tablo' ? 'Alanlarını kullanan nesneler' : 'Kullanıldığı nesneler') : 'Aynı durumdaki nesneler'} ({b.ilgili.length})</h4>
          <ul>
            {b.ilgili.slice(0, 50).map((x) => (
              <li key={x}><button className="link" onClick={() => onNesne(x)}>{ad.get(x)?.baslik ?? x}</button> <span className="muted">{ad.get(x)?.sayfa}</span></li>
            ))}
          </ul>
        </>
      )}
      {deneme ? null : s.app.istek ? <div className="karar"><p className="muted small">Yayımlanmamış app'te bulgu bilinçli işaretlenmez; app yayımlanıp taranınca işaretlenebilir.</p></div> : <KararKutusu key={b.id} s={s} b={b} kim={kim} onDegisti={onDegisti} />}
    </div>
  );
}

/** Bir durum için öneri: her parçası ayrı kopyalanır, dayandığı varsayım altında yazar */
function OneriKutusu({ o }: { o: Oneri }) {
  return (
    <div className="oneri-kutu">
      {o.niyet && <p><b>{o.niyet}:</b></p>}
      {o.parcalar.map((p, n) => (
        <div key={n} className="oneri-parca">
          {p.ad && <span className="muted small">{p.ad}</span>}
          <pre className="ifade oneri">{p.duz ? p.metin : <Renkli metin={p.metin} />}</pre>
          <Kopyala metin={p.metin} />
        </div>
      ))}
      {o.uyari && <p className="not">{o.uyari}</p>}
    </div>
  );
}

/** İfadenin nesne içinde yazıldığı yer: "Ölçü 2: Tahsilat", "Ölçü 2: Tahsilat › Sıralama", "Başlık/metin (title)" */
export function BolumYazi({ i }: { i: IfadeOzet }) {
  const k = i.konum;
  const satir = !!k && /^(Ölçü|Boyut|Liste alanı)( \d+)?(:|$)/.test(k);
  return (
    <>
      <b>{satir ? k : [i.yer, i.etiket].filter(Boolean).join(': ')}</b>
      {satir && !k!.startsWith(i.yer) && !(i.yer === 'Boyut') && <> › {i.yer}</>}
      {k && !satir && <> <code className="muted">{k}</code></>}
      {i.kutuphane && <span className="muted"> (ana öğe: {i.kutuphane})</span>}
    </>
  );
}

/** Değişkenler açılmış hali; iç içe değişken varsa katman katman, metin seçen açılım varsa olası yazımlar */
function Ifade({ i, b, tanim }: { i: IfadeOzet; b: Bulgu; tanim?: Record<string, string> }) {
  const k = useMemo(() => {
    const m = new Map(Object.entries(tanim ?? {}));
    const x = katmanlar(i.metin, m);
    // bulgunun yeri, $(=…) içi açılmamış metne göre yazılıdır; tam açık metindeki yeri aynı açılımla bulunur
    const tam = x.metin[x.metin.length - 1];
    const temel = i.acik ?? i.metin;
    const ac = (y: string) => { const z = katmanlar(y, m).metin; return z[z.length - 1]; };
    let yer: [number, number] | undefined;
    if (b.bas !== undefined && b.son !== undefined) {
      if (temel === tam) yer = [b.bas, b.son];
      else if (ac(temel) === tam) {
        const parca = ac(temel.slice(b.bas, b.son));
        const bas = ac(temel.slice(0, b.bas)).length;
        if (tam.startsWith(parca, bas)) yer = [bas, bas + parca.length];
        else if (tam.includes(parca)) yer = [tam.indexOf(parca), tam.indexOf(parca) + parca.length];
      }
    }
    return { ...x, yer, adlar: new Set(m.keys()) };
  }, [i, b, tanim]);
  const son = k.ad.length;
  const [secilen, setSecilen] = useState<number>();
  const n = Math.min(secilen ?? son, son);
  // tam açıkken yeri bulunamayan parça hiç işaretlenmez; değişkensiz ifadede metin aynen gösterilir
  const metin = n === 0 ? i.metin : k.metin[n];
  const yer = son === 0 && !i.acik ? [b.bas, b.son] : n === son ? k.yer : undefined;
  return (
    <>
      <h4><Ikon ad="ifade" />İfade</h4>
      {son > 0 && (
        <>
          <p className="muted small">{son === 1 ? 'Değişken var, tek katman.' : `İç içe değişken var, ${son} katman.`}{b.degisken ? ` Sorunlu parça ${b.degisken} değişkeninde.` : ''}</p>
          <KatmanDugmeleri ad={k.ad} n={n} setN={setSecilen} />
        </>
      )}
      <pre className="ifade"><Renkli metin={metin} bas={yer?.[0]} son={yer?.[1]} degiskenler={k.adlar} /></pre>
      <AcilanYazi ad={k.ad} n={n} />
      {i.olasi && (
        <details className="olasi" open={i.olasi.n <= 3}>
          <summary>$(…) açılımının {sayiYaz(i.olasi.n)} olası yazımı var{i.olasi.n > i.olasi.l.length && i.olasi.n > 20 ? `, ilk ${i.olasi.l.length} tanesi denetlendi` : ', hepsi denetlendi'}</summary>
          {i.olasi.l.map((x) => <pre key={x} className="ifade"><Renkli metin={x} degiskenler={k.adlar} /></pre>)}
        </details>
      )}
    </>
  );
}

/** Aynı ifadedeki bütün bulgular: özet hep görünür, liste istenince açılır */
function Otekiler({ s, b, kural, onGit }: { s: Sonuc; b: Bulgu; kural: Map<string, Kural>; onGit: (b: Bulgu) => void }) {
  const [acik, setAcik] = useState(false);
  const l = s.bulgular.filter((x) => x.ifade === b.ifade).sort((x, y) => Number(onayli(x)) - Number(onayli(y)) || (x.bas ?? 0) - (y.bas ?? 0));
  if (l.length < 2) return <p className="muted small">Bu ifadede başka bulgu yok.</p>;
  return (
    <div className="otekiler">
      <div className="otekiler-bas">
        <b>Bu ifadedeki bütün bulgular</b> <Sayilar s={say(l)} top />
        <button className="kucuk" aria-expanded={acik} onClick={() => setAcik(!acik)}><Ikon ad={acik ? 'asagi' : 'yana'} boy={13} />{acik ? 'Gizle' : 'Göster'}</button>
      </div>
      {acik && (
        <ul>
          {l.map((x) => (
            <li key={x.id} className={x.id === b.id ? 'on' : ''}>
              <Onemli o={x.onem} kisa />
              <div>
                {x.id === b.id ? <b>{kisaAd(kural.get(x.kural))}</b> : <button className="link" title="Orta panelde bu bulguya git" onClick={() => onGit(x)}>{kisaAd(kural.get(x.kural))}</button>} <span className="kod">{x.kural}</span>
                {onayli(x) && <span className="rozet">onaylı bilinçli</span>}
                <code className="tek" title={x.parca}><Renkli metin={x.parca} /></code>
                <span className="muted small">{x.aciklama}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** İşaretten sonra değişen yazım: eski ve yeni yan yana (dar panelde alt alta), farklı kısım işaretli */
function Degisim({ d }: { d: NonNullable<Isaret['degisim']> }) {
  const satirlar = degisimSatirlari(d);
  return (
    <div className="degisim">
      <p className="not">
        {d.eski ? `${d.onayliydi ? 'Onaydan' : 'İşaretten'} sonra değişti; yeniden onay gerekiyor.` : `Aynı parça ${d.onayliydi ? 'onaydan' : 'işaretten'} sonra bu ifadeye de yazılmış; app geneli işaret onu kapsamıyor, ayrıca onay gerekiyor.`}
      </p>
      {satirlar.map((x) => (
        <div key={x.ad}>
          <p><b>{x.ad}</b></p>
          <div className="yanyana">
            <Yazim ad="Eski" sinif="eski" metin={x.eski} fark={x.fark?.[0]} />
            <Yazim ad="Yeni" sinif="yeni" metin={x.yeni} fark={x.fark?.[1]} />
          </div>
        </div>
      ))}
    </div>
  );
}
const Yazim = ({ ad, sinif, metin, fark }: { ad: string; sinif: string; metin?: string; fark?: [number, number] }) => (
  <div>
    <span className="muted small">{ad}</span>
    {metin === undefined ? <p className="muted">yok</p> : <pre className={`ifade ${sinif}`}><Renkli metin={metin} bas={fark?.[0]} son={fark?.[1]} /></pre>}
  </div>
);

function KararKutusu({ s, b, kim, onDegisti }: { s: Sonuc; b: Bulgu; kim: string; onDegisti: () => void }) {
  const [acik, setAcik] = useState(false);
  const [not, setNot] = useState('');
  const [kapsam, setKapsam] = useState<'nesne' | 'app'>('nesne');
  const [hata, setHata] = useState<string>();
  const [mesgul, setMesgul] = useState(false);
  useEffect(() => setHata(undefined), [acik]);
  const ayni = s.bulgular.filter((x) => x.kural === b.kural && x.anahtar === b.anahtar).length;
  const yetki = s.yetki ?? { isaretler: false, onaylar: false };
  const k = b.bilincli;
  const yap = async (islem: 'isaretle' | 'kaldir' | 'onayla' | 'reddet') => {
    setMesgul(true);
    setHata(undefined);
    try {
      await kararVer({ ortam: s.ortam, app: s.app.id, bulgu: b.id, islem, kapsam, not, ozet: k?.ozet });
      setAcik(false);
      setNot('');
      onDegisti();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  };
  const kendi = !!kim && k?.kim === kim;
  const isaretlenir = (!k || k.durum === 'red') && yetki.isaretler;
  return (
    <div className="karar">
      {k && (
        <p>
          <b>{ISARET_AD[k.durum ?? 'bekliyor']}</b>{k.kapsam === 'app' ? " (app'teki bütün aynı parçalar)" : ''}: {k.not || 'neden yazılmamış'}
          <br />
          <span className="muted small">İşaretleyen: {[k.kim, zaman(k.zaman)].filter(Boolean).join(', ')}</span>
          {k.onay && <><br /><span className="muted small">{k.degisim ? 'Önceki karar' : k.durum === 'red' ? 'Reddeden' : 'Onaylayan'}: {[k.onay.kim, zaman(k.onay.zaman), k.onay.not].filter(Boolean).join(', ')}</span></>}
        </p>
      )}
      {k?.degisim && <Degisim d={k.degisim} />}
      {bekliyor(b) && yetki.onaylar && kendi && <p className="muted small">Kendi işaretiniz; başka bir onaylayan onaylamalı.</p>}
      {bekliyor(b) && yetki.onaylar && !kendi && (
        <>
          <label>Onay ya da ret notu (isteğe bağlı)<textarea rows={2} value={not} onChange={(e) => setNot(e.target.value)} /></label>
          <div className="row"><button className="primary" disabled={mesgul} onClick={() => yap('onayla')}><Ikon ad="tamam" />Onayla</button><button disabled={mesgul} onClick={() => yap('reddet')}><Ikon ad="kapat" />Reddet</button></div>
        </>
      )}
      {k && (yetki.isaretler || yetki.onaylar) && <button className="kucuk" disabled={mesgul} onClick={() => yap('kaldir')}><Ikon ad="temizle" boy={13} />İşareti kaldır</button>}
      {isaretlenir && !acik && <div><button onClick={() => setAcik(true)} title="Bu bulgu bilerek böyle bırakıldıysa işaretleyin; onaylayan karar verir"><Ikon ad="onay" />{k ? 'Yeniden bilinçli işaretle' : 'Bilinçli olarak işaretle'}</button></div>}
      {isaretlenir && acik && (
        <>
          <label>Neden böyle bırakıldı?<textarea rows={2} value={not} onChange={(e) => setNot(e.target.value)} autoFocus /></label>
          {ayni > 1 && (
            <label className="chk"><input type="checkbox" checked={kapsam === 'app'} onChange={(e) => setKapsam(e.target.checked ? 'app' : 'nesne')} /> App'teki {ayni} aynı parçanın hepsini işaretle</label>
          )}
          <div className="row"><button className="primary" disabled={mesgul || !not.trim()} onClick={() => yap('isaretle')}><Ikon ad="gonder" />Onaya gönder</button><button onClick={() => setAcik(false)}><Ikon ad="kapat" />Vazgeç</button></div>
          <p className="muted small">Onaylanana kadar hata sayılır. Onaylanınca sayılardan düşer, kendi kategorisinde etiketiyle ve Bilinçliler sekmesinde görünür. İfade ya da kullandığı bir değişken değişirse işaret yeniden onaya düşer; onaylayan eski ve yeni halini görür.</p>
        </>
      )}
      {!k && !yetki.isaretler && <p className="muted small">Bulguyu bilinçli işaretlemek için geliştirici rolü gerekir.</p>}
      {hata && <p className="red">{hata}</p>}
    </div>
  );
}
