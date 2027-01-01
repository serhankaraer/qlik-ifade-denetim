import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appOkut, fetchAppler, fetchArama, fetchDenetim, fetchKurallar, fetchMe, fetchSurum, LoginRequired, logout, type KuralBilgisi, type Me } from './api';
import { AppGorunum, type Duzen, type Sekme } from './components/AppGorunum';
import { AppListe, TumAppler } from './components/AppListe';
import { Ayarlar } from './components/Ayarlar';
import { BulguDetay } from './components/BulguDetay';
import { KuralRehberi, SINIF_BOLUMU } from './components/KuralRehberi';
import { IfadeDene } from './components/IfadeDene';
import { IfadeArama } from './components/IfadeArama';
import { Login } from './components/Login';
import { SecimCubugu } from './components/SecimCubugu';
import { Yayimsiz } from './components/Yayimsiz';
import { BOS_SECIM, secimSayilari, type Kapsam, type Secim } from './secim';
import { BOS_ARAMA } from './ifade-arama';
import { useGecmis } from './gecmis';
import { listeSuz, listeSuzgeci } from './indeks';
import { BOS_APP_SUZGECI, BOS_SUZGEC, bulguSuz, suzgecVar, zaman } from './suz';
import type { AppListesi, AramaDizini, Bulgu, Sonuc } from './tipler';
import { CollapsedStrip, PanelBtns, Splitter, useLayout } from './ui/Layout';
import { Ikon } from './components/Ikon';

const oku = (): Record<string, string> => Object.fromEntries(new URLSearchParams(location.hash.slice(1)));

/** Sayfa baştan yüklenir: önceki kullanıcının gördüğü liste ekranda kalmaz */
function cikis() {
  history.replaceState(null, '', location.pathname);
  location.reload();
}

