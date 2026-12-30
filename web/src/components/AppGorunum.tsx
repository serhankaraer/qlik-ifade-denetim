import { useMemo, useState } from 'react';
import { csvAdresi } from '../api';
import { BOS_SUZGEC, bulguSuz, kuralBazinda, modelBazinda, nesneBazinda, ONEM_AD, ONEMLER, say, sayiYaz, TUR_AD, zaman, type Suzgec } from '../suz';
import type { Bulgu, Kural, Sonuc } from '../tipler';
import { Kopyala, Liste, Onemli, Sayilar } from './Parcalar';

export type Sekme = 'nesne' | 'kural' | 'model';
interface Props {
  s: Sonuc;
  kural: Map<string, Kural>;
  sekme: Sekme;
  setSekme: (s: Sekme) => void;
  f: Suzgec;
  setF: (f: Suzgec) => void;
  secili?: string;
  onSec: (b: Bulgu) => void;
}
const DURUM = { genel: '', topluluk: 'topluluk sayfası', kisisel: 'kişisel sayfa' };

export function AppGorunum({ s, kural, sekme, setSekme, f, setF, secili, onSec }: Props) {
  const l = useMemo(() => bulguSuz(s, f, kural), [s, f, kural]);
  const nesneler = useMemo(() => nesneBazinda(s, l), [s, l]);
  const kurallar = useMemo(() => kuralBazinda(l, kural), [l, kural]);
  const isler = useMemo(() => modelBazinda(s, l), [s, l]);
  // önem düğmelerindeki sayılar, önem süzgeci dışındaki süzgeçlere göre
  const sayi = useMemo(() => say(bulguSuz(s, { ...f, onem: [] }, kural)), [s, f, kural]);
  const ad = useMemo(() => new Map(s.nesneler.map((n) => [n.id, n])), [s]);
  const a = s.app;
  const suzgecli = JSON.stringify(f) !== JSON.stringify(BOS_SUZGEC);

  const satir = (b: Bulgu, nesneli: boolean) => (
    <li key={b.id} className={`bulgu ${b.id === secili ? 'on' : ''} ${b.bilincli ? 'bilincli' : ''}`} onClick={() => onSec(b)}>
      <Onemli o={b.onem} kisa />
      <div className="b-ic">
        <div className="b-ad">
          {nesneli ? (
            <>
              <b>{ad.get(b.nesneId)?.baslik}</b> <span className="muted">{ad.get(b.nesneId)?.sayfa}</span>
            </>
          ) : (
            <>
              <b>{kisaAd(kural.get(b.kural))}</b> <span className="kod">{b.kural}</span>
            </>
          )}
          {b.bilincli && <span className="rozet">bilinçli</span>}
        </div>
        <code className="tek">{b.parca}</code>
      </div>
      <span className="muted small yer">{b.ifade === undefined ? 'Nesne ayarı' : [s.ifadeler[b.ifade].yer, s.ifadeler[b.ifade].etiket].filter(Boolean).join(': ')}</span>
    </li>
  );

  return (
    <div className="icerik">
      <div className="baslik">
        <div>
          <h2>{a.ad}</h2>
          <span className="muted">
            {[a.stream, `${sayiYaz(s.nesneler.length)} nesne`, `${sayiYaz(s.ifadeler.length)} ifade`, s.modelOzet && `model: ${sayiYaz(s.modelOzet.tablo)} tablo, ${sayiYaz(s.modelOzet.alan)} alan`, `okundu: ${zaman(a.okundu)}`].filter(Boolean).join(' · ')}
          </span>
        </div>
        <a className="dugme" href={csvAdresi(s.ortam, a.id)}>CSV indir</a>
      </div>
      {s.modelHata && (
        <div className="banner" title={s.modelHata}>
          Veri modeli okunamadı. Modele bakan kurallar (D1, D7, D8, E1 ve H1'in alan kontrolü) bu app'te çalışmadı ya da eksik çalıştı. Neden: {s.modelHata}
        </div>
      )}
      {a.hata && <div className="banner">Son okuma hata verdi, eski sonuç gösteriliyor: {a.hata}</div>}
      {s.okunamayan && <div className="banner">{s.okunamayan.sayi} nesne okunamadı ({s.okunamayan.ilk}).</div>}
      {s.cozulemeyen > 0 && <Cozulemeyenler s={s} />}
      <div className="toolbar">
        <div className="seg">
          <button className={sekme === 'nesne' ? 'on' : ''} onClick={() => setSekme('nesne')}>Nesneler <span className="cnt">{nesneler.length}</span></button>
          <button className={sekme === 'model' ? 'on' : ''} onClick={() => setSekme('model')}>Modele taşınacaklar <span className="cnt">{isler.length}</span></button>
          <button className={sekme === 'kural' ? 'on' : ''} onClick={() => setSekme('kural')}>Kurallar <span className="cnt">{kurallar.length}</span></button>
        </div>
        <div className="onemler">
          {ONEMLER.map((o) => (
            <button key={o} className={`chip ${o} ${f.onem.includes(o) ? 'on' : ''}`} onClick={() => setF({ ...f, onem: f.onem.includes(o) ? f.onem.filter((x) => x !== o) : [...f.onem, o] })}>
              {ONEM_AD[o]} {sayiYaz(sayi[o])}
            </button>
          ))}
        </div>
        <select value={f.tur} onChange={(e) => setF({ ...f, tur: e.target.value as Suzgec['tur'] })} aria-label="Tür">
          <option value="">Hız, doğruluk, bakım</option>
          {Object.entries(TUR_AD).map(([k, v]) => (
            <option key={k} value={k}>Yalnız {v.toLocaleLowerCase('tr')}</option>
          ))}
        </select>
        <input className="ara" placeholder="Nesne, ifade ya da kural ara" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <label className="chk"><input type="checkbox" checked={f.yayimli} onChange={(e) => setF({ ...f, yayimli: e.target.checked })} /> Kişisel sayfalar hariç</label>
        <label className="chk"><input type="checkbox" checked={f.bilincli} onChange={(e) => setF({ ...f, bilincli: e.target.checked })} /> Bilinçliler ({s.sayilar.bilincli})</label>
        {suzgecli && <button onClick={() => setF(BOS_SUZGEC)}>Süzgeci temizle</button>}
      </div>
      <div className="kaydir gruplar">
        {!l.length && <div className="empty">{suzgecli ? 'Bu süzgece uyan bulgu yok.' : "Bu app'te bulgu yok."}</div>}
        {sekme === 'nesne' && (
          <Liste
            l={nesneler}
            cizim={(g) => (
              <Grup
                key={g.nesne.id}
                acik={g.bulgular.some((b) => b.id === secili)}
                bas={
                  <>
                    <b>{g.nesne.baslik}</b>
                    <span className="muted">{[g.nesne.tip, g.nesne.sayfa, g.nesne.sayfaDurum && DURUM[g.nesne.sayfaDurum]].filter(Boolean).join(' · ')}</span>
                  </>
                }
                son={<Sayilar s={g.sayi} />}
              >
                {() => <ul>{g.bulgular.map((b) => satir(b, false))}</ul>}
              </Grup>
            )}
          />
        )}
        {sekme === 'kural' &&
          kurallar.map((g) => (
            <Grup
              key={g.kural.id}
              acik={g.bulgular.some((b) => b.id === secili)}
              bas={
                <>
                  <span className="kod">{g.kural.id}</span>
                  <b>{kisaAd(g.kural)}</b>
                  <span className="muted">{TUR_AD[g.kural.tur]} · {sayiYaz(g.nesne)} nesne</span>
                </>
              }
              son={<Sayilar s={g.sayi} />}
            >
              {() => (
                <>
                  <p className="aciklama"><b>Etki:</b> {g.kural.etki}. <b>Aksiyon:</b> {g.kural.aksiyon}.</p>
                  <ul><Liste l={g.bulgular} cizim={(b) => satir(b, true)} /></ul>
                </>
              )}
            </Grup>
          ))}
        {sekme === 'model' && (
          <Liste
            l={isler}
            cizim={(g) => (
              <Grup
                key={g.is.anahtar}
                acik={g.bulgular.some((b) => b.id === secili)}
                bas={
                  <>
                    <Onemli o={g.is.onem} kisa />
                    <span className="tur">{g.is.tur}</span>
                    <code className="tek">{g.is.script ?? g.is.not ?? g.is.parca}</code>
                  </>
                }
                son={<span className="nw">{sayiYaz(g.nesneler.length)} nesne</span>}
              >
                {() => (
                  <>
                    <dl className="is">
                      <dt>İfadede</dt>
                      <dd><code>{g.is.parca}</code></dd>
                      {g.is.script && (
                        <>
                          <dt>Script taslağı</dt>
                          <dd><code>{g.is.script}</code> <Kopyala metin={g.is.script} /></dd>
                        </>
                      )}
                      {g.is.not && (
                        <>
                          <dt>Not</dt>
                          <dd>{g.is.not}</dd>
                        </>
                      )}
                      {g.is.alanlar.length > 0 && (
                        <>
                          <dt>Alanlar</dt>
                          <dd>{g.is.alanlar.join(', ')}</dd>
                        </>
                      )}
                    </dl>
                    <ul>{g.bulgular.map((b) => satir(b, true))}</ul>
                  </>
                )}
              </Grup>
            )}
          />
        )}
      </div>
    </div>
  );
}

/** Kural adındaki "(... Kritik)" gibi derece notları listede gösterilmez */
export const kisaAd = (k?: Kural) => (k?.ad ?? '').replace(/\s*\([^)]*\)\s*$/, '').replace(/:.*$/, '');

function Grup({ bas, son, acik, children }: { bas: React.ReactNode; son: React.ReactNode; acik: boolean; children: () => React.ReactNode }) {
  const [a, setA] = useState(acik);
  return (
    <div className="grup">
      <button className="grup-bas" onClick={() => setA(!a)} aria-expanded={a}>
        <span className="caret">{a ? '▾' : '▸'}</span>
        <span className="grup-ad">{bas}</span>
        {son}
      </button>
      {a && <div className="grup-ic">{children()}</div>}
    </div>
  );
}

function Cozulemeyenler({ s }: { s: Sonuc }) {
  const [a, setA] = useState(false);
  const ad = new Map(s.nesneler.map((n) => [n.id, n.baslik]));
  return (
    <div className="banner info">
      {s.cozulemeyen} ifade ayrıştırılamadı, kurallardan geçmedi. <button className="link" onClick={() => setA(!a)}>{a ? 'Gizle' : 'Göster'}</button>
      {a && (
        <ul>
          {s.ifadeler.filter((i) => i.cozulemedi).map((i, n) => (
            <li key={n}>{ad.get(i.nesneId)}, {i.yer}: <code>{i.metin}</code> <span className="muted">({i.cozulemedi})</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}
