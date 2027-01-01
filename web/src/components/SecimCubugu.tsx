import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ALANLAR, alanSecimi, alanYaz, BOS_SECIM, degerler, degerSec, type AlanId, type Deger, type Kapsam, type Secim } from '../secim';
import { kucuk, secimYazisi, SINIF_ALANLARI, SINIF_BILGI, sinifAdi, type SinifAlani } from '../suz';
import type { Kural } from '../tipler';
import { kisaAd } from './AppGorunum';
import { DegerKutusu, DegerListesi } from './DegerListesi';
import { SinifAciklamasi } from './SinifAciklamasi';
import { SuzgecPenceresi } from './SuzgecPenceresi';

interface Props {
  secim: Secim;
  setSecim: (s: Secim) => void;
  kapsam: Kapsam;
  kural: Map<string, Kural>;
  /** secimSayilari: süzgeçsiz ve o anki süzgeçlerle; ikincisi veri gelmediyse yok */
  evren: Map<string, number>;
  sayilar?: Map<string, number>;
}
interface Alan {
  id: AlanId;
  ad: string;
  bolum: string;
  secili: string[];
  degerler: Deger[];
  /** tek değerin adı ya da "3 / 74" */
  yazi: string;
  sec: (v: string) => void;
  temizle: () => void;
}

const sinifAlani = (id: AlanId): id is SinifAlani => (SINIF_ALANLARI as string[]).includes(id);
/** Bütün alanlar değerleriyle; seçimler çubuğu ve Süzgeçler penceresi bunları kullanır */
function alanlar({ secim, setSecim, kapsam, kural, evren, sayilar }: Props): Alan[] {
  const ad = (id: AlanId, v: string) => (sinifAlani(id) ? sinifAdi(id, v) : id === 'kural' && kural.has(v) ? `${v} ${kisaAd(kural.get(v))}` : v);
  return ALANLAR.map((a) => {
    const secili = alanSecimi(secim, a.id);
    const l = degerler(a.id, secim, evren, sayilar, ad);
    return { ...a, secili, degerler: l, yazi: secimYazisi(secili.map((v) => ad(a.id, v)), l.length), sec: (v) => setSecim(degerSec(kapsam, secim, a.id, v, kural)), temizle: () => setSecim(alanYaz(secim, a.id, [])) };
  });
}

/** Üst çubuğun altında hep durur: başta Süzgeçler düğmesi, yanında uygulanmış bütün seçimler */
export function SecimCubugu({ onRehber, ...p }: Props & { /** kural rehberinin sınıflandırma bölümü */ onRehber: () => void }) {
  const { secim, setSecim, kapsam } = p;
  const { suz, f } = secim;
  const [pencere, setPencere] = useState(false);
  // son değer kaldırılınca açık liste kapanmasın, yerine başkası seçilebilsin
  const [acik, setAcik] = useState('');
  const l = alanlar(p);
  const gorunen = l.filter((a) => a.secili.length || a.id === acik);
  // listesi olmayanlar: aramalar ve işaret kutuları
  const q = (x: string) => x.trim() && `"${x.trim()}"`;
  const yazili = [
    { ad: 'App araması', yazi: q(suz.q), kaldir: () => setSecim({ ...secim, suz: { ...suz, q: '' } }) },
    { ad: 'Arama', yazi: q(f.q), kaldir: () => setSecim({ ...secim, f: { ...f, q: '' } }) },
    { ad: 'Bilinçliler', yazi: f.bekleyen && 'yalnız onay bekleyenler', kaldir: () => setSecim({ ...secim, f: { ...f, bekleyen: false } }) },
    { ad: 'Bilinçliler', yazi: kapsam.sonuc && f.onayliHaric && 'onaylılar hariç', kaldir: () => setSecim({ ...secim, f: { ...f, onayliHaric: false } }) },
  ].filter((x) => x.yazi);
  const secimVar = !!gorunen.length || !!yazili.length;
  const carpi = (ad: string, kaldir: () => void) => <button className="secim-x" title={`${ad} seçimini kaldır`} aria-label={`${ad} seçimini kaldır`} onClick={kaldir}>×</button>;
  const temizle = secimVar && <button className="link" onClick={() => setSecim({ ...BOS_SECIM, suz: { ...BOS_SECIM.suz, sira: suz.sira } })}>Tümünü temizle</button>;
  return (
    <div className="secimler" role="group" aria-label="Seçimler">
      <button className={`suzgec-dugme ${pencere ? 'on' : ''}`} aria-haspopup="dialog" aria-expanded={pencere} title="Süzülebilen bütün alanlar" onClick={() => setPencere(!pencere)}>Süzgeçler</button>
      <div className="secim-liste">
        {!secimVar && <span className="muted">Seçim yok</span>}
        {gorunen.map((a) => (
          <span key={a.id} className="secim">
            <DegerKutusu ad={a.ad} l={a.degerler} sec={a.sec} temizle={a.temizle} genislik={a.id === 'kural' ? 440 : undefined} yazi={<><b>{a.ad}:</b> {a.yazi}</>} onAcik={(x) => setAcik((y) => (x ? a.id : y === a.id ? '' : y))} />
            {!!a.secili.length && carpi(a.ad, a.temizle)}
          </span>
        ))}
        {yazili.map((x) => (
          <span key={`${x.ad}|${x.yazi}`} className="secim">
            <span className="secim-yazi" title={`${x.ad}: ${x.yazi}`}><b>{x.ad}:</b> {x.yazi}</span>
            {carpi(x.ad, x.kaldir)}
          </span>
        ))}
      </div>
      {temizle}
      {pencere && createPortal(<SuzgecPenceresi baslik={temizle} onKapat={() => setPencere(false)}><Alanlar {...p} l={l} onRehber={onRehber} /></SuzgecPenceresi>, document.body)}
    </div>
  );
}

