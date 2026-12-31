import { useEffect, useState } from 'react';
import { kararVer } from '../api';
import { baytYaz, nesneAdresi, sayiYaz, TUR_AD, zaman } from '../suz';
import type { Bulgu, IfadeOzet, Kural, Sonuc } from '../tipler';
import { kisaAd } from './AppGorunum';
import { Kopyala, Onemli } from './Parcalar';

export function BulguDetay({ s, b, kural, hubUrl, onNesne, onDegisti }: { s: Sonuc; b?: Bulgu; kural: Map<string, Kural>; hubUrl?: string; onNesne: (id: string) => void; onDegisti: () => void }) {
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

      <h4>Bulgu</h4>
      <p><Onemli o={b.onem} /> <b>{kisaAd(k)}</b> <span className="kod">{b.kural}</span> <span className="muted">{k && TUR_AD[k.tur]}</span></p>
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
      <KararKutusu key={b.id} s={s} b={b} onDegisti={onDegisti} />
    </div>
  );
}

/** İfadenin nesne içinde yazıldığı yer: "Ölçü 2: Tahsilat", "Ölçü 2: Tahsilat › Sıralama", "Başlık/metin (title)" */
function BolumYazi({ i }: { i: IfadeOzet }) {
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

function KararKutusu({ s, b, onDegisti }: { s: Sonuc; b: Bulgu; onDegisti: () => void }) {
  const [acik, setAcik] = useState(false);
  const [not, setNot] = useState('');
  const [kapsam, setKapsam] = useState<'nesne' | 'app'>('nesne');
  const [hata, setHata] = useState<string>();
  const [mesgul, setMesgul] = useState(false);
  useEffect(() => setHata(undefined), [acik]);
  const ayni = s.bulgular.filter((x) => x.kural === b.kural && x.anahtar === b.anahtar).length;
  const yap = async (x: { kaldir?: boolean }) => {
    setMesgul(true);
    try {
      await kararVer({ ortam: s.ortam, app: s.app.id, bulgu: b.id, kapsam, not, ...x });
      setAcik(false);
      onDegisti();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  };
  return (
    <div className="karar">
      {b.bilincli ? (
        <>
          <p>
            Bilinçli işaretlendi{b.bilincli.kapsam === 'app' ? " (app'teki bütün aynı parçalar)" : ''}: {b.bilincli.not || 'not yazılmamış'}
            <br />
            <span className="muted small">{[b.bilincli.kim, zaman(b.bilincli.zaman)].filter(Boolean).join(', ')}</span>
          </p>
          <button disabled={mesgul} onClick={() => yap({ kaldir: true })}>İşareti kaldır</button>
        </>
      ) : !acik ? (
        <button onClick={() => setAcik(true)} title="Bu bulgu bilerek böyle bırakıldıysa listeden düşer">Bilinçli olarak işaretle</button>
      ) : (
        <>
          <label>Neden böyle bırakıldı?<textarea rows={2} value={not} onChange={(e) => setNot(e.target.value)} autoFocus /></label>
          {ayni > 1 && (
            <label className="chk"><input type="checkbox" checked={kapsam === 'app'} onChange={(e) => setKapsam(e.target.checked ? 'app' : 'nesne')} /> App'teki {ayni} aynı parçanın hepsini işaretle</label>
          )}
          <div className="row"><button className="primary" disabled={mesgul} onClick={() => yap({})}>İşaretle</button><button onClick={() => setAcik(false)}>Vazgeç</button></div>
          <p className="muted small">Bulgu listeden ve sayılardan düşer. İfadenin bu parçası değişirse yeniden görünür.</p>
        </>
      )}
      {hata && <p className="red">{hata}</p>}
    </div>
  );
}
