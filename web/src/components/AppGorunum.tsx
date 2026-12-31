import { useMemo, useState } from 'react';
import { alanBazinda, baytYaz, BOS_SUZGEC, bulguSuz, kuralBazinda, modelBazinda, nesneBazinda, OGE_AD, ogeBazinda, ONEM_AD, ONEMLER, say, sayfaAdresi, sayfaBazinda, sayiYaz, TUR_AD, zaman, type Suzgec } from '../suz';
import type { Bulgu, Kural, NesneOzet, Sonuc } from '../tipler';
import { MultiSelect } from './MultiSelect';
import { Kopyala, Liste, Onemli, Sayilar } from './Parcalar';

export type Sekme = 'nesne' | 'kural' | 'model' | 'alan';
interface Props {
  s: Sonuc;
  kural: Map<string, Kural>;
  sekme: Sekme;
  setSekme: (s: Sekme) => void;
  f: Suzgec;
  setF: (f: Suzgec) => void;
  secili?: string;
  hubUrl?: string;
  onSec: (b: Bulgu) => void;
  tam: boolean;
  onTam: () => void;
}
const DURUM = { genel: '', topluluk: 'topluluk sayfası', kisisel: 'kişisel sayfa' };

export function AppGorunum({ s, kural, sekme, setSekme, f, setF, secili, hubUrl, onSec, tam, onTam }: Props) {
  const l = useMemo(() => bulguSuz(s, f, kural), [s, f, kural]);
  const nesneler = useMemo(() => nesneBazinda(s, l).filter((g) => !g.nesne.grup), [s, l]);
  const ogeler = useMemo(() => ogeBazinda(s, l, f, f.q ? bulguSuz(s, { ...f, q: '' }, kural) : l), [s, l, f, kural]);
  const sayfalar = useMemo(() => sayfaBazinda(nesneler), [nesneler]);
  const kurallar = useMemo(() => kuralBazinda(l, kural), [l, kural]);
  const alanlar = useMemo(() => alanBazinda(s, l, kural), [s, l, kural]);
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
      {b.boyut && <span className="muted small yer">boyut: {b.boyut}</span>}
    </li>
  );

  return (
    <div className="icerik">
      <div className="baslik">
        <div>
          <h2>{a.ad}</h2>
          <span className="muted">
            {[a.stream, `${sayiYaz(s.nesneler.filter((n) => !n.grup).length)} nesne`, `${sayiYaz(s.ifadeler.length)} ifade`, s.modelOzet && `model: ${sayiYaz(s.modelOzet.tablo)} tablo, ${sayiYaz(s.modelOzet.alan)} alan`, `okundu: ${zaman(a.okundu)}`].filter(Boolean).join(' · ')}
          </span>
        </div>
        <button className="pbtn" onClick={onTam} title={tam ? 'Tam ekrandan çık (Esc)' : 'Tam ekran'}>{tam ? '❐' : '⛶'}</button>
      </div>
      {s.modelHata && (
        <div className="banner" title={s.modelHata}>
          Veri modeli okunamadı. Modele bakan kurallar (D1, D7-D9, D11, B6, C9, E1, E9, J1-J5 ve H1'in alan kontrolü) bu app'te çalışmadı ya da eksik çalıştı. Neden: {s.modelHata}
        </div>
      )}
      {a.hata && <div className="banner">Son okuma hata verdi, eski sonuç gösteriliyor: {a.hata}</div>}
      {s.okunamayan && <div className="banner">{s.okunamayan.sayi} nesne okunamadı ({s.okunamayan.ilk}). Alan kuralları (J1-J3) bütün nesneleri görmeyi gerektirdiği için çalışmadı.</div>}
      {s.cozulemeyen > 0 && <Cozulemeyenler s={s} />}
      <div className="toolbar">
        <div className="seg">
          <button className={sekme === 'nesne' ? 'on' : ''} onClick={() => setSekme('nesne')}>Nesneler <span className="cnt">{nesneler.length}</span></button>
          <button className={sekme === 'model' ? 'on' : ''} onClick={() => setSekme('model')}>Modele taşınacaklar <span className="cnt">{isler.length}</span></button>
          <button className={sekme === 'alan' ? 'on' : ''} onClick={() => setSekme('alan')}>Alanlar <span className="cnt">{sayiYaz(alanlar.reduce((t, g) => t + g.l.length, 0))}</span></button>
          <button className={sekme === 'kural' ? 'on' : ''} onClick={() => setSekme('kural')}>Kurallar <span className="cnt">{kurallar.length}</span></button>
        </div>
        <div className="onemler">
          {ONEMLER.map((o) => (
            <button key={o} className={`chip ${o} ${f.onem.includes(o) ? 'on' : ''}`} onClick={() => setF({ ...f, onem: f.onem.includes(o) ? f.onem.filter((x) => x !== o) : [...f.onem, o] })}>
              {ONEM_AD[o]} {sayiYaz(sayi[o])}
            </button>
          ))}
        </div>
        <MultiSelect all="Hız, doğruluk, bakım" groups={[{ options: (Object.keys(TUR_AD) as Kural['tur'][]).map((k) => ({ value: k, label: TUR_AD[k] })) }]} value={f.tur} onChange={(v) => setF({ ...f, tur: v as Kural['tur'][] })} />
        <input className="ara" placeholder="Nesne, ifade ya da kural ara" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <label className="chk"><input type="checkbox" checked={f.yayimli} onChange={(e) => setF({ ...f, yayimli: e.target.checked })} /> Kişisel sayfalar hariç</label>
        <label className="chk"><input type="checkbox" checked={f.bilincli} onChange={(e) => setF({ ...f, bilincli: e.target.checked })} /> Bilinçliler ({s.sayilar.bilincli})</label>
        {suzgecli && <button onClick={() => setF(BOS_SUZGEC)}>Süzgeci temizle</button>}
      </div>
      <div className="kaydir gruplar">
        {!l.length && !(sekme === 'nesne' && ogeler.length) && <div className="empty">{suzgecli ? 'Bu süzgece uyan bulgu yok.' : "Bu app'te bulgu yok."}</div>}
        {sekme === 'nesne' && (
          <Liste
            l={sayfalar}
            adim={50}
            cizim={(p) => (
              <Grup
                key={p.id}
                sinif="sayfa"
                acik
                bas={
                  <>
                    <b>{p.ad}</b>
                    <span className="muted">{[p.durum && DURUM[p.durum], `${sayiYaz(p.nesneler.length)} nesne`].filter(Boolean).join(' · ')}</span>
                  </>
                }
                son={<Sayilar s={p.sayi} />}
                ek={
                  p.nesneler[0].nesne.sayfaId && (
                    <span className="sayfa-ek">
                      <code title="Sayfa id">{p.nesneler[0].nesne.sayfaId}</code>
                      {hubUrl && <a href={sayfaAdresi(hubUrl, a.id, p.nesneler[0].nesne.sayfaId)} target="_blank" rel="noreferrer">Sayfayı aç</a>}
                    </span>
                  )
                }
              >
                {() => (
                  <Liste
                    l={p.nesneler}
                    cizim={(g) => (
                      <Grup
                        key={g.nesne.id}
                        acik={g.bulgular.some((b) => b.id === secili)}
                        bas={
                          <>
                            <b>{g.nesne.baslik}</b>
                            <span className="muted">{g.nesne.tip}</span>
                          </>
                        }
                        son={<Sayilar s={g.sayi} />}
                      >
                        {() => <ul>{g.bulgular.map((b) => satir(b, false))}</ul>}
                      </Grup>
                    )}
                  />
                )}
              </Grup>
            )}
          />
        )}
        {sekme === 'nesne' && ogeler.length > 0 && (
          <>
            <h3 className="ayrac">Sayfada olmayanlar</h3>
            {ogeler.map((g) => (
              <Grup key={g.grup} sinif="sayfa" acik={!!f.q || g.ogeler.some((o) => o.bulgular.some((b) => b.id === secili && b.nesneId === o.nesne.id))} bas={<b>{OGE_AD[g.grup]}</b>} son={<span className="cnt">{sayiYaz(g.ogeler.length)}</span>}>
                {() => (
                  <Liste
                    l={g.ogeler}
                    cizim={(o) => (
                      <Grup key={o.nesne.id} acik={false} bas={<><b>{o.nesne.baslik}</b><code className="tek">{ogeOzeti(o.nesne)}</code></>} son={o.bulgular.length ? <Sayilar s={o.sayi} /> : <span className="muted small nw">{kullanimYazi(o.nesne)}</span>}>
                        {() => (
                          <>
                            <OgeTanimi n={o.nesne} ad={ad} />
                            <ul>{o.bulgular.map((b) => satir(b, b.nesneId !== o.nesne.id))}</ul>
                          </>
                        )}
                      </Grup>
                    )}
                  />
                )}
              </Grup>
            ))}
          </>
        )}
        {sekme === 'alan' &&
          alanlar.map((g) => (
            <Grup
              key={g.kural.id}
              sinif="sayfa"
              acik
              bas={<><span className="kod">{g.kural.id}</span><b>{g.kural.ad}</b><span className="muted">{sayiYaz(g.l.length)} {g.l[0].n.tip}</span></>}
              son={<span className="nw">{g.bayt > 0 && baytYaz(g.bayt)}</span>}
            >
              {() => (
                <>
                  <p className="aciklama"><b>Etki:</b> {g.kural.etki}. <b>Aksiyon:</b> {g.kural.aksiyon}.</p>
                  <ul>
                    <Liste
                      l={g.l}
                      cizim={({ b, n }) => (
                        <li key={b.id} className={`bulgu ${b.id === secili ? 'on' : ''} ${b.bilincli ? 'bilincli' : ''}`} onClick={() => onSec(b)}>
                          <Onemli o={b.onem} kisa />
                          <div className="b-ic">
                            <div className="b-ad"><b>{n.baslik}</b> {n.tip !== 'tablo' && <span className="muted">{n.alan?.tablolar.join(', ')}</span>}{b.bilincli && <span className="rozet">bilinçli</span>}</div>
                            {b.parca !== n.baslik && <code className="tek">{b.parca}</code>}
                          </div>
                          <span className="muted small yer nw">{[n.tip === 'tablo' ? 'kayıt yok' : `${sayiYaz(n.alan?.farkli)} farklı değer`, baytYaz(n.alan?.bayt)].filter(Boolean).join(' · ')}</span>
                        </li>
                      )}
                    />
                  </ul>
                </>
              )}
            </Grup>
          ))}
        {sekme === 'kural' &&
          kurallar.map((g) => (
            <Grup
              key={g.kural.id}
              acik={g.bulgular.some((b) => b.id === secili)}
              bas={
                <>
                  <span className="kod">{g.kural.id}</span>
                  <b>{kisaAd(g.kural)}</b>
                  <span className="muted">{TUR_AD[g.kural.tur]} · {sayiYaz(g.nesne)} {g.bulgular[0]?.nesneId.startsWith('alan:tablo:') ? 'tablo' : g.bulgular[0]?.nesneId.startsWith('alan:') ? 'alan' : 'nesne'}</span>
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
                son={<span className="nw">{g.nesneler.length > 0 && `${sayiYaz(g.nesneler.length)} nesne`}</span>}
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

const SECIM = (x: { alan: string; sayi?: number; arama?: string; durum?: string }) => `${x.durum ? `${x.durum}: ` : ''}${x.alan}${x.arama ? ` araması ${x.arama}` : x.sayi ? ` (${sayiYaz(x.sayi)} değer)` : ''}`;
const ogeOzeti = (n: NesneOzet) => (n.secimler ? n.secimler.map((x) => x.alan).join(', ') : (n.tanim ?? n.tip));
const kullanimYazi = (n: NesneOzet) => (n.grup === 'yerImi' ? (n.sayfaDurum ? { genel: 'genel', topluluk: 'topluluk', kisisel: 'kişisel' }[n.sayfaDurum] : '') : n.kullanan?.length ? `${sayiYaz(n.kullanan.length)} yerde kullanılıyor` : 'kullanılmıyor');

function OgeTanimi({ n, ad }: { n: NesneOzet; ad: Map<string, NesneOzet> }) {
  return (
    <dl className="is">
      {n.aciklama && <><dt>Açıklama</dt><dd>{n.aciklama}</dd></>}
      {n.tanim !== undefined && <><dt>{n.grup === 'anaBoyut' ? 'Alanlar' : 'Tanım'}</dt><dd><code className="tanim">{n.tanim || '(boş)'}</code>{n.tanim && <> <Kopyala metin={n.tanim} /></>}</dd></>}
      {n.secimler && <><dt>Seçimler</dt><dd>{n.secimler.length ? n.secimler.map((x, i) => <div key={i}><code>{SECIM(x)}</code></div>) : 'Seçim yok ya da okunamadı'}</dd></>}
      {n.grup === 'anaNesne' && <><dt>Tür</dt><dd>{n.tip}</dd></>}
      {n.kullanan && n.grup !== 'yerImi' && (
        <>
          <dt>Kullanıldığı yer</dt>
          <dd>
            {n.kullanan.length
              ? n.kullanan.slice(0, 30).map((x) => <div key={x}>{ad.get(x)?.baslik ?? x} <span className="muted">{ad.get(x)?.sayfa}</span></div>)
              : 'Bu app’in nesnelerinde kullanılmıyor. Script’te, mashup’ta ya da uzantıda kullanılıyor olabilir.'}
            {n.kullanan.length > 30 && <div className="muted">{sayiYaz(n.kullanan.length - 30)} yer daha</div>}
          </dd>
        </>
      )}
    </dl>
  );
}

/** Kural adındaki "(... Kritik)" gibi derece notları listede gösterilmez */
export const kisaAd = (k?: Kural) => (k?.ad ?? '').replace(/\s*\([^)]*\)\s*$/, '').replace(/:.*$/, '');

/** ek: satırın içinde, açma düğmesinin dışında duran bağlantılar */
function Grup({ bas, son, ek, acik, sinif = '', children }: { sinif?: string; bas: React.ReactNode; son: React.ReactNode; ek?: React.ReactNode; acik: boolean; children: () => React.ReactNode }) {
  const [a, setA] = useState(acik);
  return (
    <div className={`grup ${sinif}`}>
      <div className="grup-bas">
        <button className="grup-ac" onClick={() => setA(!a)} aria-expanded={a}>
          <span className="caret">{a ? '▾' : '▸'}</span>
          <span className="grup-ad">{bas}</span>
        </button>
        {ek}
        <span className="grup-son" onClick={() => setA(!a)}>{son}</span>
      </div>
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
