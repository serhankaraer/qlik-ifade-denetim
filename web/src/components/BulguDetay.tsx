import { useEffect, useState } from 'react';
import { kararVer } from '../api';
import { baytYaz, bekliyor, ISARET_AD, nesneAdresi, onayli, say, sayiYaz, TUR_AD, zaman } from '../suz';
import type { Bulgu, IfadeOzet, Kural, Sonuc } from '../tipler';
import { kisaAd } from './AppGorunum';
import { Kopyala, Onemli, Sayilar } from './Parcalar';

export function BulguDetay({ s, b, kural, kim, hubUrl, onNesne, onGit, onDegisti, onKural }: { /** kural rehberini açar */ onKural: (id: string) => void; s: Sonuc; b?: Bulgu; kural: Map<string, Kural>; kim: string; hubUrl?: string; /** orta panelde bulguya gider */ onGit: (b: Bulgu) => void; onNesne: (id: string) => void; onDegisti: () => void }) {
  if (!b) return <div className="details muted">Ayrıntısını görmek için listeden bir bulgu seçin.</div>;
  const k = kural.get(b.kural);
  const n = s.nesneler.find((x) => x.id === b.nesneId);
  const i = b.ifade === undefined ? undefined : s.ifadeler[b.ifade];
  const ad = new Map(s.nesneler.map((x) => [x.id, x]));
  const is = s.modelIsleri.find((x) => x.bulgular.includes(b.id));
  return (
    <div className="details">
      <h3>{n?.baslik}</h3>
      <dl className="nerede">
        <dt>{n?.alan ? 'Tür' : 'Nesne'}</dt>
        <dd>
          {n?.alan ? `veri modeli ${n.tip === 'tablo' ? 'tablosu' : 'alanı'}` : n?.tip} {n && (!n.grup || n.grup === 'anaNesne') && <code className="muted">{n.id}</code>}
          {hubUrl && n && (!n.grup || n.grup === 'anaNesne') && n.id !== n.sayfaId && (
            <> <a href={nesneAdresi(hubUrl, s.app.id, n.id)} target="_blank" rel="noreferrer" title="Yalnız bu nesneyi Qlik'te açar">Nesneyi aç</a></>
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

      {i && (
        <>
          <h4>İfade</h4>
          <Ifade metin={i.acik ?? i.metin} bas={b.bas} son={b.son} />
          {i.acik && (
            <>
              <h4>Yazıldığı gibi{b.degisken ? `, sorunlu parça ${b.degisken} değişkeninde` : ''}</h4>
              <pre className="ifade">{i.metin}</pre>
            </>
          )}
        </>
      )}

      {i && <Otekiler s={s} b={b} kural={kural} onGit={onGit} />}

      <h4>Bulgu</h4>
      <p><Onemli o={b.onem} /> <b>{kisaAd(k)}</b> <span className="kod">{b.kural}</span> <span className="muted">{k && TUR_AD[k.tur]}</span></p>
      {k && k.onem !== 'cozulemedi' && <p><button className="link" onClick={() => onKural(b.kural)}>Kural bilgisi ve test sonucu</button></p>}
      <p>{b.aciklama}</p>
      <h4>Etki</h4>
      <p>{k?.etki}.</p>
      <h4>Aksiyon</h4>
      {b.tasinmaz && (
        <p className="not">
          {b.tasinmaz === 'secim' ? 'Bu parça seçime bağlı, modele taşınamaz.' : 'Hesap seçimden bağımsız ama app’te section access var ya da olup olmadığı bilinmiyor; modele taşınırsa kısıtlı kullanıcı bütün verinin toplamını görür.'} Script’e taşıma önerisi burada geçerli değil.
        </p>
      )}
      <p>{k?.aksiyon}.</p>
      {is?.script && n?.alan && (
        <>
          <h4>Script taslağı</h4>
          <pre className="ifade oneri">{is.script}</pre>
          <Kopyala metin={is.script} /> <span className="muted small">{is.not}</span>
        </>
      )}
      {b.oneri && (
        <>
          <h4>Bu ifade için öneri</h4>
          <pre className="ifade oneri">{b.oneri}</pre>
          <Kopyala metin={b.oneri} /> <span className="muted small">Uygulamadan önce eski ve yeni rakamı karşılaştırın.</span>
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
      <KararKutusu key={b.id} s={s} b={b} kim={kim} onDegisti={onDegisti} />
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

function Ifade({ metin, bas, son }: { metin: string; bas?: number; son?: number }) {
  if (bas === undefined || son === undefined || bas < 0 || son > metin.length) return <pre className="ifade">{metin}</pre>;
  return (
    <pre className="ifade">
      {metin.slice(0, bas)}
      <mark>{metin.slice(bas, son)}</mark>
      {metin.slice(son)}
    </pre>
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
        <button className="link" aria-expanded={acik} onClick={() => setAcik(!acik)}>{acik ? 'Gizle' : 'Göster'}</button>
      </div>
      {acik && (
        <ul>
          {l.map((x) => (
            <li key={x.id} className={x.id === b.id ? 'on' : ''}>
              <Onemli o={x.onem} kisa />
              <div>
                {x.id === b.id ? <b>{kisaAd(kural.get(x.kural))}</b> : <button className="link" title="Orta panelde bu bulguya git" onClick={() => onGit(x)}>{kisaAd(kural.get(x.kural))}</button>} <span className="kod">{x.kural}</span>
                {onayli(x) && <span className="rozet">onaylı bilinçli</span>}
                <code className="tek" title={x.parca}>{x.parca}</code>
                <span className="muted small">{x.aciklama}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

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
      await kararVer({ ortam: s.ortam, app: s.app.id, bulgu: b.id, islem, kapsam, not });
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
          {k.onay && <><br /><span className="muted small">{k.durum === 'red' ? 'Reddeden' : 'Onaylayan'}: {[k.onay.kim, zaman(k.onay.zaman), k.onay.not].filter(Boolean).join(', ')}</span></>}
        </p>
      )}
      {bekliyor(b) && yetki.onaylar && kendi && <p className="muted small">Kendi işaretiniz; başka bir onaylayan onaylamalı.</p>}
      {bekliyor(b) && yetki.onaylar && !kendi && (
        <>
          <label>Onay ya da ret notu (isteğe bağlı)<textarea rows={2} value={not} onChange={(e) => setNot(e.target.value)} /></label>
          <div className="row"><button className="primary" disabled={mesgul} onClick={() => yap('onayla')}>Onayla</button><button disabled={mesgul} onClick={() => yap('reddet')}>Reddet</button></div>
        </>
      )}
      {k && (yetki.isaretler || yetki.onaylar) && <button className="link" disabled={mesgul} onClick={() => yap('kaldir')}>İşareti kaldır</button>}
      {isaretlenir && !acik && <div><button onClick={() => setAcik(true)} title="Bu bulgu bilerek böyle bırakıldıysa işaretleyin; onaylayan karar verir">{k ? 'Yeniden bilinçli işaretle' : 'Bilinçli olarak işaretle'}</button></div>}
      {isaretlenir && acik && (
        <>
          <label>Neden böyle bırakıldı?<textarea rows={2} value={not} onChange={(e) => setNot(e.target.value)} autoFocus /></label>
          {ayni > 1 && (
            <label className="chk"><input type="checkbox" checked={kapsam === 'app'} onChange={(e) => setKapsam(e.target.checked ? 'app' : 'nesne')} /> App'teki {ayni} aynı parçanın hepsini işaretle</label>
          )}
          <div className="row"><button className="primary" disabled={mesgul || !not.trim()} onClick={() => yap('isaretle')}>Onaya gönder</button><button onClick={() => setAcik(false)}>Vazgeç</button></div>
          <p className="muted small">Onaylanana kadar hata sayılır. Onaylanınca sayılardan düşer, kendi kategorisinde etiketiyle ve Bilinçliler sekmesinde görünür. İfadenin bu parçası değişirse işaret düşer.</p>
        </>
      )}
      {!k && !yetki.isaretler && <p className="muted small">Bulguyu bilinçli işaretlemek için geliştirici rolü gerekir.</p>}
      {hata && <p className="red">{hata}</p>}
    </div>
  );
}
