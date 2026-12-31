import * as path from 'path';
import { Worker } from 'worker_threads';
import { calistir, type HamSonuc, type Is } from './denetim-isi';

/** Biri hep ekranda bekleyen kullanıcıya kalır, arka plan işleri en çok bir işçi kullanır */
const ISCI = 2;
/** Boşta kalan işçi bu süre sonra kapanır, belleğini bırakır */
const BOSTA_MS = 60_000;

interface Sira {
  is: Is;
  anahtar: string;
  acele: boolean;
  soz: Promise<HamSonuc | undefined>;
  tamam: (x: HamSonuc | undefined) => void;
  hata: (e: Error) => void;
}
interface Isci {
  w: Worker;
  is?: Sira;
  bosta?: NodeJS.Timeout;
}

/** Denetim işlerini ayrı iş parçacıklarında yürütür. Aynı iş ikinci kez istenirse sürenin sonucu paylaşılır */
export class Denetci {
  private readonly isciler = new Set<Isci>();
  private readonly isler = new Map<string, Sira>();
  private sira: Sira[] = [];
  private kapandi = false;

  calistir(is: Is, acele: boolean): Promise<HamSonuc | undefined> {
    // testte ve ts-node'da derlenmiş işçi dosyası yok, iş yerinde yapılır
    if (__filename.endsWith('.ts')) return Promise.resolve().then(() => coz(calistir(is)));
    const anahtar = JSON.stringify(is);
    const var_ = this.isler.get(anahtar);
    if (var_) {
      var_.acele ||= acele;
      this.yurut();
      return var_.soz;
    }
    const s = { is, anahtar, acele } as Sira;
    s.soz = new Promise((tamam, hata) => Object.assign(s, { tamam, hata }));
    this.isler.set(anahtar, s);
    this.sira.push(s);
    this.yurut();
    return s.soz;
  }

  private yurut() {
    while (!this.kapandi && this.sira.length) {
      const calisan = [...this.isciler].filter((x) => x.is);
      if (calisan.length >= ISCI) return;
      let n = this.sira.findIndex((x) => x.acele);
      if (n < 0) {
        if (calisan.some((x) => !x.is!.acele)) return;
        n = 0;
      }
      const [s] = this.sira.splice(n, 1);
      const i = [...this.isciler].find((x) => !x.is) ?? this.ac();
      clearTimeout(i.bosta);
      i.is = s;
      i.w.postMessage(s.is);
    }
  }

  private ac(): Isci {
    const i: Isci = { w: new Worker(path.join(__dirname, 'denetim-iscisi.js')) };
    i.w.unref();
    i.w.on('message', (m: { json?: Uint8Array; hata?: string }) => {
      const s = i.is!;
      i.is = undefined;
      i.bosta = setTimeout(() => void i.w.terminate(), BOSTA_MS);
      i.bosta.unref();
      this.isler.delete(s.anahtar);
      this.yurut();
      if (m.hata !== undefined) return s.hata(new Error(m.hata));
      try {
        s.tamam(m.json && coz(Buffer.from(m.json.buffer, m.json.byteOffset, m.json.byteLength).toString('utf8')));
      } catch (e) {
        s.hata(e as Error);
      }
    });
    const dustu = (e?: Error) => {
      clearTimeout(i.bosta);
      this.isciler.delete(i);
      const s = i.is;
      i.is = undefined;
      if (!s) return;
      this.isler.delete(s.anahtar);
      s.hata(new Error(`Denetim yarıda kaldı${e ? `: ${e.message}` : ''}`));
      this.yurut();
    };
    i.w.on('error', dustu);
    i.w.on('exit', () => dustu());
    this.isciler.add(i);
    return i;
  }

  async kapat() {
    this.kapandi = true;
    await Promise.all([...this.isciler].map((i) => i.w.terminate()));
  }
}

const coz = (x?: string) => (x === undefined ? undefined : (JSON.parse(x) as HamSonuc));
