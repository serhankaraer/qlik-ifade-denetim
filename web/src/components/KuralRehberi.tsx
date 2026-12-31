import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchKanit, type KuralBilgisi } from '../api';
import { kanitGrupla, ONEM_AD, sayiYaz, sureYaz, TUR_AD } from '../suz';
import type { KanitDosyasi, KanitSatiri, Kural } from '../tipler';
import { Onemli } from './Parcalar';

const ROL: Record<KanitSatiri['rol'], string> = { hatali: 'Hatalı yazım', dogru: 'Önerilen yazım', referans: 'Karşılaştırma' };
const tarihYaz = (x: string) => /^\d{4}-\d\d-\d\d/.test(x) ? x.slice(0, 10).split('-').reverse().join('.') : x;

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
      <pre className="ifade">{k.ornek}</pre>
      <h4>Etki</h4>
      <p>{k.etki}.</p>
      <h4>Aksiyon</h4>
      <p>{k.aksiyon}.</p>
      <h4>Test sonucu</h4>
      {!d ? <p className="muted">Yükleniyor…</p> : !testler.length ? (
        <p className="not">{d.hata ? `Test sonuçları okunamadı (${d.hata}).` : `Bu kural gerçek Qlik’te ölçülmedi${x?.neden ? `: ${x.neden}` : '; bulgu ifadenin yapısına ve Qlik belgelerine dayanır.'}`}</p>
      ) : (
        <>
          {x?.veri && <p><b>Test verisi:</b> {x.veri}</p>}
          {testler.map((t) => {
            const sure = t.satirlar.some((s) => s.deger.some((y) => y?.ms != null));
            const sonuc = t.satirlar.some((s) => s.deger.some((y) => y?.sonuc != null));
            return (
              <div key={t.test} className="kanit">
                <b>{t.ad}</b> <span className="kod">{t.test}</span>
                {t.kosul && <p className="muted small">{t.kosul}</p>}
                <table className="tablo">
                  <thead>
                    <tr><th>İfade</th>{t.kosular.map((c) => (
                      <th key={c.id} colSpan={Number(sonuc) + Number(sure)} title={c.ad}>Qlik Engine {c.engine}<br />{tarihYaz(c.tarih)}{sure && c.satir ? `, ${sayiYaz(c.satir)} satır` : ''}</th>
                    ))}</tr>
                    <tr><th />{t.kosular.flatMap((c) => [sonuc && <th key={`${c.id}s`} className="r">Sonuç</th>, sure && <th key={`${c.id}m`} className="r">Süre</th>])}</tr>
                  </thead>
                  <tbody>
                    {t.satirlar.map((s) => (
                      <tr key={s.ifade} className={s.rol}>
                        <td><span className="rol">{ROL[s.rol]}</span><code>{s.ifade}</code></td>
                        {s.deger.flatMap((y, i) => [
                          sonuc && <td key={`${i}s`} className="r">{y?.sonuc ?? ''}</td>,
                          sure && <td key={`${i}m`} className="r nw">{y?.ms == null ? '' : sureYaz(y.ms)}</td>,
                        ])}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {t.yorum && <p>{t.yorum}</p>}
              </div>
            );
          })}
          <p className="muted small">Rakamlar örnek veriyle ölçüldü; süreler sunucuya ve veriye göre değişir.</p>
        </>
      )}
    </div>
  );
}