/** Pencerenin içi: süzülebilen bütün alanlar yan yana liste kutularında */
function Alanlar({ l, secim, setSecim, kapsam, onRehber }: Props & { l: Alan[]; onRehber: () => void }) {
  const { f } = secim;
  const [q, setQ] = useState('');
  /** açıklaması görünen sınıflandırma */
  const [bilgi, setBilgi] = useState('');
  const ara = (x: string) => kucuk(x).includes(kucuk(q.trim()));
  const uyan = l.filter((a) => ara(a.ad) || ara(a.bolum));
  const isaretler = [
    { ad: 'Yalnız onay bekleyenler', deger: f.bekleyen, degis: (v: boolean) => setSecim({ ...secim, f: { ...f, bekleyen: v } }) },
    ...(kapsam.sonuc ? [{ ad: 'Onaylı bilinçliler hariç', deger: f.onayliHaric, degis: (v: boolean) => setSecim({ ...secim, f: { ...f, onayliHaric: v } }) }] : []),
  ].filter((x) => ara(x.ad) || ara('Bilinçliler'));
  return (
    <>
      <input type="search" className="alan-ara" placeholder="Alan ara…" aria-label="Alan ara" value={q} onChange={(e) => setQ(e.target.value)} />
      {['Sınıflandırma', 'Bulgular', "App'ler"].filter((b) => uyan.some((a) => a.bolum === b)).map((b) => (
        <section key={b}>
          <h4>{b}</h4>
          <div className="kutu-izgara">
            {uyan.filter((a) => a.bolum === b).map((a) => (
              <div key={a.id} className={`liste-kutusu alan-${a.id}`} role="group" aria-label={a.ad}>
                <DegerListesi
                  l={a.degerler} sec={a.sec} temizle={a.temizle}
                  baslik={<span className="kutu-ad"><b>{a.ad}</b>{sinifAlani(a.id) && <button className="bilgi" aria-expanded={bilgi === a.id} aria-label={`${a.ad} ne demek?`} title={SINIF_BILGI[a.id].soru} onClick={() => setBilgi(bilgi === a.id ? '' : a.id)}>ⓘ</button>} <span className="muted small">{a.secili.length > 1 ? a.yazi : a.degerler.length}</span></span>}
                />
                {bilgi === a.id && <div className="sinif-aciklama small"><SinifAciklamasi a={a.id as SinifAlani} /><button className="link" onClick={(e) => (e.currentTarget.blur(), onRehber())}>Hepsi kural rehberinde</button></div>}
              </div>
            ))}
          </div>
        </section>
      ))}
      {!!isaretler.length && (
        <section>
          <h4>Bilinçliler</h4>
          {isaretler.map((x) => <label key={x.ad} className="chk"><input type="checkbox" checked={x.deger} onChange={(e) => x.degis(e.target.checked)} /> {x.ad}</label>)}
        </section>
      )}
      {!uyan.length && !isaretler.length && <div className="muted small pad">Alan yok</div>}
    </>
  );
}
