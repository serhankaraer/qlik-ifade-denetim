import type { AppListesi, AppOzet } from '../tipler';
import { appSecenek, appSuz, appSuzgeciVar, BOS_APP_SUZGECI, sayiYaz, zaman, type AppAlani, type AppSira, type AppSuzgeci } from '../suz';
import { asOptions, MultiSelect } from './MultiSelect';
import { Liste, Sayilar } from './Parcalar';

const ALAN_AD: Record<AppAlani, string> = { stream: "Tüm stream'ler", app: "Tüm app'ler", sahip: 'Tüm sahipler', degistiren: 'Tüm değiştirenler' };
const ALAN_IPUCU: Record<AppAlani, string> = { stream: 'Stream', app: 'App', sahip: "App'in sahibi", degistiren: 'Sayfa, ana öğe ya da değişkenleri son değiştiren kişi' };
const durumYazi = (a: AppOzet) =>
  a.durum === 'okunuyor' ? 'okunuyor…' : a.durum === 'beklemede' ? (a.okundu ? 'yenilenecek' : 'sırada') : a.durum === 'hata' ? 'okunamadı' : a.eski ? 'değişti, sonraki okumada yenilenir' : '';

export function AppListe({ liste, suz, setSuz, secili, onSec }: { liste: AppListesi; suz: AppSuzgeci; setSuz: (s: AppSuzgeci) => void; secili: string; onSec: (id: string) => void }) {
  const l = appSuz(liste.appler, suz);
  return (
    <div className="side">
      <div className="ptitle">App'ler</div>
      <div className="filters">
        <input type="search" placeholder="App, stream, sahip, son değiştiren ara" value={suz.q} onChange={(e) => setSuz({ ...suz, q: e.target.value })} />
        {([['stream', 'app'], ['sahip', 'degistiren']] as AppAlani[][]).map((r) => (
          <div className="row" key={r[0]}>
            {r.map((k) => (
              <MultiSelect key={k} all={ALAN_AD[k]} title={ALAN_IPUCU[k]} groups={asOptions(appSecenek(liste.appler, suz, k))} value={suz[k]} onChange={(v) => setSuz({ ...suz, [k]: v })} />
            ))}
          </div>
        ))}
        <div className="row alt-satir">
          <select value={suz.sira} onChange={(e) => setSuz({ ...suz, sira: e.target.value as AppSira })} aria-label="Sıralama">
            <option value="kritik">Kritik çoktan aza</option>
            <option value="yukleme">Son yüklenen önce</option>
            <option value="ad">Ada göre</option>
          </select>
          <button className="link" disabled={!appSuzgeciVar(suz)} onClick={() => setSuz({ ...BOS_APP_SUZGECI, sira: suz.sira })}>Süzgeci temizle</button>
        </div>
      </div>
      <ul className="list">
        <li className={secili ? '' : 'on'} onClick={() => onSec('')}>
          <div className="li-title">Tüm app'ler</div>
          <div className="li-sub">{appSuzgeciVar(suz) ? `${sayiYaz(l.length)} / ` : ''}{sayiYaz(liste.appler.length)} app</div>
        </li>
        <Liste
          l={l}
          cizim={(a) => (
            <li key={a.id} className={a.id === secili ? 'on' : ''} onClick={() => onSec(a.id)}>
              <div className="li-title" title={a.ad}>{a.ad}</div>
              <div className="li-sub">{[a.stream, a.sahip].filter(Boolean).join(' · ')}{a.degistiren && ` · son: ${a.degistiren}`}</div>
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
export function TumAppler({ liste, suz, onSec }: { liste: AppListesi; suz: AppSuzgeci; onSec: (id: string) => void }) {
  const l = appSuz(liste.appler, suz);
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
              <th>App</th><th>Stream</th><th>Sahip</th><th>Son değiştiren</th><th className="r">Kritik</th><th className="r">Uyarı</th><th className="r">Bilgi</th><th className="r">Modele taşınacak</th><th className="r">Nesne</th><th>Son yükleme</th><th>Son okuma</th><th>Durum</th>
            </tr>
          </thead>
          <tbody>
            <Liste
              l={l}
              cizim={(a) => (
                <tr key={a.id} onClick={() => onSec(a.id)}>
                  <td><b>{a.ad}</b></td>
                  <td>{a.stream}</td>
                  <td>{a.sahip}</td>
                  <td>{a.degistiren}</td>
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
        {!l.length && <div className="empty">{liste.tarama.sonOkuma ? (liste.appler.length ? 'Bu süzgece uyan app yok.' : 'Görebileceğiniz app yok. Yetki, AD grubunuza ya da kullanıcı adınıza göre verilir.') : 'App listesi okunuyor…'}</div>}
      </div>
    </div>
  );
}
