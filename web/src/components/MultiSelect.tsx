import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { kucuk as norm } from '../suz';

export interface MultiGroup {
  label?: string;
  options: { value: string; label: string; sayi?: string }[];
}

interface Props {
  /** seçim yokken görünen metin: "Tüm stream'ler" */
  all: string;
  groups: MultiGroup[];
  value: string[];
  onChange: (v: string[]) => void;
  title?: string;
  /** seçilen değerin düğmedeki yazısı; seçeneğin yazısında sayı varsa verilir */
  etiket?: (v: string) => string;
  /** uzun seçenekler için açılır listenin en az genişliği */
  genislik?: number;
  /** küçük menü: her grup bir satır, seçenekleri yan yana; düğmede seçilenlerin hepsi yazar, arama yok */
  satirli?: boolean;
  /** düğmede seçilenlerin özeti yerine yazılır */
  yazi?: React.ReactNode;
  onAcik?: (acik: boolean) => void;
}

/** Bu kadar seçenekten sonra listenin üstünde arama kutusu çıkar */
const ARAMA_ESIGI = 8;
const EN_AZ = 220;

/** Birden çok seçime izin veren açılır süzgeç; seçilenlerden herhangi birine uyanlar listelenir */
export function MultiSelect({ all, groups, value, onChange, title, etiket, genislik = EN_AZ, satirli, yazi, onAcik }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [pos, setPos] = useState<React.CSSProperties>();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  const options = groups.flatMap((g) => g.options);
  // seçili ama öbür süzgeçlere uymayan: kaldırılabilsin diye gösterilir
  const eksik = value.filter((v) => !options.some((o) => o.value === v)).map((v) => ({ value: v, label: etiket?.(v) ?? v }));
  const shown: MultiGroup[] = (eksik.length ? [{ label: 'Öbür süzgeçlere uymayan', options: eksik }, ...groups] : groups)
    .map((g) => ({ ...g, options: g.options.filter((o) => norm(o.label).includes(norm(q.trim()))) }))
    .filter((g) => g.options.length);
  const labelOf = (v: string) => etiket?.(v) ?? [...options, ...eksik].find((o) => o.value === v)!.label;

  const close = () => (setOpen(false), setQ(''));
  // panellerin taşma sınırına takılmasın diye body'ye çizilir; altta yer yoksa yukarı açılır
  useLayoutEffect(() => {
    if (!open) return;
    const r = btn.current!.getBoundingClientRect();
    const alt = window.innerHeight - r.bottom - 8;
    const ust = r.top - 8;
    const yukari = alt < 260 && ust > alt;
    const width = Math.min(Math.max(genislik, r.width), window.innerWidth - 8);
    setPos({ width, left: Math.max(4, Math.min(r.left, window.innerWidth - width - 8)), maxHeight: Math.min(340, yukari ? ust : alt), ...(yukari ? { bottom: window.innerHeight - r.top + 2 } : { top: r.bottom + 2 }) });
    // ilk seçimde üstte seçimler çubuğu açılır, düğme aşağı kayar
  }, [open, genislik, value]);
  useEffect(() => onAcik?.(open), [open]); // eslint-disable-line react-hooks/exhaustive-deps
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

  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const text = !value.length ? all : satirli ? `${all}: ${value.map(labelOf).join(', ')}` : value.length === 1 ? labelOf(value[0]) : `${labelOf(value[0])} +${value.length - 1}`;
  return (
    <>
      <button ref={btn} type="button" className={`msel ${value.length ? 'on' : ''}`} aria-haspopup="true" aria-expanded={open} title={value.length ? value.map(labelOf).join('\n') : title} onClick={() => (open ? close() : setOpen(true))}>
        <span>{yazi ?? text}</span>
        <i>▾</i>
      </button>
      {open &&
        createPortal(
          <div ref={pop} className={`msel-pop ${satirli ? 'satirli' : ''}`} style={pos} role="group" aria-label={all}>
            <div className="msel-head">
              {!satirli && options.length > ARAMA_ESIGI ? <input type="search" autoFocus placeholder="Ara…" value={q} onChange={(e) => setQ(e.target.value)} /> : <span className="muted small">{value.length ? `${value.length} seçili` : all}</span>}
              <button type="button" className="link small" disabled={!value.length} onClick={() => onChange([])}>
                temizle
              </button>
            </div>
            <div className="msel-list">
              {shown.map((g, i) => (
                <div key={g.label ?? i}>
                  {g.label && <div className="msel-group">{g.label}</div>}
                  {g.options.map((o) => (
                    <label key={o.value} title={o.label}>
                      <input type="checkbox" checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
                      <span>{o.label}{o.sayi && <i>{o.sayi}</i>}</span>
                    </label>
                  ))}
                </div>
              ))}
              {!shown.length && <div className="muted small pad">Seçenek yok</div>}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

export const asOptions = (l: string[]): MultiGroup[] => [{ options: l.map((x) => ({ value: x, label: x })) }];
