import type { AppListesi, AppOzet } from '../tipler';
import { appSuz, sayiYaz, zaman, type AppSira } from '../suz';
import { Liste, Sayilar } from './Parcalar';

interface Suz {
  q: string;
  stream: string;
  sira: AppSira;
}
const durumYazi = (a: AppOzet) =>
  a.durum === 'okunuyor' ? 'okunuyor…' : a.durum === 'beklemede' ? (a.okundu ? 'yenilenecek' : 'sırada') : a.durum === 'hata' ? 'okunamadı' : a.eski ? 'değişti, sonraki okumada yenilenir' : '';

export function AppListe({ liste, suz, setSuz, secili, onSec }: { liste: AppListesi; suz: Suz; setSuz: (s: Suz) => void; secili: string; onSec: (id: string) => void }) {
  const streamler = [...new Set(liste.appler.map((a) => a.stream).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'tr'));
  const l = appSuz(liste.appler, suz.q, suz.stream, suz.sira);
  return (
    <div className="side">
      <div className="ptitle">App'ler</div>
      <div className="filters">
        <input placeholder="App ya da sahip ara" value={suz.q} onChange={(e) => setSuz({ ...suz, q: e.target.value })} />
        <div className="row">
          <select value={suz.stream} onChange={(e) => setSuz({ ...suz, stream: e.target.value })} aria-label="Stream">
            <option value="">Tüm stream'ler</option>
            {streamler.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select value={suz.sira} onChange={(e) => setSuz({ ...suz, sira: e.target.value as AppSira })} aria-label="Sıralama">
            <option value="kritik">Kritik çoktan aza</option>
            <option value="yukleme">Son yüklenen önce</option>
            <option value="ad">Ada göre</option>
          </select>
        </div>
      </div>
      <ul className="list">
        <li className={secili ? '' : 'on'} onClick={() => onSec('')}>
          <div className="li-title">Tüm app'ler</div>
          <div className="li-sub">{sayiYaz(liste.appler.length)} app</div>
        </li>
        <Liste
          l={l}
          cizim={(a) => (
            <li key={a.id} className={a.id === secili ? 'on' : ''} onClick={() => onSec(a.id)}>
              <div className="li-title" title={a.ad}>{a.ad}</div>
              <div className="li-sub">{[a.stream, a.sahip].filter(Boolean).join(' · ')}</div>
              <div className="li-badges">
                <Sayilar s={a.sayilar} />
                {durumYazi(a) && <span className={`small ${a.durum === 'hata' ? 'red' : 'muted'}`}>{durumYazi(a)}</span>}
              </div>
            </li>
          )}
        />
      </ul>
    </div>
  );
}

/** Seçili app yokken: bütün app'lerin özeti */
export function TumAppler({ liste, suz, onSec }: { liste: AppListesi; suz: Suz; onSec: (id: string) => void }) {
  const l = appSuz(liste.appler, suz.q, suz.stream, suz.sira);
  const top = (f: (a: AppOzet) => number | undefined) => l.reduce((n, a) => n + (f(a) ?? 0), 0);
  const kutu = [
    ['App', l.length], ['Nesne', top((a) => a.nesne)], ['İfade', top((a) => a.ifade)], ['Kritik', top((a) => a.sayilar?.kritik), 'kritik'], ['Uyarı', top((a) => a.sayilar?.uyari), 'uyari'],
    ['Bilgi', top((a) => a.sayilar?.bilgi), 'bilgi'], ['Modele taşınacak', top((a) => a.modelIsi)],
  ] as [string, number, string?][];
  return (
    <div className="icerik">
      <div className="kutular">
        {kutu.map(([ad, n, c]) => (
          <div key={ad} className={`kutu ${c ?? ''}`}>
            <b>{sayiYaz(n)}</b>
            <span>{ad}</span>
          </div>
        ))}
      </div>
      <div className="kaydir">
        <table className="tablo tikla">
          <thead>
            <tr>
              <th>App</th><th>Stream</th><th className="r">Kritik</th><th className="r">Uyarı</th><th className="r">Bilgi</th><th className="r">Modele taşınacak</th><th className="r">Nesne</th><th>Son yükleme</th><th>Son okuma</th><th>Durum</th>
            </tr>
          </thead>
          <tbody>
            <Liste
              l={l}
              cizim={(a) => (
                <tr key={a.id} onClick={() => onSec(a.id)}>
                  <td><b>{a.ad}</b></td>
                  <td>{a.stream}</td>
                  <td className="r">{a.sayilar?.kritik ? <span className="say kritik">{sayiYaz(a.sayilar.kritik)}</span> : a.sayilar && 0}</td>
                  <td className="r">{sayiYaz(a.sayilar?.uyari)}</td>
                  <td className="r">{sayiYaz(a.sayilar?.bilgi)}</td>
                  <td className="r">{sayiYaz(a.modelIsi)}</td>
                  <td className="r">{sayiYaz(a.nesne)}</td>
                  <td className="nw">{zaman(a.sonYukleme)}</td>
                  <td className="nw">{zaman(a.okundu)}</td>
                  <td>
                    {durumYazi(a) && <span className={a.durum === 'hata' ? 'red' : 'muted'} title={a.hata}>{durumYazi(a)}{a.hata ? `: ${a.hata}` : ''}</span>}
                    {a.modelHata && <span className="muted" title={a.modelHata}> model okunamadı</span>}
                  </td>
                </tr>
              )}
            />
          </tbody>
        </table>
        {!l.length && <div className="empty">{liste.tarama.sonOkuma ? 'Bu süzgece uyan app yok.' : 'App listesi okunuyor…'}</div>}
      </div>
    </div>
  );
}
