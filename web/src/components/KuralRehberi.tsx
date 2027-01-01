import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchKanit, type KuralBilgisi } from '../api';
import { BOS_SECIM, degerler, sinifSec, type Deger } from '../secim';
import { baytYaz, BOS_SUZGEC, FAYDA_AD, kanitGrupla, katYaz, KOLAYLIK_AD, kuralSinifi, kuralSuz, ONEM_AD, secimYazisi, SINIF_AD, SINIF_ALANLARI, SINIF_BILGI, sinifAdi, SINIFSIZ, sayiYaz, sinifMi, TUR_AD, type SinifAlani } from '../suz';
import type { KanitDosyasi, KanitSatiri, Kural, Onem } from '../tipler';
import { DegerKutusu } from './DegerListesi';
import { Onemli, Renkli } from './Parcalar';
import { SinifRehberi } from './SinifAciklamasi';
import { Ikon } from './Ikon';

/** Kural yerine sınıflandırma bölümünü açar */
export const SINIF_BOLUMU = 'siniflandirma';

const ROL: Record<KanitSatiri['rol'], string> = { hatali: 'Hatalı yazım', dogru: 'Önerilen yazım', referans: 'Karşılaştırma' };
const tarihYaz = (x: string) => /^\d{4}-\d\d-\d\d/.test(x) ? x.slice(0, 10).split('-').reverse().join('.') : x;

/** Her kuralın açıklaması, örneği ve gerçek Qlik'te ölçülen etkisi */
export function KuralRehberi({ bilgi, ilk, onKapat }: { bilgi: KuralBilgisi; ilk: string; onKapat: () => void }) {
  const [d, setD] = useState<KanitDosyasi>();
  const [q, setQ] = useState('');
  const [yalniz, setYalniz] = useState(false);
  const [sec, setSec] = useState(SINIFSIZ);
  const kurallar = useMemo(() => bilgi.kurallar.filter((k) => !sinifMi(k.onem)), [bilgi]);
  const [id, setId] = useState(ilk || kurallar[0].id);
  const secili = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    fetchKanit().then(setD, (e) => setD({ kosular: [], kurallar: {}, hata: (e as Error).message }));
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onKapat();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onKapat]);
  // süslü parantez şart: yeni tarayıcılarda scrollIntoView değer (Promise) döndürür, React onu temizlik fonksiyonu sanıp pencere kapanırken çöker
  useEffect(() => {
    secili.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const olculdu = (k: Kural) => !!d?.kurallar[k.id]?.kanit?.length;
  const ara = q.trim().toLocaleLowerCase('tr');
  const aranan = kurallar.filter((k) => (!yalniz || olculdu(k)) && (!ara || [k.id, k.ad, k.ornek, k.etki, d?.kurallar[k.id]?.aciklama].join(' ').toLocaleLowerCase('tr').includes(ara)));
  const { uyan: l, sayi } = kuralSuz(aranan, sec, bilgi.ayar);
  const kutular = Object.fromEntries(SINIF_ALANLARI.map((a) => [a, degerler(a, { ...BOS_SECIM, f: { ...BOS_SUZGEC, ...sec } }, sayi, sayi, (_, v) => sinifAdi(a, v)).filter((d) => a !== 'onem' || !sinifMi(d.deger as Onem))])) as Record<SinifAlani, Deger[]>;
  const sinif = id === SINIF_BOLUMU;
  const k = kurallar.find((x) => x.id === id) ?? kurallar[0];
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onKapat()}>
      <div className="modal-ic rehber" role="dialog" aria-label="Kural rehberi">
        <div className="baslik">
          <h2>Kural rehberi</h2>
          <button onClick={onKapat}><Ikon ad="kapat" />Kapat</button>
        </div>
        <div className="rehber-ic">
          <div className="rehber-liste">
            <button className={`sinif-bilgi ${sinif ? 'on' : ''}`} onClick={() => setId(SINIF_BOLUMU)}><Ikon ad="bilgi" />Sınıflandırma: önem, etki, fayda, kolaylık, öncelik</button>
            <input type="search" placeholder="Kural ara" aria-label="Kural ara" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="rehber-suz" role="group" aria-label="Kural süzgeçleri">
              {SINIF_ALANLARI.map((a) => (
                <DegerKutusu
                  key={a} ad={SINIF_AD[a]} onAcik={() => {}} l={kutular[a]} yazi={<><b>{SINIF_AD[a]}</b>{sec[a].length ? `: ${secimYazisi(sec[a].map((v) => sinifAdi(a, String(v))), kutular[a].length)}` : ''}</>} dolu={!!sec[a].length}
                  sec={(v) => setSec(sinifSec(sec, a, v, kutular[a]))} temizle={() => setSec({ ...sec, [a]: [] })}
                />
              ))}
              {SINIF_ALANLARI.some((a) => sec[a].length) && <button className="temizle" onClick={() => setSec(SINIFSIZ)}><Ikon ad="temizle" boy={13} />Tümünü temizle</button>}
            </div>
            <label className="chk"><input type="checkbox" checked={yalniz} onChange={(e) => setYalniz(e.target.checked)} /> Yalnız test edilenler ({kurallar.filter(olculdu).length})</label>
            <p className="muted small">{l.length === kurallar.length ? `${l.length} kural` : `${kurallar.length} kuralın ${l.length} tanesi`}</p>
            <div className="kaydir">
              {l.map((x, i) => (
                <div key={x.id}>
                  {x.grup !== l[i - 1]?.grup && <h4>{x.grup}</h4>}
                  <button ref={x.id === id ? secili : undefined} className={x.id === id ? 'on' : ''} onClick={() => setId(x.id)}>
                    <Onemli o={bilgi.ayar.onem[x.id] ?? x.onem} kisa /> <span className="kod">{x.id}</span> <span>{x.ad}</span>
                  </button>
                </div>
              ))}
              {!l.length && <p className="muted">Uyan kural yok.</p>}
            </div>
          </div>
          {sinif ? <SinifRehberi /> : <Bilgi key={k.id} k={k} d={d} bilgi={bilgi} />}
        </div>
      </div>
    </div>
  );
}

