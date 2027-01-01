import { useMemo, useState } from 'react';
import type { AppListesi, AppOzet, AramaDizini, Kural } from '../tipler';
import { dizinKurallari, dizinSirala, type AramaSatiri, type HataTuru, type SuzulmusListe } from '../indeks';
import { appSuzgeciVar, ONEM_AD, ONEMLER, sayiYaz, sifir, SINIF_AD, tonu, topla, toplam, zaman, type AppSira, type AppSuzgeci, type OnemSayisi, type Suzgec } from '../suz';
import { kisaAd } from './AppGorunum';
import { Liste, Sayilar } from './Parcalar';
import { Ikon, type IkonAdi } from './Ikon';

const durumYazi = (a: AppOzet) =>
  a.durum === 'okunuyor' ? 'okunuyor…' : a.durum === 'beklemede' ? (a.okundu ? 'yenilenecek' : 'sırada') : a.durum === 'hata' ? 'okunamadı' : a.eski ? (a.istek ? 'değişti, Yeniden oku ile yenilenir' : 'değişti, sonraki okumada yenilenir') : '';

export function AppListe({ liste, l, acik, suzgecli, suz, setSuz, secili, onSec, onYayimsiz }: { /** süzgece uyan app'ler */ l: AppOzet[]; /** açık app; süzgece uymasa da listede kalır */ acik?: AppOzet; suzgecli: boolean; onYayimsiz: () => void; liste: AppListesi; suz: AppSuzgeci; setSuz: (s: AppSuzgeci) => void; secili: string; onSec: (id: string) => void }) {
  const disarida = acik && !l.some((a) => a.id === acik.id) ? acik : undefined;
  return (
    <div className="side">
      <div className="ptitle"><Ikon ad="app" boy={16} />App'ler</div>
      <div className="filters">
        <input type="search" placeholder="App, stream, sahip, son değiştiren ara" value={suz.q} onChange={(e) => setSuz({ ...suz, q: e.target.value })} />
        <div className="row alt-satir">
          <select value={suz.sira} onChange={(e) => setSuz({ ...suz, sira: e.target.value as AppSira })} aria-label="Sıralama">
            <option value="kritik">Kritik çoktan aza</option>
            <option value="toplam">Toplam hata çoktan aza</option>
            <option value="yukleme">Son yüklenen önce</option>
            <option value="ad">Ada göre</option>
          </select>
        </div>
        <button onClick={onYayimsiz} title="Kendi çalışma alanınızdaki app'i yayımlamadan önce denetler"><Ikon ad="ara" />Yayımlanmamış app denetle</button>
      </div>
      <ul className="list">
        <li className={secili ? '' : 'on'} onClick={() => onSec('')}>
          <div className="li-title">Tüm app'ler</div>
          <div className="li-sub">{suzgecli || appSuzgeciVar(suz) ? `${sayiYaz(l.length)} / ` : ''}{sayiYaz(liste.appler.length)} app</div>
        </li>
        <Liste
          l={disarida ? [disarida, ...l] : l}
          cizim={(a) => (
            <li key={a.id} className={`${a.id === secili ? 'on' : ''} ${a === disarida ? '' : tonu(a.sayilar)}`} onClick={() => onSec(a.id)}>
              <div className="li-title" title={a.ad}>{a.ad}</div>
              <div className="li-sub">{a.yayimsiz && <span className="rozet yayimsiz">yayımlanmamış</span>}{[a.stream, a.sahip].filter(Boolean).join(' · ')}{a.degistiren && ` · son: ${a.degistiren}`}</div>
              <div className="li-badges">
                {a === disarida ? <span className="muted small">süzgece uymuyor</span> : <Sayilar s={a.sayilar} />}
                {durumYazi(a) && <span className={`small ${a.durum === 'hata' ? 'red' : 'muted'}`}>{durumYazi(a)}</span>}
              </div>
            </li>
          )}
        />
      </ul>
    </div>
  );
}

type Gorunum = 'app' | 'nesne' | 'kural';
type Kolon<T> = { ad: string; deger: (x: T) => string | number | undefined; cizim?: (x: T) => React.ReactNode; sinif?: string };

