import { useEffect, useRef, useState } from 'react';
import { Ikon } from './Ikon';

/** Arkadaki ekranı kilitlemeyen yüzen pencere: başlığından taşınır, kenarlarından boyutlandırılır; yeri ve boyutu tarayıcıda kalır */
interface Yer {
  x: number;
  y: number;
  w: number;
  h: number;
}
const ANAHTAR = 'qid.suzgecler';
const EN_AZ = { w: 260, h: 220 };
const KENARLAR = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
/** Pencere ekrandan taşmaz; ekran küçülürse pencere de küçülür */
export function sigdir(y: Yer, en: number, boy: number): Yer {
  const w = Math.min(Math.max(y.w, EN_AZ.w), en - 8);
  const h = Math.min(Math.max(y.h, EN_AZ.h), boy - 8);
  return { w, h, x: Math.min(Math.max(y.x, 4), en - w - 4), y: Math.min(Math.max(y.y, 4), boy - h - 4) };
}
/** Kenar sürükleme: karşı kenar yerinde kalır, en küçük boyutta durur */
export function boyutla(y: Yer, kenar: string, dx: number, dy: number): Yer {
  const r = { ...y };
  if (kenar.includes('e')) r.w = Math.max(EN_AZ.w, y.w + dx);
  if (kenar.includes('s')) r.h = Math.max(EN_AZ.h, y.h + dy);
  if (kenar.includes('w')) {
    r.w = Math.max(EN_AZ.w, y.w - Math.max(dx, 4 - y.x));
    r.x = y.x + y.w - r.w;
  }
  if (kenar.includes('n')) {
    r.h = Math.max(EN_AZ.h, y.h - Math.max(dy, 4 - y.y));
    r.y = y.y + y.h - r.h;
  }
  return r;
}
function oku(): Yer {
  try {
    const v = JSON.parse(localStorage.getItem(ANAHTAR) ?? 'null');
    if (v && [v.x, v.y, v.w, v.h].every(Number.isFinite)) return v;
  } catch {
    /* yok say */
  }
  // ilk açılışta sağda: ortadaki liste görünür kalır
  return { w: 620, h: 620, x: window.innerWidth - 636, y: 96 };
}

export function SuzgecPenceresi({ baslik, onKapat, children }: { baslik: React.ReactNode; onKapat: () => void; children: React.ReactNode }) {
  const [yer, setYer] = useState(oku);
  const [ekran, setEkran] = useState({ en: window.innerWidth, boy: window.innerHeight });
  const surukle = useRef<{ kenar: string; x: number; y: number; ilk: Yer }>(undefined);
  const r = sigdir(yer, ekran.en, ekran.boy);
  useEffect(() => {
    const h = () => setEkran({ en: window.innerWidth, boy: window.innerHeight });
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  const tut = (kenar: string) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button || (e.target as HTMLElement).closest('button, input')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      surukle.current = { kenar, x: e.clientX, y: e.clientY, ilk: r };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s = surukle.current;
      if (!s) return;
      const [dx, dy] = [e.clientX - s.x, e.clientY - s.y];
      if (!s.kenar) return setYer(sigdir({ ...s.ilk, x: s.ilk.x + dx, y: s.ilk.y + dy }, ekran.en, ekran.boy));
      const y = boyutla(s.ilk, s.kenar, dx, dy);
      setYer({ ...y, w: Math.min(y.w, ekran.en - 4 - y.x), h: Math.min(y.h, ekran.boy - 4 - y.y) });
    },
    onPointerUp: () => {
      if (surukle.current) localStorage.setItem(ANAHTAR, JSON.stringify(r));
      surukle.current = undefined;
    },
    onPointerCancel: () => (surukle.current = undefined),
  });
  return (
    <div
      className="pencere" role="dialog" aria-label="Süzgeçler" style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation(); // tam ekrandan çıkmasın
        onKapat();
      }}
    >
      <div className="pencere-bas" {...tut('')}>
        <b><Ikon ad="suzgec" />Süzgeçler</b>
        {baslik}
        <button className="secim-x" title="Kapat (Esc)" aria-label="Süzgeçleri kapat" onClick={onKapat}><Ikon ad="kapat" /></button>
      </div>
      <div className="pencere-ic">{children}</div>
      {KENARLAR.map((k) => <div key={k} className={`tutamac ${k}`} {...tut(k)} />)}
    </div>
  );
}