export default function App() {
  const [me, setMe] = useState<Me>();
  const [giris, setGiris] = useState<{ mode: string }>();
  const [hata, setHata] = useState<string>();
  const [ortam, setOrtam] = useState('');
  const [liste, setListe] = useState<AppListesi>();
  const [bilgi, setBilgi] = useState<KuralBilgisi>();
  const [app, setApp] = useState(oku().app ?? '');
  const [sonuc, setSonuc] = useState<Sonuc>();
  const [sonucHata, setSonucHata] = useState<string>();
  const [secili, setSecili] = useState<string | undefined>(oku().bulgu);
  const [sekme, setSekme] = useState<Sekme>('nesne');
  const [f, setF] = useState(BOS_SUZGEC);
  const [duzen, setDuzen] = useState<Duzen>({ sira: 'kritik', sayfali: true });
  const [dizin, setDizin] = useState<{ ortam: string; surum: string; d: AramaDizini }>();
  const [git, setGit] = useState(0);
  const [suz, setSuz] = useState(BOS_APP_SUZGECI);
  const [ayarAcik, setAyarAcik] = useState(false);
  /** kural rehberi: açık kural, boşsa liste */
  const [rehber, setRehber] = useState<string>();
  const [yayimsizAcik, setYayimsizAcik] = useState(false);
  const [deneAcik, setDeneAcik] = useState(false);
  /** ifadelerde arama ekranı, bulguların yerine açılır */
  const [aramaAcik, setAramaAcik] = useState(oku().ekran === 'arama');
  const [arama, setArama] = useState(BOS_ARAMA);
  const { lay, toggle, open, maximize, resize } = useLayout();

  const hataIsle = useCallback((e: unknown) => {
    if (e instanceof LoginRequired) {
      setMe(undefined);
      setGiris({ mode: e.mode });
    } else setHata((e as Error).message);
  }, []);

  const basla = useCallback(async () => {
    try {
      const m = await fetchMe();
      setBilgi(await fetchKurallar());
      setGiris(undefined);
      setHata(undefined);
      setMe(m);
      const o = oku().ortam;
      setOrtam(m.ortamlar.find((x) => x.id === o)?.id ?? m.ortamlar[0]?.id ?? '');
    } catch (e) {
      hataIsle(e);
    }
  }, [hataIsle]);
  useEffect(() => void basla(), [basla]);

  // app listesi: sunucu önbelleğinin sürümü değişince yenilenir
  const surum = useRef('');
  const listeOku = useCallback(async () => {
    if (!ortam) return;
    try {
      const l = await fetchAppler(ortam);
      surum.current = l.surum;
      setListe(l);
      setHata(undefined);
    } catch (e) {
      hataIsle(e);
    }
  }, [ortam, hataIsle]);
  useEffect(() => {
    setListe(undefined);
    void listeOku();
  }, [listeOku]);
  const kalan = (liste?.tarama.kalan ?? 0) + (liste?.tarama.hesaplanan ?? 0);
  useEffect(() => {
    if (!ortam || !me) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      try {
        if ((await fetchSurum(ortam)).surum !== surum.current) await listeOku();
      } catch (e) {
        hataIsle(e);
      }
    }, kalan ? 3000 : 15_000);
    return () => clearInterval(t);
  }, [ortam, me, kalan, listeOku, hataIsle]);

  // seçili app'in sonucu: app yeniden okununca ya da ayar değişince yenilenir
  const ozet = liste?.appler.find((a) => a.id === app);
  const sonucSurum = ozet ? `${ozet.okundu}|${ozet.hata ?? ''}|${JSON.stringify(ozet.sayilar)}` : '';
  const [zorla, setZorla] = useState(0);
  useEffect(() => {
    if (!app || !ortam || !liste) return setSonuc(undefined);
    if (!ozet) {
      setSonuc(undefined);
      return setSonucHata('Bu app listede yok ya da görme yetkiniz yok.');
    }
    if (!ozet.okundu) {
      setSonuc(undefined);
      return setSonucHata(ozet.hata ? `App okunamadı: ${ozet.hata}` : 'App okuma sırasında, okununca burada görünecek.');
    }
    let iptal = false;
    fetchDenetim(ortam, app).then(
      (s) => {
        if (iptal) return;
        setSonuc(s);
        setSonucHata(undefined);
      },
      (e) => !iptal && hataIsle(e),
    );
    return () => {
      iptal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, ortam, sonucSurum, zorla, !!liste]);

  // bütün app'lerin dizini: "Tüm app'ler" ekranı ve süzülmüş sol liste için; liste değişince yenilenir
  const listeSurum = liste?.surum;
  const fl = useMemo(() => listeSuzgeci(f, !!app), [f, app]);
  const dizinGerek = !app || suzgecVar(fl);
  const dizinTaze = dizin?.ortam === ortam && dizin.surum === listeSurum;
  useEffect(() => {
    if (!dizinGerek || dizinTaze || !ortam || !listeSurum) return;
    let iptal = false;
    fetchArama(ortam).then((d) => !iptal && setDizin({ ortam, surum: listeSurum, d }), (e) => !iptal && hataIsle(e));
    return () => {
      iptal = true;
    };
  }, [dizinGerek, dizinTaze, ortam, listeSurum, hataIsle]);

  useEffect(() => {
    const p = new URLSearchParams({ ...(ortam ? { ortam } : {}), ...(app ? { app } : {}), ...(app && secili ? { bulgu: secili } : {}), ...(aramaAcik ? { ekran: 'arama' } : {}) });
    if (me) history.replaceState(null, '', `#${p}`);
  }, [ortam, app, secili, aramaAcik, me]);

  const kural = useMemo(() => new Map(bilgi?.kurallar.map((k) => [k.id, k])), [bilgi]);
  // seçim listeleri: değerler veriden, durumları ve sayıları o anki süzgeçlerden
  const d = dizin?.ortam === ortam ? dizin.d : undefined;
  const kapsam = useMemo((): Kapsam => ({ appler: liste?.appler ?? [], ...(app ? { sonuc, dizin: sonuc && d } : { dizin: d }) }), [liste, app, sonuc, d]);
  const suzulmus = useMemo(() => listeSuz(d, liste?.appler ?? [], suz, fl, kural), [d, liste, suz, fl, kural]);
  const evren = useMemo(() => secimSayilari(kapsam, BOS_SECIM, kural), [kapsam, kural]);
  const sayilar = useMemo(() => (kapsam.sonuc || kapsam.dizin ? secimSayilari(kapsam, { suz, f }, kural) : undefined), [kapsam, suz, f, kural]);
  const appSec = (id: string) => {
    if (id === app) return;
    setApp(id);
    setSecili(undefined);
    setSonuc(undefined);
    setSonucHata(undefined);
  };

  const okut = async (id: string) => {
    try {
      await appOkut(ortam, id);
      await listeOku();
      return true;
    } catch (e) {
      hataIsle(e);
      return false;
    }
  };

  /** Sağ paneldeki bağlantı: bulgu orta panelde görünür hale getirilir */
  const bulguyaGit = (b: Bulgu) => {
    if (!sonuc) return;
    if (!bulguSuz(sonuc, f, kural).some((x) => x.id === b.id)) setF(BOS_SUZGEC);
    if (!['nesne', 'ifade', 'oncelik', 'kural'].includes(sekme)) setSekme('nesne');
    setSecili(b.id);
    setGit((x) => x + 1);
  };

  const suzgecler = { secim: { suz, f }, setSecim: (s: Secim) => (setSuz(s.suz), setF(s.f)), kapsam, kural, evren, sayilar };

  const { geri, ileri } = useGecmis({ suz, f }, suzgecler.setSecim, ortam);

  if (giris) return <Login mode={giris.mode} onDone={async () => location.reload()} />;
  if (!me || !bilgi) return <div className="empty">{hata ?? 'Yükleniyor…'}</div>;
  const t = liste?.tarama;
  const okunanlar = liste?.appler.map((a) => `${a.id}${a.okundu ?? ''}`).join('|') ?? '';
  const bulgu = sonuc?.bulgular.find((b) => b.id === secili);
  const sag = !!app && !!sonuc;
  return (
    <div className={`app ${lay.max ? `tam-${lay.max}` : ''}`}>
      <header>
        <div className="brand">
          Qlik İfade Denetimi {liste?.kaynak === 'mock' && <span className="mock">örnek veri</span>}
        </div>
        <label className="ortam">
          Ortam{' '}
          {me.ortamlar.length > 1 ? (
            <select value={ortam} onChange={(e) => (appSec(''), setSuz(BOS_APP_SUZGECI), setArama(BOS_ARAMA), setOrtam(e.target.value))}>
              {me.ortamlar.map((o) => (
                <option key={o.id} value={o.id}>{o.ad}</option>
              ))}
            </select>
          ) : (
            <b>{me.ortamlar[0]?.ad}</b>
          )}
        </label>
        <div className="spacer" />
        <div className="updated">
          {t && (
            <>
              Qlik: <b>{zaman(t.sonOkuma) || 'okunuyor'}</b> <span className="muted">{t.dakika ? `${t.dakika} dakikada bir, yalnız değişen app'ler` : 'yalnız açılışta'}</span>
              {t.uyari && <div className="muted" title={t.uyari}>nesne değişiklik zamanı yerine app'inki kullanılıyor <Ikon ad="bilgi" boy={12} /></div>}
              {!!t.hesaplanan && <div className="muted">{t.hesaplanan} app'in bulguları hazırlanıyor, sayıları birazdan görünür</div>}
              {t.kalan > 0 && <div className="warnc">{t.kalan} app okunuyor ya da sırada{t.okunan.length ? `: ${t.okunan.join(', ')}` : ''}</div>}
            </>
          )}
        </div>
        <button className={aramaAcik ? 'on' : ''} aria-pressed={aramaAcik} title={aramaAcik ? 'Bulgulara döner; aramadaki seçimler durur' : "Bütün app'lerde fonksiyon, parametre ve set analysis arama"} onClick={() => setAramaAcik(!aramaAcik)}><Ikon ad={aramaAcik ? 'geri' : 'ara'} />{aramaAcik ? 'Bulgulara dön' : 'İfadelerde ara'}</button>
        <button onClick={() => setRehber('')}><Ikon ad="kitap" />Kural rehberi</button>
        <button onClick={() => setAyarAcik(true)}><Ikon ad="ayar" />Kural ayarları</button>
        {me.user && (
          <div className="user">
            <span className="kisi" title="Giriş yapan kullanıcı"><Ikon ad="kisi" boy={16} />{me.user}</span> <button className="kucuk" onClick={() => logout().then(cikis, hataIsle)}><Ikon ad="cikis" boy={13} />Çıkış</button>
          </div>
        )}
      </header>
      {liste?.yetkiHata && <div className="banner">Qlik'teki yetkiniz alınamadı, liste eksik ya da eski olabilir: {liste.yetkiHata}</div>}
      {hata && <div className="banner">Sunucudan yanıt alınamadı: {hata}</div>}
      {t?.hata && <div className="banner">Qlik okunamadı{t.sonOkuma ? ', eski veri gösteriliyor' : ''}: {t.hata}</div>}
      {liste && aramaAcik && (
        <IfadeArama
          key={ortam} ortam={ortam} surum={okunanlar} d={arama} setD={setArama} hubUrl={liste.hubUrl} onHata={hataIsle}
          onNesne={(id, nesne) => (setAramaAcik(false), setSekme('nesne'), setF({ ...BOS_SUZGEC, q: nesne }), appSec(id))}
        />
      )}
      {liste && !aramaAcik && <SecimCubugu {...suzgecler} geri={geri} ileri={ileri} onRehber={() => setRehber(SINIF_BOLUMU)} />}
      {!(liste && aramaAcik) && <div className="upper">
        {liste && (lay.left.col ? (
          <CollapsedStrip title="App'ler" side="left" onOpen={() => open('left')} />
        ) : (
          <div className="panel left" style={{ width: lay.left.size }}>
            <PanelBtns side="left" tam={lay.max === 'left'} onCollapse={() => toggle('left')} onTam={() => maximize('left')} />
            <AppListe liste={liste} l={suzulmus.appler} acik={ozet} suzgecli={suzgecVar(fl)} suz={suz} setSuz={setSuz} secili={app} onSec={appSec} onYayimsiz={() => setYayimsizAcik(true)} />
          </div>
        ))}
        {liste && <Splitter dir="v" size={lay.left.size} sign={1} collapsed={lay.left.col} onResize={(n) => resize('left', n)} onToggle={() => toggle('left')} title="App listesi" />}
        <main className="canvas">
          {!me.ortamlar.length ? (
            <div className="empty">Qlik'te görebildiğiniz bir app yok. App'e Qlik'te yetki verilince burada da görünür.</div>
          ) : !liste ? (
            <div className="empty">{hata ? '' : "App'ler getiriliyor…"}</div>
          ) : !app ? (
            <TumAppler liste={liste} suzulmus={suzulmus} dizin={d} f={f} setF={setF} kural={kural} onSec={(id, nesne) => (nesne && (setSekme(nesne.startsWith('alan:') ? 'alan' : 'nesne'), setF({ ...f, q: nesne })), appSec(id))} />
          ) : sonuc && sonuc.app.id === app ? (
            <AppGorunum key={app} s={sonuc} kural={kural} sekme={sekme} setSekme={setSekme} f={f} setF={setF} duzen={duzen} setDuzen={setDuzen} git={git} onKural={setRehber} secili={secili} hubUrl={liste.hubUrl} onSec={(b) => (setSecili(b.id), open('right'))} tam={lay.max === 'canvas'} onTam={() => maximize('canvas')} ozet={ozet} onOku={() => void okut(app)} onDene={() => setDeneAcik(true)} />
          ) : (
            <div className="empty">{sonucHata ?? 'Yükleniyor…'}{ozet?.durum === 'hata' && <>&nbsp;<button onClick={() => void okut(app)}><Ikon ad="yenile" />Yeniden oku</button></>}</div>
          )}
        </main>
        {sag && <Splitter dir="v" size={lay.right.size} sign={-1} collapsed={lay.right.col} onResize={(n) => resize('right', n)} onToggle={() => toggle('right')} title="Ayrıntı" />}
        {sag && (lay.right.col ? (
          <CollapsedStrip title="Ayrıntı" side="right" onOpen={() => open('right')} />
        ) : (
          <div className="panel right" style={{ width: lay.right.size }}>
            <PanelBtns side="right" tam={lay.max === 'right'} onCollapse={() => toggle('right')} onTam={() => maximize('right')} />
            <BulguDetay
              s={sonuc!} b={bulgu} kural={kural} kim={me.user} onGit={bulguyaGit} onKural={setRehber} hubUrl={liste?.hubUrl}
              onNesne={(id) => (setSekme('nesne'), setF({ ...BOS_SUZGEC, q: id }))}
              onDegisti={() => (setZorla((x) => x + 1), void listeOku())}
            />
          </div>
        ))}
      </div>}
      {yayimsizAcik && <Yayimsiz ortam={ortam} onKapat={() => setYayimsizAcik(false)} onSec={async (id) => { if (await okut(id)) appSec(id); setYayimsizAcik(false); }} />}
      {deneAcik && sag && (
        <IfadeDene
          key={app} ortam={ortam} app={sonuc.app} kural={kural} onKural={setRehber} onKapat={() => setDeneAcik(false)}
          onNesne={(id) => (setDeneAcik(false), setSekme('nesne'), setF({ ...BOS_SUZGEC, q: id }))}
        />
      )}
      {rehber !== undefined && <KuralRehberi bilgi={bilgi} ilk={rehber} onKapat={() => setRehber(undefined)} />}
      {ayarAcik && (
        <Ayarlar
          bilgi={bilgi}
          onKapat={() => setAyarAcik(false)}
          onKaydet={(ayar) => {
            setBilgi({ ...bilgi, ayar });
            setAyarAcik(false);
            setZorla((x) => x + 1);
            void listeOku();
          }}
        />
      )}
    </div>
  );
}
