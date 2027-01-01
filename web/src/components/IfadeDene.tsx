import { useEffect, useState } from 'react';
import { ifadeDene } from '../api';
import { boyutListesi, say } from '../suz';
import type { AppOzet, Kural, Sonuc } from '../tipler';
import { kisaAd } from './AppGorunum';
import { BulguDetay } from './BulguDetay';
import { Onemli, Renkli, Sayilar } from './Parcalar';
import { Ikon } from './Ikon';

/** Yapıştırılan ifade app'in değişkenleri ve modeliyle denetlenir; sonuç saklanmaz */
export function IfadeDene({ ortam, app, kural, onKural, onNesne, onKapat }: { ortam: string; app: AppOzet; kural: Map<string, Kural>; onKural: (id: string) => void; onNesne: (id: string) => void; onKapat: () => void }) {
  const [ifade, setIfade] = useState('');
  const [yer, setYer] = useState<'Ölçü' | 'Boyut'>('Ölçü');
  const [boyut, setBoyut] = useState('');
  const [s, setS] = useState<Sonuc>();
  const [secili, setSecili] = useState<string>();
  const [hata, setHata] = useState<string>();
  const [mesgul, setMesgul] = useState(false);
  /** gösterilen sonuç yazılan metnin mi */
  const [denenen, setDenenen] = useState('');
  const simdi = JSON.stringify([ifade, yer, boyut]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('[aria-label="Kural rehberi"]') && onKapat();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onKapat]);
  const denetle = async () => {
    if (!ifade.trim() || mesgul) return;
    setMesgul(true);
    setHata(undefined);
    try {
      const r = await ifadeDene({ ortam, app: app.id, ifade, yer, boyutlar: boyutListesi(boyut) });
      setS(r);
      setSecili(r.bulgular[0]?.id);
      setDenenen(simdi);
    } catch (e) {
      setS(undefined);
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  };
  const b = s?.bulgular.find((x) => x.id === secili);
  return (
    <div className="modal dene" onMouseDown={(e) => e.target === e.currentTarget && !ifade.trim() && onKapat()}>
      <div className="modal-ic rehber" role="dialog" aria-label="İfade dene">
        <div className="baslik">
          <div>
            <h2>İfade dene</h2>
            <span className="muted">{app.ad} · bu app'in değişkenleri, veri modeli ve öteki ifadeleriyle denetlenir. Hesaplanmaz, saklanmaz.</span>
          </div>
          <button onClick={onKapat}><Ikon ad="kapat" />Kapat</button>
        </div>
        <div className="dene-giris">
          <textarea
            rows={5} autoFocus spellCheck={false} placeholder="Sum({<Durum={'Açık'}>} Tutar)" aria-label="İfade" value={ifade} onChange={(e) => setIfade(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void denetle(); } }}
          />
          <div className="row">
            <div className="seg">{(['Ölçü', 'Boyut'] as const).map((x) => <button key={x} className={x === yer ? 'on' : ''} aria-pressed={x === yer} onClick={() => setYer(x)}>{x}</button>)}</div>
            <input value={boyut} onChange={(e) => setBoyut(e.target.value)} placeholder={yer === 'Boyut' ? 'Grafiğin öteki boyutları, virgülle (isteğe bağlı)' : 'Grafiğin boyutları, virgülle (isteğe bağlı)'} aria-label="Grafiğin boyutları" title="Boyut yazılırsa ölçü ile boyutun ilişkisine bakan kurallar da çalışır" />
            <button className="primary" disabled={mesgul || !ifade.trim()} onClick={denetle} title="Ctrl+Enter"><Ikon ad="dene" />{mesgul ? 'Denetleniyor…' : 'Denetle'}</button>
          </div>
          {hata && <p className="red">{hata}</p>}
          {s?.modelHata && <p className="muted small">Bu app'in veri modeli okunamadı; alan adları ve modele bakan kurallar denetlenmedi.</p>}
          {s && denenen !== simdi && <p className="muted small">İfade değişti; aşağıdaki sonuç önceki yazımın.</p>}
        </div>
        <div className="rehber-ic">
          {!s ? <div className="empty dene-bos">{hata ? '' : 'İfadeyi yapıştırıp Denetle’ye basın.'}</div> : !s.bulgular.length ? <div className="empty dene-bos">Bulgu yok. Söz dizimi ve kurallar açısından sorun görünmüyor; rakamın doğruluğu ayrıca kontrol edilmeli.</div> : (
            <>
              <div className="rehber-liste">
                <Sayilar s={say(s.bulgular)} top />
                <div className="kaydir">
                  {s.bulgular.map((x) => (
                    <button key={x.id} className={x.id === secili ? 'on' : ''} onClick={() => setSecili(x.id)}>
                      <Onemli o={x.onem} kisa /><span className="kod">{x.kural}</span>
                      <span className="dene-ad">{kisaAd(kural.get(x.kural))}<code className="tek"><Renkli metin={x.parca} /></code></span>
                    </button>
                  ))}
                </div>
              </div>
              <BulguDetay deneme s={s} b={b} kural={kural} kim="" onKural={onKural} onNesne={onNesne} onGit={() => undefined} onDegisti={() => undefined} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
