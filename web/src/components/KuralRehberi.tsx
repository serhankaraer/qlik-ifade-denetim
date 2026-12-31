import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchKanit, type KuralBilgisi } from '../api';
import { baytYaz, kanitGrupla, ONEM_AD, sayiYaz, sureYaz, TUR_AD } from '../suz';
import type { KanitDosyasi, KanitSatiri, Kural } from '../tipler';
import { Onemli } from './Parcalar';

const ROL: Record<KanitSatiri['rol'], string> = { hatali: 'Hatalı yazım', dogru: 'Önerilen yazım', referans: 'Karşılaştırma' };
const tarihYaz = (x: string) => /^\d{4}-\d\d-\d\d/.test(x) ? x.slice(0, 10).split('-').reverse().join('.') : x;

const sureNotu = (y?: KanitSatiri) => (y?.enAzMs != null && y.enCokMs != null ? `en az ${sureYaz(y.enAzMs)}, en çok ${sureYaz(y.enCokMs)}` : undefined);

/** Her kuralın açıklaması, örneği ve gerçek Qlik'te ölçülen etkisi */
export function KuralRehberi({ bilgi, ilk, onKapat }: { bilgi: KuralBilgisi; ilk: string; onKapat: () => void }) {
  const [d, setD] = useState<KanitDosyasi>();
  const [q, setQ] = useState('');
  const [yalniz, setYalniz] = useState(false);
  const kurallar = useMemo(() => bilgi.kurallar.filter((k) => k.onem !== 'cozulemedi'), [bilgi]);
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
  useEffect(() => secili.current?.scrollIntoView({ block: 'nearest' }), []);
  const olculdu = (k: Kural) => !!d?.kurallar[k.id]?.kanit?.length;
  const ara = q.trim().toLocaleLowerCase('tr');
  const l = kurallar.filter((k) => (!yalniz || olculdu(k)) && (!ara || [k.id, k.ad, k.ornek, k.etki, d?.kurallar[k.id]?.aciklama].join(' ').toLocaleLowerCase('tr').includes(ara)));
  const k = kurallar.find((x) => x.id === id) ?? kurallar[0];
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onKapat()}>
      <div className="modal-ic rehber" role="dialog" aria-label="Kural rehberi">
        <div className="baslik">
          <h2>Kural rehberi</h2>
          <button onClick={onKapat}>Kapat</button>
        </div>
        <div className="rehber-ic">
          <div className="rehber-liste">
            <input type="search" placeholder="Kural ara" aria-label="Kural ara" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="chk"><input type="checkbox" checked={yalniz} onChange={(e) => setYalniz(e.target.checked)} /> Yalnız test edilenler ({kurallar.filter(olculdu).length})</label>
            <div className="kaydir">
              {l.map((x, i) => (
                <div key={x.id}>
                  {x.grup !== l[i - 1]?.grup && <h4>{x.grup}</h4>}
                  <button ref={x.id === k.id ? secili : undefined} className={x.id === k.id ? 'on' : ''} onClick={() => setId(x.id)}>
                    <Onemli o={bilgi.ayar.onem[x.id] ?? x.onem} kisa /> <span className="kod">{x.id}</span> <span>{x.ad}</span>
                  </button>
                </div>
              ))}
              {!l.length && <p className="muted">Uyan kural yok.</p>}
            </div>
          </div>
          <Bilgi key={k.id} k={k} d={d} bilgi={bilgi} />
        </div>
      </div>
    </div>
  );
}

function Bilgi({ k, d, bilgi }: { k: Kural; d?: KanitDosyasi; bilgi: KuralBilgisi }) {
  const x = d?.kurallar[k.id];
  const testler = kanitGrupla(d, k.id);
  const onem = bilgi.ayar.onem[k.id];
  return (
    <div className="kaydir details">
      <h3>{k.id} · {k.ad}</h3>
      <p>
        <Onemli o={onem ?? k.onem} /> <span className="muted">{TUR_AD[k.tur]} · {k.grup}{onem && onem !== k.onem ? ` · varsayılan önemi ${ONEM_AD[k.onem]}` : ''}</span>
        {bilgi.ayar.kapali.includes(k.id) && <span className="rozet">ayarlarda kapalı</span>}
      </p>
      {x?.aciklama && <><h4>Açıklama</h4>{x.aciklama.split(/\n{2,}/).map((p) => <p key={p}>{p}</p>)}</>}
      <h4>Örnek</h4>
      {x?.ornek?.yanlis || x?.ornek?.dogru ? (
        <>
          {x.ornek.yanlis && <><span className="rol hatali">{ROL.hatali}</span><pre className="ifade">{x.ornek.yanlis}</pre></>}
          {x.ornek.dogru && <><span className="rol dogru">{ROL.dogru}</span><pre className="ifade oneri">{x.ornek.dogru}</pre></>}
        </>
      ) : <pre className="ifade">{k.ornek}</pre>}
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
            const sure = t.satirlar.some((s) => s.deger.some((y) => y?.ms != null));
            const sonuc = t.satirlar.some((s) => s.deger.some((y) => y?.sonuc != null));
            const kb = t.satirlar.some((s) => s.deger.some((y) => y?.kb != null));
            return (
              <div key={t.test} className="kanit">
                <b>{t.ad}</b> <span className="kod">{t.test}</span>
                {t.kosul && <p className="muted small">{t.kosul}</p>}
                <table className="tablo">
                  <thead>
                    <tr><th>İfade</th>{t.kosular.map((c) => (
                      <th key={c.id} className="r" colSpan={Number(sonuc) + Number(sure) + Number(kb) || 1} title={c.ad}>Qlik Engine {c.engine}<br />{tarihYaz(c.tarih)}{(sure || kb) && c.satir ? `, ${sayiYaz(c.satir)} satır` : ''}</th>
                    ))}</tr>
                    <tr><th />{t.kosular.flatMap((c) => [sonuc && <th key={`${c.id}s`} className="r">Sonuç</th>, sure && <th key={`${c.id}m`} className="r">Süre</th>, kb && <th key={`${c.id}b`} className="r">Bellek</th>])}</tr>
                  </thead>
                  <tbody>
                    {t.satirlar.map((s) => (
                      <tr key={s.anahtar} className={s.rol}>
                        <td><span className={`rol ${s.rol}`}>{[ROL[s.rol], s.ad].filter(Boolean).join(': ')}</span><code>{s.ifade}</code>{!!s.boyutlar.length && <span className="muted small"> boyut: {s.boyutlar.join(', ')}</span>}</td>
                        {s.deger.flatMap((y, i) => [
                          sonuc && <td key={`${i}s`} className="r">{y?.sonuc ?? ''}</td>,
                          sure && <td key={`${i}m`} className="r nw" title={sureNotu(y)}>{y?.ms == null ? '' : sureYaz(y.ms)}{y?.ilkMs != null && <span className="muted small"><br />ilk {sureYaz(y.ilkMs)}</span>}</td>,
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
          <p className="muted small">Rakamlar örnek veriyle ölçüldü. Süre, tekrarların ortancasıdır; “ilk”, önbellek boşken ölçülen süredir. Süreler sunucuya ve veriye göre değişir.</p>
        </>
      )}
    </div>
  );
}
