import { useEffect, useMemo, useState } from 'react';
import { fetchYayimsiz } from '../api';
import { kucuk, sayiYaz, zaman } from '../suz';
import type { AdayApp } from '../tipler';
import { Liste } from './Parcalar';
import { Ikon } from './Ikon';

/** Taramaya girmeyen yayımlanmamış app'ler; seçilen app hemen okunur */
export function Yayimsiz({ ortam, onKapat, onSec }: { ortam: string; onKapat: () => void; onSec: (id: string) => Promise<void> }) {
  const [l, setL] = useState<AdayApp[]>();
  const [q, setQ] = useState('');
  const [hata, setHata] = useState<string>();
  const [mesgul, setMesgul] = useState(false);
  useEffect(() => {
    fetchYayimsiz(ortam).then((r) => setL(r.appler), (e) => setHata((e as Error).message));
  }, [ortam]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onKapat();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onKapat]);
  const k = kucuk(q.trim());
  const uyan = useMemo(() => (l ?? []).filter((a) => kucuk(`${a.ad} ${a.sahip ?? ''} ${a.id}`).includes(k)), [l, k]);
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onKapat()}>
      <div className="modal-ic yayimsiz-ic" role="dialog" aria-label="Yayımlanmamış app denetle">
        <div className="baslik">
          <h2>Yayımlanmamış app denetle</h2>
          <button onClick={onKapat}><Ikon ad="kapat" />Kapat</button>
        </div>
        <div className="aciklama">
          <p className="muted">Qlik'te görebildiğiniz yayımlanmamış app'ler listelenir. Seçtiğiniz app veri yüklenmeden okunur ve sol listeye eklenir. Kendiliğinden yenilenmez, 7 gün yeniden okunmazsa listeden düşer.</p>
          <input type="search" autoFocus placeholder="App ya da sahip ara" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="kaydir">
          {hata ? <div className="empty red">{hata}</div> : !l ? <div className="empty">Yükleniyor…</div> : !uyan.length ? (
            <div className="empty">{l.length ? 'Aramaya uyan app yok.' : 'Denetleyebileceğiniz yayımlanmamış app yok. Yeni app bir sonraki taramada burada görünür.'}</div>
          ) : (
            <table className="tablo tikla">
              <thead><tr><th>App</th><th>Sahip</th><th>Son değişiklik</th><th /></tr></thead>
              <tbody>
                <Liste
                  l={uyan}
                  cizim={(a) => (
                    <tr key={a.id}>
                      <td><b>{a.ad}</b></td>
                      <td className="nw">{a.sahip}</td>
                      <td className="nw">{zaman(a.degisti)}</td>
                      <td className="r"><button disabled={mesgul} onClick={() => { setMesgul(true); void onSec(a.id); }}><Ikon ad="yenile" />Şimdi denetle</button></td>
                    </tr>
                  )}
                />
              </tbody>
            </table>
          )}
        </div>
        {!!l?.length && <div className="alt muted small">{sayiYaz(uyan.length)} app</div>}
      </div>
    </div>
  );
}
