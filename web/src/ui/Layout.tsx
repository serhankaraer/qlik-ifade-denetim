import { useCallback, useEffect, useRef, useState } from 'react';
import { Ikon } from '../components/Ikon';

/** Panel yerleşimi: sol (listeler), sağ (ayrıntı), alt (çalışmalar). Boyut, küçültme ve tam ekran localStorage'da saklanır. */
export interface LayoutState {
  left: { size: number; col: boolean };
  right: { size: number; col: boolean };
  bottom: { size: number; col: boolean };
  /** tam ekrana alınmış alan (diğer panellerin boyutu korunur; Esc ile çıkılır) */
  max: TamKey | null;
}
export type TamKey = PanelKey | 'canvas';
export type PanelKey = 'left' | 'right' | 'bottom';

export const LAYOUT_KEY = 'qid.yerlesim';
const DEFAULT: LayoutState = {
  left: { size: 320, col: false },
  right: { size: 460, col: false },
  bottom: { size: 260, col: false },
  max: null,
};
export const LIMITS: Record<PanelKey, { min: number; max: () => number }> = {
  left: { min: 220, max: () => Math.max(260, window.innerWidth * 0.5) },
  right: { min: 260, max: () => Math.max(300, window.innerWidth * 0.6) },
  bottom: { min: 110, max: () => Math.max(160, window.innerHeight * 0.8) },
};
/** Bu boyutun altına sürüklenirse panel küçülür */
const COLLAPSE_AT = 70;

function load(): LayoutState {
  try {
    const v = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null');
    if (v && v.left && v.right && v.bottom) return { ...DEFAULT, ...v, max: null };
  } catch {
    /* yok say */
  }
  return DEFAULT;
}

export function useLayout() {
  const [lay, setLay] = useState<LayoutState>(load);
  useEffect(() => {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(lay));
  }, [lay]);
  useEffect(() => {
    if (!lay.max) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setLay((l) => ({ ...l, max: null }));
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [lay.max]);
  const toggle = useCallback((k: PanelKey) => setLay((l) => ({ ...l, max: l.max === k ? null : l.max, [k]: { ...l[k], col: !l[k].col } })), []);
  const open = useCallback((k: PanelKey) => setLay((l) => (l[k].col ? { ...l, [k]: { ...l[k], col: false } } : l)), []);
  const maximize = useCallback((k: TamKey) => setLay((l) => (k === 'canvas' ? { ...l, max: l.max === k ? null : k } : { ...l, max: l.max === k ? null : k, [k]: { ...l[k], col: false } })), []);
  const resize = useCallback(
    (k: PanelKey, size: number) =>
      setLay((l) => {
        if (size < COLLAPSE_AT) return { ...l, [k]: { ...l[k], col: true } };
        const lim = LIMITS[k];
        return { ...l, [k]: { size: Math.round(Math.min(lim.max(), Math.max(lim.min, size))), col: false } };
      }),
    [],
  );
  const reset = useCallback(() => setLay(DEFAULT), []);
  return { lay, toggle, open, maximize, resize, reset };
}

/**
 * Sürükleme tutamağı. dir='v' dikey çizgi (genişlik), 'h' yatay çizgi (yükseklik).
 * sign: sürükleme yönü boyutu büyütüyorsa +1 (sol panel), küçültüyorsa -1 (sağ/alt panel). Çift tık: küçült/aç.
 */
export function Splitter({ dir, size, sign, collapsed, onResize, onToggle, title }: { dir: 'v' | 'h'; size: number; sign: 1 | -1; collapsed: boolean; onResize: (size: number) => void; onToggle: () => void; title: string }) {
  const start = useRef<{ pos: number; size: number } | null>(null);
  const [drag, setDrag] = useState(false);
  return (
    <div
      className={`splitter ${dir} ${drag ? 'drag' : ''}`}
      title={`${title}: sürükleyerek boyutlandırın, çift tıklayarak ${collapsed ? 'açın' : 'küçültün'}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        start.current = { pos: dir === 'v' ? e.clientX : e.clientY, size: collapsed ? 0 : size };
        setDrag(true);
        document.body.classList.add(dir === 'v' ? 'resizing-v' : 'resizing-h');
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const d = (dir === 'v' ? e.clientX : e.clientY) - start.current.pos;
        if (Math.abs(d) < 3) return;
        onResize(start.current.size + sign * d);
      }}
      onPointerUp={(e) => {
        start.current = null;
        setDrag(false);
        (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
        document.body.classList.remove('resizing-v', 'resizing-h');
      }}
      onDoubleClick={onToggle}
    />
  );
}

/** Küçültülmüş panel: başlık şeridi; tıklayınca açılır */
export function CollapsedStrip({ title, side, onOpen, badge }: { title: string; side: PanelKey; onOpen: () => void; badge?: string }) {
  const arrow = side === 'left' ? 'saga' : 'sola';
  return (
    <button className={`side-strip ${side}`} onClick={onOpen} title={`${title} panelini aç`}>
      <span className="side-strip-arrow"><Ikon ad={arrow} /></span>
      <span className="side-strip-title">{title}</span>
      {badge && <span className="side-strip-badge">{badge}</span>}
    </button>
  );
}

/**
 * Script Designer'daki gibi panel düğmeleri: panelin sağ üst köşesinde tam ekran ve daralt.
 * Alt panelde daralt düğmesi döndürülmüş oktur.
 */
export function PanelBtns({ side, tam, onCollapse, onTam }: { side: PanelKey; tam: boolean; onCollapse: () => void; onTam: () => void }) {
  return (
    <div className={`pbtns ${side}`}>
      <button className="pbtn" onClick={onTam} title={tam ? 'Tam ekrandan çık (Esc)' : 'Tam ekran'}>
        <Ikon ad={tam ? 'kucult' : 'buyut'} />
      </button>
      {!tam && (
        <button className="pbtn" onClick={onCollapse} title="Daralt">
          <span className={side === 'bottom' ? 'rot' : ''}><Ikon ad={side === 'right' ? 'saga' : 'sola'} /></span>
        </button>
      )}
    </div>
  );
}