function Bilgi({ k, d, bilgi }: { k: Kural; d?: KanitDosyasi; bilgi: KuralBilgisi }) {
  const x = d?.kurallar[k.id];
  const testler = kanitGrupla(d, k.id);
  const onem = bilgi.ayar.onem[k.id];
  const { fayda, kolaylik, oncelik } = kuralSinifi(k, bilgi.ayar);
  return (
    <div className="kaydir details">
      <h3>{k.id} · {k.ad}</h3>
      <p>
        <Onemli o={onem ?? k.onem} /> <span className="muted">{TUR_AD[k.tur]} · {k.grup}{onem && onem !== k.onem ? ` · varsayılan önemi ${ONEM_AD[k.onem]}` : ''}</span>
        {bilgi.ayar.kapali.includes(k.id) && <span className="rozet">ayarlarda kapalı</span>}
      </p>
      {fayda && kolaylik && <p className="muted">{SINIF_AD.fayda}: {FAYDA_AD[fayda]} ({SINIF_BILGI.fayda.degerler[fayda]}) · {SINIF_AD.kolaylik}: {KOLAYLIK_AD[kolaylik]} ({SINIF_BILGI.kolaylik.degerler[kolaylik]}) · {SINIF_AD.oncelik}: {sinifAdi('oncelik', String(oncelik))}</p>}
      {x?.aciklama && <><h4>Açıklama</h4>{x.aciklama.split(/\n{2,}/).map((p) => <p key={p}>{p}</p>)}</>}
      <h4>Örnek</h4>
      {x?.ornek?.yanlis || x?.ornek?.dogru ? (
        <>
          {x.ornek.yanlis && <><span className="rol hatali">{ROL.hatali}</span><pre className="ifade"><Renkli metin={x.ornek.yanlis} /></pre></>}
          {x.ornek.dogru && <><span className="rol dogru">{ROL.dogru}</span><pre className="ifade oneri"><Renkli metin={x.ornek.dogru} /></pre></>}
        </>
      ) : <pre className="ifade"><Renkli metin={k.ornek} /></pre>}
      <h4>Etki</h4>
      <p>{k.etki}.</p>
      <h4>Aksiyon</h4>
      <p>{k.aksiyon}.</p>
      <h4>Test sonucu</h4>
      {!d ? <p className="muted">Yükleniyor…</p> : !testler.length ? (
        <p className="not">{d.hata ? `Test sonuçları okunamadı (${d.hata}).` : x?.sonuc ?? 'Bu kural gerçek Qlik’te ölçülmedi. Bulgu ifadenin yapısına ve Qlik belgelerine dayanır.'}</p>
      ) : (
        <>
          {x?.olcum === 'kismen' && <p className="not">Bu kuralın kendi testi yok; başka bir kuralın testi etkisini dolaylı gösteriyor.</p>}
          {x?.sonuc && <p>{x.sonuc}</p>}
          {(x?.veri || !!x?.tablolar?.length) && <p><b>Test verisi:</b> {x.veri}</p>}
          {!!x?.tablolar?.length && (
            <div className="veri">
              {x.tablolar.map((v) => (
                <table key={v.ad} className="tablo">
                  <caption>{v.ad}</caption>
                  <thead><tr>{v.kolonlar.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>{v.satirlar.map((r, i) => <tr key={i}>{r.map((y, j) => <td key={j}>{y === null || y === '' ? <span className="muted">boş</span> : y}</td>)}</tr>)}</tbody>
                </table>
              ))}
            </div>
          )}
          {testler.map((t) => {
            const hiz = t.satirlar.some((s) => s.deger.some((y) => y?.kat != null));
            const sonuc = t.satirlar.some((s) => s.deger.some((y) => y?.sonuc != null));
            const kb = t.satirlar.some((s) => s.deger.some((y) => y?.kb != null));
            return (
              <div key={t.test} className="kanit">
                <b>{t.ad}</b> <span className="kod">{t.test}</span>
                {t.kosul && <p className="muted small">{t.kosul}</p>}
                <table className="tablo">
                  <thead>
                    <tr><th>İfade</th>{t.kosular.map((c) => (
                      <th key={c.id} className="r" colSpan={Number(sonuc) + Number(hiz) + Number(kb) || 1} title={c.ad}>Qlik Engine {c.engine}<br />{tarihYaz(c.tarih)}{(hiz || kb) && c.satir ? `, ${sayiYaz(c.satir)} satır` : ''}</th>
                    ))}</tr>
                    <tr><th />{t.kosular.flatMap((c) => [sonuc && <th key={`${c.id}s`} className="r">Sonuç</th>, hiz && <th key={`${c.id}m`} className="r">Hız</th>, kb && <th key={`${c.id}b`} className="r">Bellek</th>])}</tr>
                  </thead>
                  <tbody>
                    {t.satirlar.map((s) => (
                      <tr key={s.anahtar} className={s.rol}>
                        <td><span className={`rol ${s.rol}`}>{[ROL[s.rol], s.ad].filter(Boolean).join(': ')}</span><code><Renkli metin={s.ifade} /></code>{!!s.boyutlar.length && <span className="muted small"> boyut: {s.boyutlar.join(', ')}</span>}</td>
                        {s.deger.flatMap((y, i) => [
                          sonuc && <td key={`${i}s`} className="r">{y?.sonuc ?? ''}</td>,
                          hiz && <td key={`${i}m`} className="r nw">{y?.kat == null ? '' : katYaz(y.kat)}</td>,
                          kb && <td key={`${i}b`} className="r nw">{y?.kb == null ? '' : baytYaz(y.kb * 1024)}</td>,
                        ])}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {t.yorum && <p>{t.yorum}</p>}
              </div>
            );
          })}
          <p className="muted small">Örnek veriyle ölçüldü. Hız, ilk hatalı yazıma göredir ve tekrarların ortancasından hesaplandı; oran sunucuya ve veriye göre değişir.</p>
        </>
      )}
    </div>
  );
}
