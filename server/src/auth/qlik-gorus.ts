import { Logger } from '@nestjs/common';

/** Kullanıcının Qlik'te gördüğü app'ler bu aralıkla yeniden sorulur */
const TAZE_MS = 5 * 60_000;
/** Liste bundan yeniyse ekran beklemez: eldekiyle yanıtlanır, yenisi arkada okunur */
const BEKLETME_MS = 15 * 60_000;
/** Yanıt alınamayınca bu süre yeniden denenmez */
const HATA_BEKLE_MS = 60_000;
/** Qlik'e ulaşılamıyorsa son bilinen liste bu süre kullanılır */
const ESKI_MS = 24 * 3600_000;

/** Qlik kullanıcıyı geri çevirdi (kayıt, lisans ya da yetki yok): eski liste de geçersizdir */
export class QlikReddi extends Error {}

export interface Gorus {
  /** Qlik'te gördüğü app id'leri (küçük harf). undefined: bilinmiyor, Qlik'e göre hiçbir app gösterilmez */
  idler?: ReadonlySet<string>;
  /** son sorgu başarısızsa nedeni */
  hata?: string;
}
interface Kayit extends Gorus {
  okundu: number;
  denendi: number;
  suren?: Promise<void>;
}

/** Kullanıcı → Qlik'te kendi yetkisiyle gördüğü app'ler (bir ortam için). Liste alınamazsa servis kullanıcısınınkine düşülmez */
export class QlikGorusu {
  private readonly log = new Logger('Yetki');
  private readonly m = new Map<string, Kayit>();
  constructor(private readonly sor: (user: string) => Promise<string[]>) {}

  async al(user: string, simdi = Date.now()): Promise<Gorus> {
    const anahtar = user.toLowerCase();
    let k = this.m.get(anahtar);
    if (!k) this.m.set(anahtar, (k = { okundu: 0, denendi: 0 }));
    if (simdi - k.denendi >= (k.hata ? HATA_BEKLE_MS : TAZE_MS)) k.suren ??= this.oku(user, k, simdi);
    // Qlik yanıt vermiyorsa her tıklamada zaman aşımı beklenmez
    if (!k.idler || (!k.hata && simdi - k.okundu >= BEKLETME_MS)) await k.suren;
    if (k.idler && simdi - k.okundu >= ESKI_MS) k.idler = undefined;
    return { idler: k.idler, hata: k.hata };
  }

  private async oku(user: string, k: Kayit, simdi: number) {
    try {
      k.idler = new Set((await this.sor(user)).map((x) => x.toLowerCase()));
      k.okundu = simdi;
      k.hata = undefined;
    } catch (e) {
      if (e instanceof QlikReddi) k.idler = undefined;
      k.hata = (e as Error).message;
      this.log.warn(`${user}: Qlik'te gördüğü app'ler alınamadı: ${k.hata}`);
    } finally {
      k.denendi = simdi;
      k.suren = undefined;
    }
  }
}

/** Oturumdaki "ETKIALANI\\ali" → Qlik kimliği. Eşlenemeyen ad hata verir */
export function qlikKimligi(user: string, qlikDizini = ''): { dizin: string; ad: string } {
  const x = /^([^\\;=\r\n]+)\\([^\\;=\r\n]+)$/.exec(user);
  if (!x) throw new QlikReddi('Kullanıcı adı Qlik kimliğine çevrilemedi.');
  return { dizin: qlikDizini || x[1], ad: x[2] };
}
