import { parentPort } from 'worker_threads';
import { AramaDizini, type AramaIsi } from './arama-dizini';

const dizin = new AramaDizini();
parentPort!.on('message', ({ no, is }: { no: number; is: AramaIsi }) => {
  try {
    parentPort!.postMessage({ no, x: dizin.sorgula(is) });
  } catch (e) {
    parentPort!.postMessage({ no, hata: (e as Error).message });
  }
});
