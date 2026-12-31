import { parentPort } from 'worker_threads';
import { calistir, type Is } from './denetim-isi';

/** Ayrı iş parçacığı: denetim sürerken sunucu öteki istekleri yanıtlayabilir */
parentPort!.on('message', (is: Is) => {
  try {
    const x = calistir(is);
    const b = x === undefined ? undefined : new Uint8Array(new TextEncoder().encode(x));
    parentPort!.postMessage({ json: b }, b ? [b.buffer] : []);
  } catch (e) {
    parentPort!.postMessage({ hata: (e as Error).message });
  }
});
