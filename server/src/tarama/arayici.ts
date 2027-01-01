import * as path from 'path';
import { Worker } from 'worker_threads';
import type { IfadeAramaSonucu } from '../tipler';
import { AramaDizini, type AramaIsi } from './arama-dizini';

/** Aranmayınca dizin bellekten bırakılır; sonraki aramada diskteki dosyalardan yeniden kurulur */
const BOSTA_MS = 30 * 60_000;

interface Bekleyen {
  tamam: (x: IfadeAramaSonucu) => void;
  hata: (e: Error) => void;
}
/** İfade araması tek iş parçacığında yürür, dizin orada durur: sunucu öteki istekleri yanıtlayabilir */
export class Arayici {
  private w?: Worker;
  private yerinde?: AramaDizini;
  private bosta?: NodeJS.Timeout;
  private no = 0;
  private readonly bekleyen = new Map<number, Bekleyen>();

  ara(is: AramaIsi): Promise<IfadeAramaSonucu> {
    // testte ve ts-node'da derlenmiş işçi dosyası yok
    if (__filename.endsWith('.ts')) return Promise.resolve().then(() => (this.yerinde ??= new AramaDizini()).sorgula(is));
    const w = (this.w ??= this.ac());
    clearTimeout(this.bosta);
    this.bosta = setTimeout(() => void this.kapat(), BOSTA_MS);
    this.bosta.unref();
    return new Promise((tamam, hata) => {
      const no = ++this.no;
      this.bekleyen.set(no, { tamam, hata });
      w.postMessage({ no, is });
    });
  }

  private ac(): Worker {
    const w = new Worker(path.join(__dirname, 'arama-iscisi.js'));
    w.unref();
    w.on('message', (m: { no: number; x?: IfadeAramaSonucu; hata?: string }) => {
      const b = this.bekleyen.get(m.no);
      this.bekleyen.delete(m.no);
      if (m.hata !== undefined) b?.hata(new Error(m.hata));
      else b?.tamam(m.x!);
    });
    const dustu = (e?: Error) => {
      if (this.w !== w) return;
      this.w = undefined;
      const l = [...this.bekleyen.values()];
      this.bekleyen.clear();
      l.forEach((b) => b.hata(new Error(`Arama yarıda kaldı${e ? `: ${e.message}` : ''}`)));
    };
    w.on('error', dustu);
    w.on('exit', () => dustu());
    return w;
  }

  async kapat() {
    clearTimeout(this.bosta);
    await this.w?.terminate();
  }
}