/** Başlığına tıklanınca sıralanan tablo; sıralama seçilmediyse gelen sıra korunur */
function Tablo<T>({ l, kolonlar, anahtar, onSec, secili }: { l: T[]; kolonlar: Kolon<T>[]; anahtar: (x: T) => string; onSec: (x: T) => void; secili?: (x: T) => boolean }) {
  const [s, setS] = useState<{ ad: string; yon: 1 | -1 }>();
  const sirali = useMemo(() => {
    const k = s && kolonlar.find((x) => x.ad === s.ad);
    if (!k) return l;
    return [...l].sort((a, b) => {
      const [x, y] = [k.deger(a), k.deger(b)];
      if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1;
      return s.yon * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'tr', { numeric: true }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [l, s]);
  return (
    <table className="tablo tikla">
      <thead>
        <tr>
          {kolonlar.map((k) => (
            <th key={k.ad} className={k.sinif} aria-sort={s?.ad === k.ad ? (s.yon > 0 ? 'ascending' : 'descending') : undefined}>
              <button onClick={() => setS(s?.ad === k.ad ? { ad: k.ad, yon: s.yon > 0 ? -1 : 1 } : { ad: k.ad, yon: k.sinif === 'r' ? -1 : 1 })}>{k.ad}{s?.ad === k.ad ? (s.yon > 0 ? ' ▲' : ' ▼') : ''}</button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <Liste
          l={sirali}
          cizim={(x) => (
            <tr key={anahtar(x)} className={secili?.(x) ? 'secili' : ''} onClick={() => onSec(x)}>
              {kolonlar.map((k) => <td key={k.ad} className={k.sinif}>{k.cizim ? k.cizim(x) : typeof k.deger(x) === 'number' ? sayiYaz(k.deger(x) as number) : k.deger(x)}</td>)}
            </tr>
          )}
        />
      </tbody>
    </table>
  );
}
const sayiKolonlari = <T,>(sayi: (x: T) => OnemSayisi | undefined, hemen: (x: T) => number | undefined): Kolon<T>[] => [
  { ad: 'Toplam', sinif: 'r', deger: (x) => (sayi(x) ? toplam(sayi(x)!) : undefined), cizim: (x) => <b>{sayi(x) && sayiYaz(toplam(sayi(x)!))}</b> },
  { ad: `${SINIF_AD.oncelik} 1`, sinif: 'r', deger: hemen, cizim: (x) => sayiYaz(hemen(x)) },
  ...ONEMLER.map((o): Kolon<T> => ({ ad: ONEM_AD[o], sinif: 'r', deger: (x) => sayi(x)?.[o], cizim: (x) => { const n = sayi(x)?.[o]; return n ? <span className={`say ${o}`}>{sayiYaz(n)}</span> : sayiYaz(n); } })),
];

/** Seçili app yokken: bütün app'lerde arama. Süzgeç app'in içine de taşınır */
export function TumAppler({ liste, suzulmus, dizin, f, setF, kural, onSec }: { liste: AppListesi; suzulmus: SuzulmusListe; dizin?: AramaDizini; f: Suzgec; setF: (f: Suzgec) => void; kural: Map<string, Kural>; onSec: (id: string, nesne?: string) => void }) {
  const [g, setG] = useState<Gorunum>('app');
  const { appler, satirlar: uyan, say: appSay } = suzulmus;
  const nesneler = useMemo(() => (g === 'nesne' ? dizinSirala(uyan) : uyan), [uyan, g]);
  const kurallar = useMemo(() => dizinKurallari(uyan, f, kural), [uyan, f, kural]);
  // dizin gelene kadar app özetindeki sayılar
  const as = (a: AppOzet) => appSay.get(a.id)?.sayi ?? (!dizin ? a.sayilar : a.sayilar && SIFIR);
  const top = topla(uyan);
  const kutu = [['App', appler.length, 'app'], ['Hatalı nesne', uyan.length, 'nesne'], ['Toplam hata', toplam(top), 'toplam'], ...ONEMLER.map((o) => [ONEM_AD[o], top[o], o, o]), ['Onay bekleyen', uyan.reduce((n, x) => n + x.b.reduce((t, y) => t + y[3], 0), 0), 'saat']] as [string, number, IkonAdi, string?][];
  return (
    <div className="icerik">
      <div className="kutular">
        {kutu.map(([ad, n, ikon, c]) => (
          <div key={ad} className={`kutu ${c ? `t-${c}` : ''}`}>
            <b>{sayiYaz(n)}</b>
            <span><Ikon ad={ikon} boy={13} />{ad}</span>
          </div>
        ))}
      </div>
      <div className="toolbar">
        <div className="seg">
          <button className={g === 'app' ? 'on' : ''} onClick={() => setG('app')}><Ikon ad="app" />App'ler <span className="cnt">{sayiYaz(appler.length)}</span></button>
          <button className={g === 'nesne' ? 'on' : ''} onClick={() => setG('nesne')}><Ikon ad="nesne" />Nesneler <span className="cnt">{sayiYaz(nesneler.length)}</span></button>
          <button className={g === 'kural' ? 'on' : ''} onClick={() => setG('kural')}><Ikon ad="kural" />Hata türleri <span className="cnt">{sayiYaz(kurallar.length)}</span></button>
        </div>
        <input className="ara" type="search" placeholder="Nesne, sayfa ya da hata türü ara" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <span className="muted small">{g === 'app' ? 'App açılınca süzgeç orada da geçerli olur' : g === 'nesne' ? 'Satıra tıklayınca nesne kendi app’inde açılır' : 'Satıra tıklayınca hata türü süzgece eklenir ya da çıkar'}</span>
      </div>
      <div className="kaydir">
        {g === 'app' && (
          <Tablo
            l={appler}
            anahtar={(a) => a.id}
            onSec={(a) => onSec(a.id)}
            kolonlar={[
              { ad: 'App', sinif: 'nw', deger: (a) => a.ad, cizim: (a) => <b>{a.ad}</b> },
              { ad: 'Stream', deger: (a) => a.stream ?? (a.yayimsiz ? 'yayımlanmamış' : undefined) },
              { ad: 'Sahip', sinif: 'nw', deger: (a) => a.sahip },
              { ad: 'Son değiştiren', deger: (a) => a.degistiren },
              { ad: 'Hatalı nesne', sinif: 'r', deger: (a) => (a.sayilar && dizin ? (appSay.get(a.id)?.nesne ?? 0) : undefined) },
              ...sayiKolonlari<AppOzet>(as, (a) => (a.sayilar && dizin ? (appSay.get(a.id)?.hemen ?? 0) : undefined)),
              { ad: 'Modele taşınacak', sinif: 'r', deger: (a) => a.modelIsi },
              { ad: 'Onay bekleyen', sinif: 'r', deger: (a) => a.sayilar?.bekleyen },
              { ad: 'Son yükleme', sinif: 'nw', deger: (a) => a.sonYukleme, cizim: (a) => zaman(a.sonYukleme) },
              { ad: 'Son okuma', sinif: 'nw', deger: (a) => a.okundu, cizim: (a) => zaman(a.okundu) },
              {
                ad: 'Durum', deger: (a) => durumYazi(a),
                cizim: (a) => (
                  <>
                    {durumYazi(a) && <span className={a.durum === 'hata' ? 'red' : 'muted'} title={a.hata}>{durumYazi(a)}{a.hata ? `: ${a.hata}` : ''}</span>}
                    {a.modelHata && <span className="muted" title={a.modelHata}> model okunamadı</span>}
                  </>
                ),
              },
            ]}
          />
        )}
        {g === 'nesne' && (
          <Tablo
            l={nesneler}
            anahtar={(x) => `${x.app.id}|${x.nesne.id}`}
            onSec={(x) => onSec(x.app.id, x.nesne.id)}
            kolonlar={[
              { ad: 'Nesne', deger: (x) => x.nesne.baslik, cizim: (x) => <b>{x.nesne.baslik}</b> },
              { ad: 'Tip', deger: (x) => x.nesne.tip },
              { ad: 'App', deger: (x) => x.app.ad },
              { ad: 'Sayfa', deger: (x) => x.nesne.sayfa },
              ...sayiKolonlari<AramaSatiri>((x) => x.sayi, (x) => x.hemen),
              { ad: 'Hata türleri', deger: (x) => x.b.map((y) => y[0]).join(', '), cizim: (x) => <span className="kod">{x.b.map(([k, , n]) => (n > 1 ? `${k} ×${n}` : k)).join(', ')}</span> },
            ]}
          />
        )}
        {g === 'kural' && (
          <Tablo
            l={kurallar}
            anahtar={(x) => x.kural.id}
            secili={(x) => f.kural.includes(x.kural.id)}
            onSec={(x) => setF({ ...f, kural: f.kural.includes(x.kural.id) ? f.kural.filter((k) => k !== x.kural.id) : [...f.kural, x.kural.id] })}
            kolonlar={[
              { ad: 'Kod', deger: (x) => x.kural.id, cizim: (x) => <span className="kod">{x.kural.id}</span> },
              { ad: 'Hata türü', deger: (x) => kisaAd(x.kural), cizim: (x) => <b>{kisaAd(x.kural)}</b> },
              { ad: 'Grup', deger: (x) => x.kural.grup },
              { ad: 'Kaç app', sinif: 'r', deger: (x) => x.app },
              { ad: 'Kaç nesne', sinif: 'r', deger: (x) => x.nesne },
              ...sayiKolonlari<HataTuru>((x) => x.sayi, (x) => x.hemen),
            ]}
          />
        )}
        {!(g === 'app' ? appler : g === 'nesne' ? nesneler : kurallar).length && (
          <div className="empty">{!liste.tarama.sonOkuma ? 'App listesi okunuyor…' : !liste.appler.length ? "Taranan app'ler içinde Qlik'te görebildiğiniz app yok." : !dizin ? 'Yükleniyor…' : 'Bu süzgece uyan kayıt yok.'}</div>
        )}
      </div>
    </div>
  );
}
const SIFIR: OnemSayisi = sifir();
