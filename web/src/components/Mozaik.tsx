import { Children, useLayoutEffect, useRef, useState } from 'react';

/** Kutuları sırayla o an en kısa sütuna koyar: aralarında boşluk kalmaz */
export function dose(boylar: number[], sutun: number, aralik: number): { yer: { sutun: number; ust: number }[]; boy: number } {
  const son = Array<number>(sutun).fill(0);
  const yer = boylar.map((h) => {
    const k = son.indexOf(Math.min(...son));
    const ust = son[k];
    son[k] += h + aralik;
    return { sutun: k, ust };
  });
  return { yer, boy: Math.max(0, Math.max(...son) - aralik) };
}

const ARALIK = 10;
/** Farklı boydaki kutuları duvar gibi döşer. Boyu değişen kutudan sonra yeniden döşenir; kutular yerinden sökülmez, içlerindeki arama ve kaydırma kalır */
export function Mozaik({ enAz, children }: { /** sütunun en az genişliği */ enAz: number; children: React.ReactNode }) {
  const kap = useRef<HTMLDivElement>(null);
  const l = Children.toArray(children);
  const [o, setO] = useState<{ en: number; boylar: number[] }>({ en: 0, boylar: [] });
  const anahtar = l.map((x) => (x as React.ReactElement).key).join('|');
  useLayoutEffect(() => {
    const e = kap.current!;
    const olc = () => {
      const y = { en: e.clientWidth, boylar: [...e.children].map((x) => (x as HTMLElement).offsetHeight) };
      setO((x) => (JSON.stringify(x) === JSON.stringify(y) ? x : y));
    };
    olc();
    const g = new ResizeObserver(olc);
    g.observe(e);
    for (const x of e.children) g.observe(x);
    return () => g.disconnect();
  }, [anahtar]);
  const sutun = Math.max(1, Math.floor((o.en + ARALIK) / (enAz + ARALIK)));
  const en = (o.en - ARALIK * (sutun - 1)) / sutun;
  const d = dose(l.map((_, i) => o.boylar[i] ?? 0), sutun, ARALIK);
  return (
    <div className="mozaik" ref={kap} style={{ height: d.boy }}>
      {l.map((x, i) => <div key={(x as React.ReactElement).key} style={{ width: en, left: d.yer[i].sutun * (en + ARALIK), top: d.yer[i].ust }}>{x}</div>)}
    </div>
  );
}
