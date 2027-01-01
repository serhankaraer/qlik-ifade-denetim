import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { kucuk as norm } from '../suz';

export interface MultiGroup {
  label?: string;
  options: { value: string; label: string; sayi?: string }[];
}

interface Props {
  /** alanın adı */
  ad: string;
  groups: MultiGroup[];
  value: string[];
  onChange: (v: string[]) => void;
  /** seçilen değerin adı; seçenekler arasında olmayabilir */
  etiket: (v: string) => string;
  /** uzun seçenekler için açılır listenin en az genişliği */
  genislik?: number;
  /** düğmedeki özet */
  yazi: React.ReactNode;
  onAcik: (acik: boolean) => void;
}

/** Bu kadar seçenekten sonra listenin üstünde arama kutusu çıkar */
const ARAMA_ESIGI = 8;
const EN_AZ = 220;
const EN_COK = 340;

/** Düğmenin altında (yer yoksa üstünde) açılan kutu; dışına tıklanınca ve Esc ile kapanır. dep değişince yeri yeniden hesaplanır */
export function useAcilir(genislik: number, dep?: unknown) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  // panellerin taşma sınırına takılmasın diye body'ye çizilir; altta yer yoksa yukarı açılır
  useLayoutEffect(() => {
    if (!open) return;
    const r = btn.current!.getBoundingClientRect();
    const alt = window.innerHeight - r.bottom - 8;
    const ust = r.top - 8;
    const yukari = alt < 260 && ust > alt;
    const width = Math.min(Math.max(genislik, r.width), window.innerWidth - 8);
    setPos({ width, left: Math.max(4, Math.min(r.left, window.innerWidth - width - 8)), maxHeight: Math.min(EN_COK, yukari ? ust : alt), ...(yukari ? { bottom: window.innerHeight - r.top + 2 } : { top: r.bottom + 2 }) });
    // ilk seçimde üstte seçimler çubuğu açılır, düğme aşağı kayar
  }, [open, genislik, dep]);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !btn.current?.contains(t)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // tam ekran paneli kapatmasın
      close();
      btn.current?.focus();
    };
    document.addEventListener('mousedown', down, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', down, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  return { open, setOpen, pos, btn, pop };
}

/** Açılan kutunun içi: arama, temizle ve seçenekler. Kapanınca arama da sıfırlanır */
export function Secenekler({ groups, value, onChange, etiket }: Pick<Props, 'groups' | 'value' | 'onChange' | 'etiket'>) {
  const [q, setQ] = useState('');
  const options = groups.flatMap((g) => g.options);
  const shown = (eksikler({ groups, value, etiket }).length ? [{ label: 'Öbür süzgeçlere uymayan', options: eksikler({ groups, value, etiket }) }, ...groups] : groups)
    .map((g): MultiGroup => ({ ...g, options: g.options.filter((o) => norm(o.label).includes(norm(q.trim()))) }))
    .filter((g) => g.options.length);
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <>
      <div className="msel-head">
        {options.length > ARAMA_ESIGI ? <input type="search" autoFocus placeholder="Ara…" value={q} onChange={(e) => setQ(e.target.value)} /> : <span className="muted small">{value.length ? `${value.length} seçili` : `${options.length} değer`}</span>}
        <button type="button" className="link small" disabled={!value.length} onClick={() => onChange([])}>
          temizle
        </button>
      </div>
      <div className="msel-list">
        {shown.map((g, i) => (
          <div key={g.label ?? i}>
            {g.label && <div className="msel-group">{g.label}</div>}
            {g.options.map((o) => (
              <label key={o.value} title={o.label} className={o.sayi === '0' ? 'yok' : ''}>
                <input type="checkbox" checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
                <span>{o.label}{o.sayi && <i>{o.sayi}</i>}</span>
              </label>
            ))}
          </div>
        ))}
        {!shown.length && <div className="muted small pad">Seçenek yok</div>}
      </div>
    </>
  );
}
/** seçili ama öbür süzgeçlere uymayan: kaldırılabilsin diye gösterilir */
const eksikler = ({ groups, value, etiket }: Pick<Props, 'groups' | 'value' | 'etiket'>) => value.filter((v) => !groups.some((g) => g.options.some((o) => o.value === v))).map((v) => ({ value: v, label: etiket(v) }));

/** Seçimler çubuğundaki kutucuk: tıklanınca alanın değerleri açılır, birden çok seçilebilir */
export function MultiSelect({ ad, groups, value, onChange, etiket, genislik = EN_AZ, yazi, onAcik }: Props) {
  const { open, setOpen, pos, btn, pop } = useAcilir(genislik, value);
  useEffect(() => onAcik(open), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <button ref={btn} type="button" className="msel" aria-haspopup="true" aria-expanded={open} title={value.map(etiket).join('\n')} onClick={() => setOpen(!open)}>
        <span>{yazi}</span>
        <i>▾</i>
      </button>
      {open &&
        createPortal(
          <div ref={pop} className="msel-pop" style={pos} role="group" aria-label={ad}>
            <Secenekler {...{ groups, value, onChange, etiket }} />
          </div>,
          document.body,
        )}
    </>
  );
}

export const asOptions = (l: string[]): MultiGroup[] => [{ options: l.map((x) => ({ value: x, label: x })) }];
